import { task } from "hardhat/config";
import type { HardhatRuntimeEnvironment } from "hardhat/types";
import { ethers } from "hardhat";

/**
 * task:reveal-round — settle the latest sealed round with the KMS-signed proof.
 *
 *   npx hardhat --network localhost task:reveal-round
 *   npx hardhat --network sepolia   task:reveal-round
 *
 * Flow (identical to what the web frontend does in live mode):
 *   1. read the latest sealed round  (choice ciphertext, houseCard ciphertext)
 *   2. publicDecrypt([choice, houseCard])      ← Zama relayer / KMS
 *   3. revealRound(id, clearValues, proof)     ← FHE.checkSignatures on-chain
 */
function faceOf(n: number): string {
  if (n === 15) return "A";
  if (n >= 10) return ["J", "Q", "K"][n - 10];
  return String(n + 1);
}

task("task:reveal-round", "Settles a sealed round with the KMS public-decrypt proof")
  .addOptionalParam("address", "Deployed SpinAndFold address (uses hardhat-deploy by default)")
  .addOptionalParam("round", "Round id to settle (defaults to the latest)")
  .setAction(async function (args: TaskArguments, hre: HardhatRuntimeEnvironment) {
    const { ethers, deployments, fhevm, network } = hre;

    await fhevm.initializeCLIApi();

    const live = (fhevm as { isMock?: boolean }).isMock === false;
    console.log(`mode        → ${live ? "LIVE (KMS via Zama relayer)" : "MOCK (in-process coprocessor)"}`);

    const addr = args.address ?? (await deployments.get("SpinAndFold", { local: true }))?.address;
    if (!addr) throw new Error("SpinAndFold not found. Deploy first.");
    const contract = await ethers.getContractAt("SpinAndFold", addr);

    // ---- 1. Latest sealed round --------------------------------------
    const idArg = args.round !== undefined ? BigInt(args.round) : null;
    const lastId = await contract.getLastRoundId();
    const id = idArg ?? lastId;
    if (id === 0n) throw new Error("No rounds yet. Commit one first.");
    const [, choiceCt, houseCt, published] = await contract.getRound(id);
    if (published) throw new Error(`Round ${id} already published.`);
    console.log(`\nsettling round ${id}`);
    console.log(`   choice ciphertext → ${choiceCt}`);
    console.log(`   house ciphertext  → ${houseCt}`);

    // ---- 2. Public decrypt (KMS) — ORDER MUST MATCH: [choice, house] --
    console.log("\n[2/3] publicDecrypt [choiceCt, houseCt] …");
    const results = await fhevm.publicDecrypt([choiceCt, houseCt]);
    const choiceClear = Number(results.clearValues[choiceCt]);
    const houseClear = Number(results.clearValues[houseCt]);
    console.log(`   KMS says: choice=${choiceClear}  (${choiceClear === 1 ? "FOLD" : "HIT"})`);
    console.log(`             houseCard=${houseClear}  (${faceOf(houseClear)})`);

    // ---- 3. On-chain settlement (checkSignatures gate) ----------------
    console.log("\n[3/3] revealRound …");
    const revealTx = await contract.revealRound(id, results.abiEncodedClearValues, results.decryptionProof);
    const receipt = await revealTx.wait();
    const locked = await contract.isLocked();
    console.log(`   tx        → ${revealTx.hash}`);
    console.log(`   status    → ${receipt?.status}`);
    console.log(`   locked    → ${locked}`);
    const youWin = choiceClear === 1 ? "FOLD — you kept your hand; the round closes." : "HIT — you drew a card; the round is sealed.";
    console.log(`\n   Verdict   → ${youWin}`);
    console.log("\nDone. KMS-signed proof verified on-chain — the round is public and final.");
  });