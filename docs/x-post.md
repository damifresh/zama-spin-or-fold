SPIN-OR-FOLD — X POST DRAFTS (submission requirement)
=====================================================

Choose one; post to X before the close on Dec 14, 2026 23:59 AOE and
include a link to the submission form AND the deployed contract.

---

**DRAFT 1 — Punchy (140 chars, retweet-happy)**

Encrypted Blackjack. One round. Fully FHE.

Pick a spell, commit, the House draws, the KMS signs, the chain verifies.
The only bytes on-chain are ciphertext.

Play on Sepolia → [URL]
Built with Zama FHEVM 💜 #BuildWithFHE

---

**DRAFT 2 — Narrative (300 chars, closer to the "real person" vibe)**

I built a game that can't exist on a transparent chain.
👉 Spin-or-Fold — Encrypted Blackjack vs. the House.

You don't see your hit/fold in a tx until the KMS proves it.
The House can't cherry-pick its card. Anyone can verify.

Deployed on Sepolia: [URL]
Form: [submission-form-URL]
#zama #fhe #blackjack #sepolia

---

**DRAFT 3 — Technical for dev audience**

Confidential gaming, Season 5:
- Contract: commitRound(externalEuint8, bytes)
- House draws post-commit: FHE.randEuint8(16)
- Public KMS-signed settlement: fhevm.publicDecrypt + FHE.checkSignatures
- Tests: 5 suites, 1 vs. KMSInvalidSigner revert
- Deployed: Sepolia — Etherscan: [URL]
Says "fun" in the README but the whole proof is on-chain.

---

**TAGS**
@ZamaFHE #zama #fhe #encryptedblackjack #buildwithzama
#zama-s5 #sepolia #defi-gaming #confidential-gaming
#solidity #hardhat-web3

**MEDIA TO ATTACH**
- 2–3 screenshots of the frontend in action (pick a spell, sealed, settled).
- The Etherscan tx hash where the settlement happened.
- A 15-sec clip of the `npx hardhat test` run showing the KMSInvalidSigner revert.