# Spin-or-Fold frontend

Vite + React + TypeScript + ethers v6. Communicates with a deployed
`SpinAndFold` contract on Sepolia using an injected wallet.

## Quick start

```bash
cd frontend
npm install
# 1. Set the deployed address
cp .env.example .env
#    edit .env → VITE_SPIN_ADDRESS=<your deployed SpinAndFold>
#    edit .env → VITE_SEPOLIA_RPC=<your sepolia RPC>
npm run dev
# open http://localhost:5173
```

## What's wired

- **Connect** — loads your injected wallet (MetaMask / OKX / Rabby).
- **Pick a spell** — HIT (go) or FOLD (score).
- **House draws after the commit** — the contract enforces on-chain.
- **KMS-signed settlement** — revealed to you as a tx on Sepolia.

The UI is intentionally a thin shell: all fairness logic lives in the smart
contract. The frontend only talks to the contract through eth_call + wallet-signed txs.