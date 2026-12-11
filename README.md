# Spin-or-Fold — Encrypted Blackjack vs. the House

**Zama Developer Program — Mainnet Season 5 — Confidential Gaming**

[Contract (Sepolia)](TBA) · [Frontend](TBA) · [Repro test suite](./test)

---

## What this is

A **1-vs-1 spell duel against the House** on FHEVM. The entire game — choice,
draw, bust, win — runs on **encrypted state** end-to-end. Play one round, watch
a KMS-signed proof verify the result on-chain, and see exactly where
confidentiality changes what's possible on a public chain.

**Chain layout:**

- **Contracts** (`contracts/SpinAndFold.sol`) — single round state machine + KMS proof gate.
- **Tests** (`test/SpinAndFold.ts`) — full round + replay/tamper rejection.
- **Frontend** (`frontend/`) — Vite + React + ethers v6 + `@fhevm/hardhat-plugin` UI.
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
Frontend              Contract (FHEVM)                 Zama KMS
┌───────────┐         ┌────────────────────────┐        ┌────────────┐
│ Wallet    │──────tx─>│ commitRound(choice,e8) │        │            │
│ React UI  │          │  · c = FHE.fromExt()   │        │            │
│           │<──────   │  · h = FHE.randE8(16)  │(2)     │            │
│           │(seal)    │  · makePubliclyDecrypt │        │            │
│           │          │  · emit RoundCommitted │──────▶│            │
│           │          │  · sealed = true       │        │ publicDec  │
│           │          │                        │◀──────│ rypt(proof) │
│           │          │ revealRound(id,enc,proof)            │        │
│           │          │  · checkSignatures ✓  │        │            │
│           │          │  · emit RoundRevealed │(3)     │            │
└───────────┘          └────────────────────────┘        └────────────┘
   (1) commit encrypted — only (2) after the KMS signs, (3) the result is public.
```

### Card model

| Raw (0..15) | Meaning        | Face value |
|-------------|----------------|------------|
| 0           | Ace            | 1 *or* 11 (soft) |
| 1..9        | 2..10          | 2..10     |
| 10..13      | J / Q / K      | 10        |
| 14          | Spare          | (invalid) |
| 15          | Ace (second)   | 11        |

A 21 = "natural" — instant win.

---

## Deployment

```bash
# 1. Fund a Sepolia wallet with testnet ETH (https://www.alchemy.com/faucets)
npx hardhat vars set MNEMONIC "your 12 words"
npx hardhat vars set SEPOLIA_RPC_URL "https://eth-sepolia.g.alchemy.com/v2/<key>"

# 2. Compile + typechain
npx hardhat compile

# 3. Deploy + verify on Sepolia
npx hardhat deploy --network sepolia
npx hardhat verify --network sepolia <DEPLOYED_ADDRESS>

# 4. (Optional) run a scripted round to exercise the full loop
npx hardhat --network sepolia task:play-round
```

---

## Tests (do NOT run with `--network sepolia`)

```bash
# Local FHEVM mock (hardhat) — runs the full round + tamper/replay
npx hardhat test
```

Five suites:

1. **Commits via an encrypted choice and seals the round**
2. **Rejects a second commit while the round is sealed**
3. **Settles a full round** (commit → KMS `publicDecrypt` → `checkSignatures` → reveal)
4. **Rejects a proof that doesn't match the committed ciphertext** (`KMSInvalidSigner`)
5. **Rejects a replayed reveal** (idempotency guard)

---

## FAQ

**Q. Why not a multiplayer game?**
A. Multiplayer FHE means *N²* encrypted state per round; the demo-grade
user experience suffers. A 1-vs-House duel is intentionally single-threaded,
runs in ~3 minutes, and demonstrates the *full* cryptographically meaningful
surface: encrypted choice, CSPRNG, KMS-signed proof, on-chain verification.

**Q. Where's the randomness?**
A. `FHE.randEuint8(16)` — Zama's on-chain CSPRNG (per [docs](https://docs.zama.org/protocol/solidity-guides/smart-contract/operations/random)).
Runs in a transaction; can't be `eth_call`ed.

**Q. What if the player doesn't reveal?**
A. The round stays sealed, the House's card is also sealed, and the player
simply can't start a new round. No state leak.

**Q. What's the privacy boundary?**
A. Player's **choice** and the House's **card** are the two ciphertexts.
Everything downstream (score, bust, win) is derived. The KMS proof keeps the
*order* of the two from being manipulated (the [oracle](https://docs.zama.org/protocol/solidity-guides/smart-contract/oracle.md)
tutorial's "crucial ordering constraint").

**Q. Why did you spell it "Spin-or-Fold"?**
A. HIT-or-FOLD. Cards, 21, blackjack odds. And yes, I know it's a spin on
"hit-or-miss."

---

## Repo layout

```
zama-s5/
├── contracts/SpinAndFold.sol   # the game
├── deploy/deploy.ts            # npx hardhat deploy
├── test/SpinAndFold.ts         # hardhat mock tests (5 suites)
├── frontend/                   # Vite + React + ethers v6
└── hardhat.config.ts           # Alchemy Sepolia default (override SEPOLIA_RPC_URL)
```

## Built for Zama Developer Program Mainnet Season 5

- **What:** Confidential gaming — one round, fully encrypted, KMS-verified.
- **Built with:** `@fhevm/solidity@0.11.1`, `@fhevm/hardhat-plugin@0.4.2`, Hardhat 2.28.
- **Proof-of-fairness:** 5 test suites + the `KMSInvalidSigner` revert path.
- **Play:** `npx hardhat test` to watch one round from end to end.