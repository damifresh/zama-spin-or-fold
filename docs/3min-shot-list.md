3 MINUTE VIDEO SHOT LIST — Spin-or-Fold (Zama Season 5)
=======================================================

Total target: 2m50s → 3m00s. One take per scene; cut on action.

Scene 1 — 0:00–0:10  HOOK
  - Wide on a 24" screen, the Spin-or-Fold frontend.
  - Narrate (real voice):
    "On a normal blockchain, every hand, every bet, every card is public.
     Not here. In Spin-or-Fold, the only thing on-chain is *ciphertext*.
     The game is encrypted from the moment you pick a spell."
  - Visual: cursor hovers over a single "Pick a Spell" card.

Scene 2 — 0:10–0:35  THE MOVE IS ENCRYPTED
  - Split-screen: left = `react` UI, right = terminal.
  - You click "HIT" (the spell). Show the ethers tx calldata in the terminal
    scroll past: `commitRound(0x04 0x1f ... e8 ... proof)`.
  - Narrate: "One byte of ciphertext. You can't tell from the explorer
    whether I picked hit or fold. The commit seals the round."
  - Visual: a `RoundCommitted` event showing the euint8 handle.

Scene 3 — 0:35–1:05  THE HOUSE DRAWS AFTER
  - Terminal shows `FHE.randEuint8(16)` being invoked *in the same tx*
    as the commit, on-chain.
  - Narrate: "The House's card is drawn *after* my choice is sealed —
    so it can't cherry-pick. That's the provably-fair part."
  - Visual: a Sealed indicator flipping off.

Scene 4 — 1:05–1:40  THE KMS SIGNS AND PROVES
  - Split-screen: left = frontend, right = terminal.
  - Terminal: `fhevm.publicDecrypt([choice, house])` returns the proof.
  - Narrate: "Anyone on the network can grab that proof, broadcast it to
    the contract, and verify — in one tx — that the KMS actually signed
    that the house card was 8 and the choice was 'hit'."
  - Visual: the `RoundRevealed` event on the explorer (sepolia.etherscan.io).

Scene 5 — 1:40–2:10  THE SETTLEMENT
  - Frontend shows: `Player 17 · House 19 → LOSE`
  - Narrate: "Score, bust, win — all encrypted on-chain, decrypted only
    once you accept the KMS proof. If I had used a public RNG, this exact
    number could have been known before I played. It can't."
  - Visual: the **exact** Ethereum tx hash from this recording.

Scene 6 — 2:10–2:40  THE FAIRNESS TEST
  - Run one of the test suites: `npx hardhat test test/SpinAndFold.ts -g "rejects a proof"`.
  - Narrate: "Try submitting a proof that doesn't match the ciphertext.
    The contract reverts with `KMSInvalidSigner`. That's the entire
    cryptographically-invariant part of the game."
  - Visual: the test running and showing `reverted`.

Scene 7 — 2:40–3:00  CTA
  - End card: "Built on Zama FHEVM, deployed on Sepolia. Repo, test suite,
    and contract verified at [URL]. Built with FHE. Thank you."
  - Visual: the contract address on the explorer + the repo link.

CUTS TO KEEP THE PACE
  - The "Pick a Spell" button at 0:10 — *snap*.
  - The calldata flash in Scene 2 — *fade to black* before it scrolls off.
  - The Sealed indicator flipping at 0:55 — *pulse*.
  - The test-revert flash at 2:35 — *freeze frame* 1s.

ACTING NOTES
  - Keep hands and face visible. Don't put your back to the screen.
  - Don't narrate the scroll bar; narrate the *meaning* of the bytes.
  - Aim for 150–180 words per minute. Cut to 3:00 max, not over.

DO NOT RECORD
  - Any private key, seed phrase, or `hardhat vars` output for a real wallet.
  - The `hardhat node` debug console or the admin panel.
  - Anything you don't want to be forever on-the-record.
```