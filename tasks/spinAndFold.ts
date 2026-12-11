import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

/**
 * task:play-round — interact with a locally-deployed SpinAndFold.
 *
 *   npx hardhat --network localhost task:play-round   # local node
 *   npx hardhat --network sepolia   task:play-round   # live Sepolia
 *
 *   The task does NOT publish KMS proofs on its own — it runs the commit
 *   path only.  For the verification gate, run the full `hardhat test`
 *   suite (`npx hardhat test`).
 */
task("task:play-round", "Runs one commitRound against a deployed SpinAndFold; public settlement via the test suite.")
  .addOptionalParam("address", "Deployed SpinAndFold address (uses hardhat-deploy by default)")
  .setAction(async function (args: TaskArguments, hre) {
    const { ethers, deployments, fhevm, network } = hre;

    await fhevm.initializeCLIApi();

    // Resolve the contract: either the optional --address, or the last deployment.
    const addr = args.address ?? (await deployments.get("SpinAndFold", { local: true }))?.address;
    if (!addr) {
      throw new Error(
        "SpinAndFold not found. Deploy first with:\n" +
          `  npx hardhat --network ${network.name} deploy`
      );
    }
    console.log(`SpinAndFold @ ${addr}`);

    const contract = await ethers.getContractAt("SpinAndFold", addr);
    const signers = await ethers.getSigners();
    const player = signers[0];
    const house  = signers[1];

    console.log(`\nPlayer: ${player.address}\nHouse:  ${house.address}`);
    console.log(`\n1/3  Player commits an encrypted choice (HIT=1)\n`);

    const enc = await fhevm
      .createEncryptedInput(addr, player.address)
      .add8(1) // HIT
      .encrypt();

    const commitTx = await contract.connect(player).commitRound(enc.handles[0], enc.inputProof);
    const receipt = await commitTx.wait();
    console.log(`   tx txhash = ${commitTx.hash}`);
    console.log(`   status    = ${receipt?.status}`);

    console.log(`\n2/3  Round is sealed; houseCard drawn on-chain post-commit.`);
    const sealed = await contract.isLocked();
    const lastId = await contract.getLastRoundId();
    console.log(`   sealed     = ${sealed}`);
    console.log(`   lastRound  = ${lastId}`);

    console.log(`\n3/3  Public KMS settlement: see the test suite.`);
    console.log(`   'npx hardhat test' exercises revealRound with a valid AND a tampered proof.`);

    console.log(`\nDone. Play again by running the same task; the sealed guard reverts further commits until reveal.`);
  });