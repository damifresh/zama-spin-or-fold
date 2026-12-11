# Spin-or-Fold (Encrypted Blackjack vs. the House)

**What.** A 1-vs-1 spell duel against the House. You pick a spell (HIT /
FOLD), the House immediately draws a card via `FHE.randEuint8(16)`, and a
KMS-signed settlement proves the result. The whole round — your move and
the House's card — is encrypted on-chain until a public proof is verified.

**Why it matters.** On a transparent chain, "Blackjack" degenerates into
a poker game you can't win the House: the cards are public. Here, the
only thing visible before the reveal is two `bytes32` ciphertexts.
That's the one property the brief asks us to *make possible*.

**Tech.**
- `@fhevm/solidity@0.11.1` (FHEVM 0.8.27, cancun), `@fhevm/hardhat-plugin@0.4.2`.
- 5 hardhat test suites (commit, seal, KMS reveal, tamper reject, replay reject).
- Frontend: Vite + React 18 + TypeScript + ethers v6.

**Demo.**
1. `npx hardhat test` (mock).
2. `npx hardhat node` in one terminal → `cd frontend && npm run dev` in another → `http://localhost:5173`.
3. Fund a Sepolia wallet, fill `.env`, `npx hardhat deploy --network sepolia`.
4. See the 3-min shot list in `docs/3min-shot-list.md` for storyboard of the submission video.

**Scorecard.**
- Gameplay / UX: single-screen board. Connect → Pick a spell → Watch the house draw → Watch the verdict.
- Confidentiality: `bytes32` ciphertexts for choice + house card; no indexer can query the move pre-reveal.
- Fairness: `FHE.randEuint8(16)` runs **after** your commit is sealed (same tx).
- Functionality: full round (commit → public decrypt → `checkSignatures` → `RoundRevealed`).
- Code quality: 5 green tests + `prettier` + `solhint`.

**Repo.** [TBA — set your GitHub URL here]
**Contract (Sepolia).** [TBA — your deployed address]
**Etherscan.** [TBA]
**X.** [TBA — your X URL]
**Submission form.** https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming