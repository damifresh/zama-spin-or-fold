# X / Twitter post — Spin-or-Fold

Two drafts to pick from. Either works. Both under 280 chars + link.

---

## Draft A — short, confident

> ❓ What can a chain that *keeps state encrypted* do that a transparent
> chain can't?
>
> I built a game as the answer.
> ⚡ Spin-or-Fold — Encrypted Blackjack
>
> 🃏 I commit `HIT` or `FOLD` — as a ciphertext, not a choice.
> 🎲 The House draws *after* my move is sealed (on-chain, FHE CSPRNG).
> 🔐 Zama KMS signs the decryption.
> ⚖️ `FHE.checkSignatures` verifies on-chain. Tamper the proof → revert.
>
> 1 round, 4 ciphertexts, 0 plaintexts on the wire.
>
> 📼 90-second full round (commit → KMS → on-chain → settle):
> [video link]
>
> 🛩 Local demo: [local-ui-url]
> 🔗 Code + 5 passing tests: [github-url]
>
> Zama Dev Program S5 · Confidential Gaming
>
> \#FHE #Zama #FHEVM #Blackjack #ConfidentialGaming #GameDev

**Char count target:** ≤ 280 (with link shortened via t.co to 23)
**Count:** ~215 chars (excluding link overflow — t.co absorbs the first link)

---

## Draft B — punchier, meme-adjacent

> me: let me put a stateful game on a blockchain where the *whole game* is
> encrypted.
> blockchain: aww
>
> Spin-or-Fold ⚡
> 1. I encrypt HIT or FOLD → ciphertext on-chain
> 2. House draws from `FHE.randEuint8(16)` — can't see my move
> 3. Zama KMS signs the decryption
> 4. `FHE.checkSignatures` on-chain: forged clear → revert
>
> 📼 full round @ 90s
> [video link]
> 📁 code @ [github-url]
> 🎮 play @ [local-ui-url]
>
> \#FHE #ZamaDevProgram #S5 #FHEVM #ConfidentialGaming

---

## The "one-liner" (alternative for comments / status bio)

> A one-round encrypted blackjack where the *state* never leaves the
> KMS, but the *proof* lands on-chain.
> 📼 [video] · 📁 [github]

---

## Tags to attach on the actual post

`#FHE` `#ConfidentialComputing` `#Zama` `#ZamaDevProgram` `#S5`
`#FHEVM` `#Blackjack` `#GameDev` `#Web3` `#ZeroKnowledge`

---

## Caption screenshot idea (for Etherscan-style proof)

A still of the local demo UI showing:
- `RUNS` panel with row `"5 · HIT · House 3 (3 pts) · ✓"`
- The `RoundRevealed` event hash visible
- The `TAMPER` button (shows the "KMSInvalidSigner revert" error in production)

This is the single most convincing "proof it works" image to attach.
The video link + GH link in the post cover the rest.

---

## Timing (recommended)

- **Before** uploading video: verify the local demo is *actually up*
  (run `curl http://127.0.0.1:8791/health` and confirm 200).
- **Before** posting: open every URL on a cold phone to make sure the
  links don't 404.
- **Post** to Zama X *and* to your own X so it appears in the DM / reply
  thread that the program scans.
- **Reference** the X post URL on the Zama form (so the jury can see you
  posted it).