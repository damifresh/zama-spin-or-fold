#!/usr/bin/env bash
# ============================================================================
# One-shot Sepolia deployment for Spin-or-Fold
#
# Usage (from the repo root):
#   export MNEMONIC="your 12-word Sepolia-funded wallet mnemonic"
#   export SEPOLIA_RPC_URL="https://eth-sepolia.g.alchemy.com/v2/<key>"   # optional
#   export ETHERSCAN_API_KEY="..."                                        # optional
#   ./deploy/sepolia.sh
#
# What it does (~5 min wall clock):
#   1. Stores secrets in hardhat's vars store (`npx hardhat vars set`).
#   2. Compiles (idempotent).
#   3. Deploys SpinAndFold to Sepolia via hardhat-deploy.
#   4. Captures the tx hash + contract address into deploy/sepolia-manifest.json
#      AND patches the "Sepolia Deployment" row in SUBMISSION.md.
#   5. (Best effort) `npx hardhat verify` on Etherscan if a key is set.
#
# The user must have:
#   - A Sepolia-funded wallet (>= 0.005 Sepolia ETH) whose mnemonic is passed
#     as $MNEMONIC.
#   - A Sepolia RPC URL (Alchemy/Infura/standard). Can be omitted — the
#     script falls back to the public https://rpc.sepolia.org.
#
# Safe to re-run: hardhat-deploy detects existing Sepolia deploys and
# reuses them (idempotent by name).
# ============================================================================

set -euo pipefail

# --- 0. sanity ----------------------------------------------------------------
: "${MNEMONIC:?Set MNEMONIC to your 12-word Sepolia-funded wallet mnemonic first.}"
SEPOLIA_RPC_URL="${SEPOLIA_RPC_URL:-https://rpc.sepolia.org}"

# The script lives at deploy/sepolia.sh in the repo root; walk up to package.json.
here="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$here"
while [ ! -f "$REPO_ROOT/package.json" ]; do
  [ "$REPO_ROOT" = "/" ] && { echo "ERROR: could not find a package.json above $here"; exit 1; }
  REPO_ROOT="$(dirname "$REPO_ROOT")"
done
cd "$REPO_ROOT"

echo "=== Spin-or-Fold: one-shot Sepolia deployment ==="
echo "Repo root: $REPO_ROOT"
echo "RPC:       $SEPOLIA_RPC_URL"
echo "Contracts: $(ls contracts/ | tr '\n' ' ')"
echo

# --- 1. store the secrets (hardhat vars) ---------------------------------------
echo "=== Storing secrets in hardhat vars ==="
npx hardhat vars set MNEMONIC "$MNEMONIC"
npx hardhat vars set SEPOLIA_RPC_URL "$SEPOLIA_RPC_URL"
if [ -n "${ETHERSCAN_API_KEY:-}" ]; then
  npx hardhat vars set ETHERSCAN_API_KEY "$ETHERSCAN_API_KEY"
else
  echo "(no ETHERSCAN_API_KEY set; Etherscan verify will be skipped)"
fi

# --- 2. compile (idempotent) ----------------------------------------------------
echo
echo "=== Compiling ==="
npx hardhat compile 2>&1 | tail -5

# --- 3. deploy to Sepolia -------------------------------------------------------
echo
echo "=== Deploying SpinAndFold to Sepolia ==="
DEPLOY_LOG="$REPO_ROOT/deploy/sepolia-deploy.log"
npx hardhat deploy --network sepolia 2>&1 | tee "$DEPLOY_LOG"

ARTIFACT="$REPO_ROOT/deployments/sepolia/11155111/SpinAndFold.json"
ADDR=""
TX=""
if [ -f "$ARTIFACT" ]; then
  ADDR="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["address"])' "$ARTIFACT" 2>/dev/null || true)"
  TX="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("transactionHash",""))' "$ARTIFACT" 2>/dev/null || true)"
fi
# Fallbacks: parse the deploy log.
[ -n "$ADDR" ] || ADDR="$(grep -oE "0x[0-9a-fA-F]{40}" "$DEPLOY_LOG" | head -1 || true)"
[ -n "$TX" ]   || TX="$(grep -oE "0x[0-9a-fA-F]{64}" "$DEPLOY_LOG" | head -1 || true)"

[ -n "$ADDR" ] || { echo "ERROR: could not find a Sepolia contract address. See $DEPLOY_LOG"; exit 1; }

echo
echo "============================================================"
echo " Deployed!"
echo "   Contract  : $ADDR"
echo "   Etherscan : https://sepolia.etherscan.io/address/$ADDR"
echo "   Deploy tx : ${TX:-'(see $DEPLOY_LOG)'}"
echo "============================================================"

# Write a machine-readable manifest (useful for the video + future rebuilds).
cat > "$REPO_ROOT/deploy/sepolia-manifest.json" <<EOF
{
  "network": "sepolia",
  "chainId": 11155111,
  "contract": "SpinAndFold",
  "address": "$ADDR",
  "transactionHash": "$TX",
  "deployedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "explorer": "https://sepolia.etherscan.io/address/$ADDR"
}
EOF

# Patch SUBMISSION.md with the real values.
python3 - "$REPO_ROOT" "$ADDR" "$TX" <<'PY'
import sys, re, pathlib
root, addr, tx = sys.argv[1], sys.argv[2], sys.argv[3]
p = pathlib.Path(root) / "SUBMISSION.md"
t = p.read_text(encoding="utf-8")
orig = t

# 1) If a "Sepolia Deployment" row exists in the "Where to look" table, update it.
sep_row = re.compile(r"^\| \*\*Sepolia Deployment\*\*.*?$", re.M)
new_row = (
    f"| **Sepolia Deployment** | `{addr}` — "
    f"[Etherscan](https://sepolia.etherscan.io/address/{addr}) |"
)
if sep_row.search(t):
    t = sep_row.sub(new_row, t)
else:
    # 2) Otherwise, append the row right after the "Local contract address" row.
    t = re.sub(
        r"^\| \*\*Local contract address\*\*.*?\$\n",
        r"\g<0>\n" + new_row + "\n",
        t,
        count=1,
    )

# 3) Fill the deploy tx (useful for the evidence section).
if tx:
    t = t.replace("{sepolia_deploy_tx}", tx)

if t != orig:
    p.write_text(t, encoding="utf-8")
    print("SUBMISSION.md updated with the Sepolia address" + (f" + deploy tx {tx[:12]}..." if tx else " (no tx hash)."))
else:
    print("SUBMISSION.md unchanged (no placeholder matched).")
PY

# --- 4. verify on Etherscan (best-effort) ---------------------------------------
if [ -n "${ETHERSCAN_API_KEY:-}" ]; then
  echo
  echo "=== Verifying on Etherscan ==="
  # On hardhat-verify: npx hardhat verify --network sepolia $ADDR
  # (no constructor args for SpinAndFold)
  npx hardhat verify --network sepolia "$ADDR" 2>&1 | tail -10 || {
    echo "verify failed (continuing) — paste the source manually from contracts/SpinAndFold.sol"
  }
else
  echo
  echo "(no ETHERSCAN_API_KEY set — skipping Etherscan verify. Paste the source manually after deploy.)"
fi

# --- 5. done ---------------------------------------------------------------------
echo
echo "============================================================"
echo " Done."
echo "   Sepolia contract : $ADDR"
echo "   Etherscan page   : https://sepolia.etherscan.io/address/$ADDR"
echo "   Deploy tx        : $TX"
echo "   Manifest         : $REPO_ROOT/deploy/sepolia-manifest.json"
echo "   SUBMISSION.md    : updated with the above"
echo
echo " Optional next steps:"
echo "   1. Screenshot the Etherscan page (verified source tab)."
echo "   2. For a *full encrypted round on Sepolia*, run from another shell:"
echo "        npx hardhat --network sepolia run deploy/deploy.ts <no-op, already deployed>"
echo "        npx hardhat --network sepolia task:play-round"
echo "      (the frontend at :5173 can point at $ADDR via VITE_API_URL / the serve-ui task)"
echo "   3. Record the 3-min video per docs/3min_shot_list.md."
echo "   4. Post on X per docs/xpost.md; capture the status URL."
echo "   5. Push to GitHub; update the repo URL in SUBMISSION.md."
echo "============================================================"