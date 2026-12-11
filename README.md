# Spin-or-Fold — Encrypted Blackjack vs. the House

**Zama Developer Program — Mainnet Season 5 — Confidential Gaming**

[Contract (local demo)](<http://127.0.0.1:8545#address=0x5FbDB2315678afecb367f032d93F642f64180aa3>) ·
[Frontend](<http://localhost:5173>) ·
[Repro test suite](./test)

---

## What this is

A **1-vs-1 spell duel against the House** on FHEVM. The entire game — choice,
draw, bust, win — runs on **encrypted state** end-to-end. Play one round, watch
a KMS-signed proof verify the result on-chain, and see exactly where
confidentiality changes what's possible on a public chain.

**Chain layout:**

- **Contracts** (`contracts/SpinAndFold.sol`) — single round state machine + KMS proof gate.
- **Tests** (`test/SpinAndFold.ts`) — full round + replay/tamper rejection (5 suites).
- **Frontend** (`frontend/`) — Vite + React + TypeScript; pure display layer.
- **Backend** (`tasks/serve-ui.ts`) — local demo server that signs the FHE txs.
- **Deploy** (`deploy/deploy.ts`) — `npx hardhat deploy --network sepolia`.

---

## The three moments you can't script on a transparent chain

1. **The player encodes their move as a ciphertext.** `0 = HIT`, `1 = FOLD`.
   No indexer sees the move until the round is settled.

2. **The House draws after the commit.** `FHE.randEuint8(16)` runs *after*
   the player's ciphertext is sealed, so the House can't cherry-pick.

3. **KMS-signed, publicly verifiable settlement.** Anyone can call
   `revealRound(id, k, proof)`. A tampered or out-of-order proof reverts
   (`KMSInvalidSigner`). This is the "provably fair" anchor.

---

## Architecture

```
 Frontend (React)        Backend (tasks/serve-ui.ts)        Chain (FHEVM)
 ┌──────────────────┐    ┌──────────────────────────────┐    ┌─────────────────────────────┐
 │ CONNECT → /contract    │  reads c, addr, lastRound   │◀───│ getRound(id), isLocked()     │
 │ HIT / FOLD → /commit  │─  fhevm.createEncryptedIn   ────▶│ commitRound(echoice, proof)   │
 │                       │  put().add8(0|1).encrypt()       │  · c = FHE.fromExternal()     │
 │ REVEAL → /reveal      │─  signs commitRound tx          │  · h = FHE.randEuint8(16)      │
 │                       │  +  fhevm.publicDecrypt(cts)  ───▶│ revealRound(id, enc, proof)  │
 │                       │  signs revealRound tx           │  · FHE.checkSignatures ✓       │
 │ TAMPER → /tamper      │  signs forged-clear reveal     ───▶│  revert: KMSInvalidSigner   │
 └──────────────────┘    └──────────────────────────────┘    └─────────────────────────────┘
```

In the **production** Zama relayer deployment the same `createEncryptedInput`
/ `fhevm.publicDecrypt` calls run *in the browser* against
`https://relayer.testnet.zama.org`. The local demo just keeps a server-side
signer so the whole thing works off a single `npx hardhat node` without a
wallet-extension roundtrip. **The ciphertext shape, the tx shape, and the
on-chain `FHE.checkSignatures` verification are identical.**

### Card model

| Raw (0..15) | Meaning        | Face value |
|-------------|----------------|------------|
| 0           | Ace            | 1 *or* 11 (soft) |
| 1..9        | 2..10          | 2..10     |
| 10..13      | J / Q / K      | 10        |
| 14          | One (invalid)  | –         |
| 15          | (unused)       | –         |

A 21 = "natural" — instant win.

---

## Quick start (local — full round in ~3 min)

```bash
# 1. Boot the FHE test node + chain
npx hardhat node                              # FHEVM engine @ :8545

# 2. Deploy the contract
npx hardhat deploy                            # → 0x5FbDB2315678afecb367f032d93F642f64180aa3

# 3. Run the local demo backend
PORT=8791 npx hardhat --network localhost task:serve-ui

# 4. Run the UI
cd frontend && npm install && npm run dev     # open http://localhost:5173
```

Three terminals, one node, one browser: play a full round. The UI's
**TAMPER** button reproduces the anti-forgery path — submit a forged
`abiEncodedClear` and the on-chain `FHE.checkSignatures` reverts.

## Tests (5 suites, ~190 ms)

```bash
npx hardhat test
```

| Suite | What it covers |
|---|---|
| 1. **Commits via an encrypted choice and seals the round** | `commitRound` happy path; precludes a second commit while `locked`. |
| 2. **Rejects a second commit while the round is sealed** | no double-spend; enforces "commit-once". |
| 3. **Settles a full round** | `publicDecrypt` + `checkSignatures` + `revealRound` happy path. |
| 4. **Rejects a proof that doesn't match the committed ciphertext (tampered clear values)** | `KMSInvalidSigner` on forged clear. |
| 5. **Rejects a replayed reveal (idempotency guard)** | `notPublished(id)` modifier. |

## Sepolia deploy (the official submission path)

One command (requires a funded Sepolia wallet):

```bash
export MNEMONIC="your 12 words here"
export SEPOLIA_RPC_URL="https://eth-sepolia.g.alchemy.com/v2/<key>"   # optional, defaults to rpc.sepolia.org
export ETHERSCAN_API_KEY="..."                                        # optional, for auto-verify
./scripts/sepolia-deploy.sh
```

The script stores the secrets, compiles, deploys, captures the tx hash +
contract address into `deploy/sepolia-manifest.json`, and auto-fills the
"Sepolia Deployment" row in `SUBMISSION.md`. It is idempotent — re-running
reuses the existing Sepolia deployment.

Manual equivalent:

```bash
npx hardhat vars set MNEMONIC "your 12 words here"
npx hardhat vars set SEPOLIA_RPC_URL "https://eth-sepolia.g.alchemy.com/v2/<key>"
npx hardhat compile
npx hardhat deploy --network sepolia
npx hardhat verify --network sepolia <DEPLOYED_ADDRESS>
# Optional: exercise the full loop on-chain
npx hardhat --network sepolia task:play-round
```

---

## Repo layout

```
zama-s5/
├── contracts/SpinAndFold.sol     # the game (FHE euint8 choice + house card)
├── deploy/deploy.ts              # npx hardhat deploy
├── test/SpinAndFold.ts           # 5 hardhat mock suites (all passing)
├── tasks/
│   ├── serve-ui.ts               # local demo backend (port 8791)
│   ├── revealRound.ts            # CLI one-shot reveal (manual use)
│   ├── spinAndFold.ts            # CLI play helper (task:play-round)
│   └── accounts.ts               # list-funded hardhat accounts
├── frontend/                     # Vite + React + TS display layer
├── docs/
│   ├── 3min-shot-list.md         # scene-by-scene video plan
│   └── x-post.md                 # X post + link to round-replay URL
├── SUBMISSION.md                 # the form-paste page
└── hardhat.config.ts             # localhost + sepolia networks
```

## Built for Zama Developer Program Mainnet Season 5

- **What:** Confidential gaming — one round, fully encrypted, KMS-verified.
- **Built with:** `@fhevm/solidity@0.11.1`, `@fhevm/hardhat-plugin@0.4.2`,
  Hardhat 2.28, Vite + React 18 + TypeScript.
- **Proof-of-fairness:** 5 test suites + the `KMSInvalidSigner` revert path.
- **Play locally:** `npx hardhat test` (5 green suites) or
  `npx hardhat node` + `npx hardhat deploy` +
  `npx hardhat --network localhost task:serve-ui` + open `:5173`.