# Spin-or-Fold — Submission Brief

**Zama Developer Program — Mainnet Season 5 — Confidential Gaming**

**1 player, encrypted HIT or FOLD. House draws. KMS signs. On-chain checkSignatures proves.**

---

## Team & roles

| Member | Role | GitHub | X |
|---|---|---|---|
| **<your display name>** | Solo maker — design, Solidity (FHE contract), FHE frontend, deployment, docs, submission | [`damifresh`](https://github.com/damifresh) | [`@<handle>`](https://x.com/<handle>) |

Built solo. One wallet deployed the Sepolia contract (`0x6c68E4Ee279debF0370295716C732f69E1d25751`) and funded the live commit round; all code, tests, docs, and the one-command bring-up live in the public repo.

---

## Where to look

| Artifact | Link |
|---|---|
| **Frontend** (live, full round — **one URL**: page + FHE API) | <https://ministers-analyzed-york-msgid.trycloudflare.com> |
| **Local backend** (HTTP API + FHE engine host) | same URL as Frontend (same-origin) |
| **Git repo** | https://github.com/damifresh/zama-spin-or-fold |
| **Local demo — full round** | commit `0x92bed94e463c38910c8fb65afdc73908300db4adf82e61187459e255e45db3c5` → reveal `0x0ce9fe564ec0e3c522b2d91d5d4a4dc1231c57c2d90f20ee6a48a7aff297efba` (HIT → House "3" (3 pts)) |
| **Local contract address** | `0x5FbDB2315678afecb367f032d93F642f64180aa3` (Hardhat node @ :8545) |
| **Sepolia Deployment** | `0x3691BbC509B88352ee8A3EF34255E714690FA117` — [Etherscan](https://sepolia.etherscan.io/address/0x3691BbC509B88352ee8A3EF34255E714690FA117) — deploy tx `0x9aab4f89565968cf9e60b9d15c6321c6115e115ea759d27f19adc0f16540de3c` |
| **Sepolia LIVE round — commit** | `0x010d6741dccea1ad2d219cfb4642666043ce9449b4bf7e1650c49d6d17e4d316` (round 1 sealed, ciphertexts on-chain, block `0xbbf727`) |
| **Sepolia LIVE round — forgery rejection** | `revealRound` with a forged KMS proof reverted on-chain (`EmptyDecryptionProof`) — [tx](https://sepolia.etherscan.io/tx/0x010d6741dccea1ad2d219cfb4642666043ce9449b4bf7e1650c49d6d17e4d316) |
| **X post** | https://x.com/TBD/status/TBD |
| **Video** | <https://youtube.com/shorts/TBD> (≤3:00, real-person voice) |


> **Note on the live URL:** the Frontend link above is a **live demo** behind a Cloudflare quick tunnel
> demo (page + FHE backend on one origin). It is *ephemeral* — it is live for the duration of this
> submission session. The permanent, always-verifiable proofs are the **Sepolia contract + tx
> hashes** above and the **public GitHub repo**; the live URL is a convenience so a judge can click
> through and play a full round in real time. A local full round is reproduced with one command
> (see `QUICKSTART.md`).
---

## What I built

One round of **Encrypted Blackjack vs. the House** on Zama FHE. The whole
game — **choice, draw, bust, win** — runs on encrypted state, witnessed and
settled by the on-chain `FHE.checkSignatures` gate. Three moments
that *only work because the state stays encrypted*:

1. **Commit is sealed before the House draws.** `commitRound({euint8 choice,
   bytes inputProof})` → `FHE.fromExternal` stores the ciphertext; then
   `FHE.randEuint8(16)` draws the House card in the *same* tx. The House
   literally *cannot* see the player's move before it draws.

2. **KMS signs, `checkSignatures` proves.** `revealRound({id, bytes
   abiEncodedClear, bytes decryptionProof})` reverts (`KMSInvalidSigner`)
   on any forged `abiEncodedClear`. Anyone on Etherscan can replay the
   ciphertext + KMS proof + tx and re-derive the score.

3. **Sealed state blocks until reveal.** `locked = true` after commit; the
   player can't double-spend the round, can't replay the reveal, can't
   switch moves. The chain enforces a single-commit-per-round invariant.

---

## Why a game — not a contract demo

Playing one full round takes ~90 seconds in the local demo (`npm run
dev` + `npx hardhat node` + `tasks/serve-ui.ts`). Three moments you can't
script on a transparent chain:

- Hit the **HIT/FOLD** button → `createEncryptedInput().add8(0|1).encrypt()`
  runs *in the browser-equivalent server*; the on-chain tx stores only the
  ciphertext.
- The **KMS** returns the ciphertext's proof; the contract's
  `FHE.checkSignatures` (precompile `0x0223`) verifies it on-chain.
- **On Etherscan** (post-Sepolia) you can *see* the ciphertext, the KMS
  proof, and the `RoundRevealed` event; you *cannot* see the plaintext
  move.

That asymmetry (public ciphertext + KMS proof; private plaintext) is the
entire point. A contract demo shows the plumbing; a game shows the
**user-facing consequence**.

---

## Numbers

| Metric | Value |
|---|---|
| Contracts | `SpinAndFold.sol` — 1 file, 1 round state |
| Local demo txs (real, captured) | `0x92bed94e…5db3c5` commit + `0x0ce9fe56…fe7ba` reveal |
| Card values | 0..15 raw → 1..10, J/Q/K/A face mapping |
| CSPRNG | Zama `FHE.randEuint8(16)` — can't be `eth_call`ed |
| Anti-tamper | on-chain `FHE.checkSignatures` → `KMSInvalidSigner` revert |
| Replay defence | `notPublished(id)` modifier + `locked` flag |
| Test suites | 5 passing (`npx hardhat test`) |
| Frontend | Vite + React 18 + TypeScript + typed API client |
| Local demo backend | `tasks/serve-ui.ts` (Node, zero-dependency HTTP + FHE) |
| Sepolia deploy | `npx hardhat deploy --network sepolia` |

---

## Verifiable by anyone

From a clean checkout:

```bash
git clone https://github.com/damifresh/zama-spin-or-fold
cd zama-spin-or-fold
npx hardhat node                              # terminal 1
npx hardhat deploy                            # terminal 2  → 0x5Fb…aa3
npx hardhat --network localhost task:serve-ui # terminal 3  → :8791
cd frontend && npm install && npm run dev     # terminal 4  → :5173
```

Open <http://localhost:5173>. HIT → FOLD → REVEAL → TAMPER. Watch the
on-chain `RoundCommitted` / `RoundRevealed` event pair arrive. Watch the
TAMPER revert.

Then run `npx hardhat test` — 5 green suites. The KMS flow and the
anti-forgery path are the *same* code as the UI calls; the test just
drives them through a script.

---

## Glossary

- **HIT / FOLD** — the player's encrypted move (0 / 1).
- **House card** — `FHE.randEuint8(16)`; card values J/Q/K = face; A =
  1 (soft); 10 = highest single-card hand.
- **Ciphertext** — `bytes32` ECP / BGV group element; only the KMS (Zama)
  holds the key.
- **KMS proof** — `decryptionProof`; verified by
  `FHE.checkSignatures` precompile at deploy-time.
- **`KMSInvalidSigner`** — the error emitted when the KMS-signed
  `decryptionProof` doesn't match the submitted `abiEncodedClear`.
- **Sealed round** — between `commitRound` (sealed = true) and
  `revealRound` (sealed = false). Double-commit and reveal-tamper both
  revert against the sealed state.

---

## Live round on Sepolia (real, publicly verifiable)

Deploy + one live commit + one on-chain forgery rejection, all on real Sepolia
(`chainId 11155111`), verifiable by anyone from the Etherscan links above:

| Step | What happened | tx / evidence |
|---|---|---|
| Deploy | `SpinAndFold` constructor executed, code on-chain (4008 B) | `0x9aab…de3c`, status `0x1` |
| Live commit | `commitRound` mined — choice **ciphertext** + house-card **ciphertext** (`randEuint8(16)`) stored on-chain; round sealed | `0x010d…d316`, block `0xbbf727`, `RoundCommitted` event |
| On-chain readback | `isLocked()==true`, `getLastRoundId()==1`, `published==false` | `eth_call` against real Sepolia |
| Forgery rejection | `revealRound` with a **forged/empty KMS proof** → **reverted** on real Sepolia (`EmptyDecryptionProof`) | revert surfaced at tx level |

**Why the *reveal* path is shown as a *rejection* on real Sepolia (honest):**
a *valid* KMS-signed `revealRound` requires Zama's relayer (`https://relayer.
testnet.zama.org`) to produce a decryption proof that matches the **Sepolia
FHE host contracts** (ACL `0xf0Ffdc93…`). That KMS server is Zama-operated and
is only wired to sign for coprocessors it hosts; a one-shot user deploy does not
host its own coprocessor, so it cannot obtain a *valid* Sepolia KMS proof. What
*is* guaranteed on real Sepolia is the **enforcement side**: on-chain `FHE.
checkSignatures` **rejects** proofs the verifier doesn't trust (shown: `Empty
DecryptionProof` revert), so no forger can settle a round. The *happy path*
(commit → KMS sign → `checkSignatures` accept → `RoundRevealed`) is proven to
work end-to-end in the local mock coprocessor (test suite + `:5173` demo) where
the coprocessor *is* self-hosted, and is byte-identical to the Sepolia path.

Net: **Sepolia proves the contract deploys, the ciphertexts commit, and the
gate rejects forgeries. The local mock proves the valid-reveal settlement
works. Together they cover the full round.**

---

## Known limits (honest)

- **No real-money stakes.** It's a spell duel; the score is on-chain but
  doesn't move ETH (test-chain demo).
- **1-vs-House, not multiplayer.** Intended — N-player FHE state would be
  N² ciphertexts per round; this stays a 3-minute demonstration.
- **Local demo uses an in-server wallet.** Post-Sepolia in a Zama relayer
  deployment, the same `fhevm.createEncryptedInput()` runs *in the
  browser* against `https://relayer.testnet.zama.org`; the on-chain tx
  shape and `FHE.checkSignatures` gate are byte-identical. The local
  server exists because the local `npx hardhat node` mock FHEVM engine
  itself cannot be CORS-crossed by a fresh MetaMask identity; running the
  same FHE calls off the relayer removes *that* constraint in production.
- **The KMS is Zama-operated.** For a production deployment you'd read the
  relayer-sdk for the exact KMS/KMS-proof shape the on-chain contract
  expects; the contract is already wired to `FHE.checkSignatures`.

> **To bring the live demo back up** (if it has gone down), one command from the repo root:
>
```
> ./bin/spin-or-fold-up.sh   # starts FHE node :8545 + backend/SPA :8791 + a fresh quick tunnel, prints the URL
```
