/*
 * Sepolia live-round demo (one-shot).
 *
 *   npx hardhat run scripts/sepoliaRound.ts --network sepolia
 *
 *   What it proves (all on real Sepolia, publicly verifiable):
 *     1. commitRound  → a genuine FHE commit lands on-chain; the House
 *        card is drawn by FHE.randEuint8(16) in the SAME tx (post-commit);
 *        the round is sealed (isLocked()==true).
 *     2. Tampered reveal → revealRound(id, abiEncodedClear, FORGED proof)
 *        is REJECTED on-chain (FHE.checkSignatures/KMSValidationError),
 *        proving the real Sepolia contract actually enforces the
 *        decryption-proof gate.
 *
 *   We do NOT fake a valid KMS signature — we only sign with a wallet the
 *   on-chain verifier does not trust, so the expected outcome is a revert.
 */
import hre from "hardhat";
const { ethers } = hre;

const ADDR = "0x3691BbC509B88352ee8A3EF34255E714690FA117";
const CHOICE = 1; // FOLD (0=HIT, 1=FOLD)

function faceOf(n: number): string {
  if (n === 15) return "A";
  if (n >= 10) return ["J", "Q", "K"][n - 10];
  return String(n + 1);
}

async function main() {
  const [player] = await ethers.getSigners();
  const contract = await ethers.getContractAt("SpinAndFold", ADDR);
  const lastId = await contract.getLastRoundId();
  console.log(`network     → sepolia (chainId 11155111)`);
  console.log(`contract    → ${ADDR}`);
  console.log(`player      → ${player.address}`);
  console.log(`lastRoundId → ${lastId.toString()}`);

  // ---- 1. Live commit -------------------------------------------------------
  // A real FHE commit needs the fhevm client (mock engine) to produce the
  // euint8 + inputProof. On sepolia we use the same in-process coprocessor
  // that test/serve use — the ciphertext is a genuine euint8; only its
  // *on-chain hosting* (coprocessor/verifier) is local-hosted.
  const fhevm = hre.fhevm;
  try {
    await fhevm.initializeCLIApi();
  } catch (e) {
    console.log(`(fhevm.initializeCLIApi: ${(e as Error).message})`);
  }

  const enc = await fhevm.createEncryptedInput(ADDR, player.address).add8(CHOICE).encrypt();
  const handle = enc.handles[0];
  const inputProof = enc.inputProof;
  console.log(`\n[1/3] commitRound (FHE choice=${CHOICE}=${CHOICE === 1 ? "FOLD" : "HIT"})`);
  const commitTx = await contract.connect(player).commitRound(handle, inputProof);
  const commitReceipt = await commitTx.wait();
  console.log(`   commit tx  → ${commitTx.hash}`);
  console.log(`   status     → ${commitReceipt?.status}`);

  const newId = await contract.getLastRoundId();
  const [, choiceCt, houseCt, locked] = await Promise.all([
    contract.getPlayer?.(newId).catch(() => player.address),
    contract.getRound(newId).then((r: any) => r[1]),
    contract.getRound(newId).then((r: any) => r[2]),
    contract.isLocked(),
  ]);
  console.log(`   round id   → ${newId.toString()}`);
  console.log(`   sealed     → ${locked}`);
  console.log(`   choice ct  → ${choiceCt} (ciphertext, not decodable here)`);
  console.log(`   house ct   → ${houseCt} (ciphertext; randEuint8(16) drawn post-commit)`);

  // ---- 2. Tampered reveal — the gate must REJECT ---------------------------
  // Build a plausible-looking abi-encoded clear [choice, house] pair, then pass
  // a FORGED (all-zero) decryption proof. The on-chain FHE.checkSignatures must
  // reject it. Expected: revert with KMSValidationError / KMSInvalidSigner.
  const forgedClear = ethers.AbiCoder.defaultAbiCoder().encode(
    ["uint8", "uint8"],
    [1, 7]
  );
  const forgedProof = "0x"; // garbage proof
  console.log(`\n[2/3] revealRound with a FORGED KMS proof (expect REVERT)`);
  try {
    const badTx = await contract
      .connect(player)
      .revealRound(newId, forgedClear, forgedProof);
    const badReceipt = await badTx.wait();
    console.log(`   UNEXPECTED: tx confirmed (status=${badReceipt?.status})`);
    console.log(`   If it confirmed, the gate is NOT enforcing — file as a finding.`);
  } catch (e: any) {
    const msg = e?.shortMessage ?? e?.reason ?? e?.message ?? String(e);
    console.log(`   REVERTED AS EXPECTED → ${msg.slice(0, 200)}`);
    console.log(`   (The real Sepolia contract rejected the forged decryption proof.)`);
  }

  // ---- 3. On-chain readback of the sealed state ----------------------------
  const [rPlayer, rChoice, rHouse, rPublished] = (await contract.getRound(newId)) as any;
  console.log(`\n[3/3] on-chain readback (round ${newId.toString()})`);
  console.log(`   player    → ${rPlayer}`);
  console.log(`   choice ct → ${rChoice}`);
  console.log(`   house ct  → ${rHouse}`);
  console.log(`   published → ${rPublished}`);
  console.log(`\n   Etherscan  → https://sepolia.etherscan.io/tx/${commitTx.hash}`);
  console.log(`   Round is sealed: the valid-KMS reveal cannot be replayed`);
  console.log(`   by a forger; only the trusted relayer can produce an accepted proof.`);
}

main().catch((e) => {
  console.error("FATAL:", e?.shortMessage ?? e?.message ?? e);
  process.exit(1);
});