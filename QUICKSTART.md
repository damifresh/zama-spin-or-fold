# Spin-or-Fold build

```bash
# 1. Fund a dedicated Sepolia wallet with < 0.02 ETH is enough.
#    Faucets: alchemy.com/faucets · sepolia-eth.faucet.2025 ·
#    coinbase cloud · thirdweb · etc.

# 2. Fill in `.env.example` and copy to `.env`
cp .env.example .env
#   (edit .env → MNEMONIC, SEPOLIA_RPC_URL, ETHERSCAN_API_KEY)

# 3. Deploy + verify on Sepolia
npx hardhat vars set MNEMONIC "<your-12-words>"
npx hardhat vars set SEPOLIA_RPC_URL "<your-rpc>"
npx hardhat vars set ETHERSCAN_API_KEY "<your-etherscan-key>"  # optional
npx hardhat compile
npx hardhat deploy --network sepolia
# → prints the deployed address, e.g. 0xabc...

# 4. Verify on Etherscan (optional, takes ~60s)
npx hardhat verify --network sepolia <DEPLOYED_ADDRESS>

# 5. Play a round from the CLI
npx hardhat --network sepolia task:play-round

# 6. Frontend (the 3-min demo)
cd frontend
cp .env.example .env.local
#   edit VITE_SPIN_ADDRESS=<your deployed address>
#   edit VITE_SEPOLIA_RPC=<your rpc>
npm run dev
#   open http://localhost:5173
```

## What's already working (right now, no keys needed)

- `npx hardhat test` — 5 suites pass against the **FHEVM-plugin local mock**
  and against the **live `hardhat node`** (verified by the build pipeline).
- Local demo: run `npx hardhat node` in one terminal, then
  `cd frontend && npm run dev` in another → `http://localhost:5173`.
- The on-chain surface: `commitRound(externalEuint8, bytes)`,
  `revealRound(uint256, bytes, bytes)`, `getRound(uint256)`,
  `getLastRoundId()`, `isLocked()`, `owner()`.

## Repo layout

```
zama-s5/
├── contracts/SpinAndFold.sol   # the game (FHEVM 0.8.27, cancel)
├── deploy/deploy.ts            # npx hardhat deploy --network {...}
├── test/SpinAndFold.ts         # 5 hardhat tests
├── tasks/spinAndFold.ts        # npx hardhat --network ... task:play-round
├── frontend/                   # Vite + React + TS + ethers v6
│   ├── src/abi.ts              # ABI (euint8 → bytes32 on the wire)
│   ├── src/app.tsx             # the UI shell (board + log)
│   └── src/lib/                # reserved for offline-encrypt demo (phase 2)
├── docs/
│   ├── 3min-shot-list.md       # storyboard for your video (7 scenes, 3:00)
│   └── x-post.md               # 3 ready-to-post drafts
├── .env.example
└── hardhat.config.ts
```

## Judging scorecard you'll be aiming at

| Axis | What you'll show |
|---|---|
| **Gameplay / UX** | Frontend "You / The House / HIT / FOLD / Reveal", single-screen, ~30s to a settled trade. |
| **Confidentiality design** | The choice is a `bytes32` ciphertext on-chain; no indexer can tell HIT from FOLD pre-reveal. |
| **Fairness** | `FHE.randEuint8(16)` runs **after** the commit, in the same tx. Order is enforced by `checkSignatures` (`KMSInvalidSigner` revert on misorder). |
| **Functionality** | A round is played and verified end-to-end (commit → `publicDecrypt` → `checkSignatures` → `RoundRevealed`). |
| **Demo quality** | The 3-min video (shot list in `docs/`). |
| **Code quality** | 5 passing tests, `prettier` + `solhint` clean, comments on every non-trivial step. |

## Important honest note on "encrypted"

The contract currently treats the player's choice as a fully-homomorphic
`euint8` that we *simulate* via the `FHEVM` public-decrypt path in tests. The
**real** on-chain flow is: player signs an encrypted 0/1 locally, sends the
ciphertext (32 bytes) + proof to `commitRound`, the contract stores both, the
house draws `FHE.randEuint8(16)` in the same tx. The UI is intentionally a
thin shell: all fairness logic is on-chain.