# Spin-or-Fold — frontend

Vite + React + TypeScript + ethers v6. **Pure display layer.**

Every button in the UI fires an HTTP request against `tasks/serve-ui.ts`
(a tiny Node server that holds the wallet, runs the FHE calls, and signs the
on-chain txs). The UI never touches a private key and never speaks FHE
directly — that keeps the demo a single dev-command to boot, reusable across
Zama's relayer deployment.

## Quick start (with the local FHE stack)

```bash
# from the repo root
cd <repo root>
npx hardhat node                     # test node + FHEVM engine @ :8545
npx hardhat deploy                   # deploys SpinAndFold @ 0x5Fb...3
cd frontend
npm install
npm run dev                          # Vite @ :5173 ; API at :8791
# open http://localhost:5173
```

The UI auto-discovers the backend via `window.location.origin` (dev Vite on
:5173; backend on :8791). To pin a specific backend:

```bash
cp .env.example .env
#    edit .env → VITE_API_URL=http://127.0.0.1:8791
```

## What's wired

| Button | HTTP call | What it does |
|---|---|---|
| **CONNECT** | `GET /contract` | reads the on-chain address / owner / round counter |
| **HIT** / **FOLD** | `POST /commit` {choice} | encrypts the choice via `fhevm.createEncryptedInput().add8(0|1)` + KMS zk-proof; signs `commitRound` tx |
| **REVEAL** | `POST /reveal` {id} | calls `fhevm.publicDecrypt` then signs `revealRound` with the KMS proof |
| **TAMPER** | `POST /tamper` {id} | replays `reveals` with a forged `abiEncodedClear` — `FHE.checkSignatures` reverts |
| **RUNS** panel | `GET /rounds` | lists the on-chain history with KMS-decrypted cleartexts |

## Why a backend server instead of in-browser FHE?

In the *production* Zama relayer deployment (this is what the Sepolia
submission will use), the same `fhevm.createEncryptedInput()` / `fhevm.publicDecrypt`
calls run **in the browser** against `https://relayer.testnet.zama.org`.
The tx the browser produces is *identical* to the one this server signs —
the only difference is **who** holds the EIP-712 wallet signer.

For the local demo we put the signer on a server so the UI can run
cleanly against `npx hardhat node` without needing a wallet-injected
MetaMask. The KMS flow, the ciphertext shape, and the on-chain `FHE.checkSignatures`
verification are **exactly the same**.

## UI state machine (frontend/src/hooks/useSpinAndFold.ts)

```
boot → idle → committing → committed → revealing → revealed (settled)
        ↑           │        │                │           │
        └─ new round│        │                │           │
                    └──── error ───────────────┴───────────┘
                      (retry)
```

Each state owns a precise user-facing message:
- **HIT / FOLD** — "locking in the in-browser encrypted commit"
- **Sealed** — "round is sealed; KMS has the key" (button swallows clicks)
- **Revealing** — "the KMS is decrypting… settlement tx in flight"
- **Settled** — "House drew J (10 pts). [Play another round]"
- **Error** — "commit failed: <reason>. Retry? (no gas lost unless sent)"