import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { SpinAndFold, SpinAndFold__factory } from "../types";
import { expect } from "chai";

type Signers = {
  owner: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("SpinAndFold")) as SpinAndFold__factory;
  const c = (await factory.deploy()) as SpinAndFold;
  return { c, addr: await c.getAddress() };
}

// Parses the RoundCommitted event from a tx receipt. Assumes one such event exists.
// Matches the canonical pattern in Zama's `highest-die-roll` example.
function parseRoundCommitted(
  iface: any,
  receipt: any,
): { id: BigInt; choiceCt: string; houseCt: string } | undefined {
  if (!receipt) return undefined;
  const logs: any[] = Array.isArray(receipt.logs) ? receipt.logs : [receipt.logs];
  for (const log of logs) {
    const p = iface.parseLog(log);
    if (p && p.name === "RoundCommitted") {
      return {
        id: p.args[0],
        choiceCt: p.args[2],
        houseCt: p.args[3],
      };
    }
  }
  return undefined;
}

describe("SpinAndFold", function () {
  let spin: SpinAndFold;
  let spinAddr: string;
  let signers: Signers;

  beforeEach(async () => {
    const ethSigners = await ethers.getSigners();
    signers = { owner: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
    ({ c: spin, addr: spinAddr } = await deployFixture());
    if (!fhevm.isMock) this.skip(); // mock-dev-suite only
  });

  it("commits via an encrypted choice and seals the round", async () => {
    const enc = await fhevm
      .createEncryptedInput(spinAddr, signers.alice.address)
      .add8(1) // HIT
      .encrypt();
    const tx = await spin.connect(signers.alice).commitRound(enc.handles[0], enc.inputProof);
    await tx.wait();

    expect(await spin.isLocked()).to.eq(true);
    const n = await spin.getLastRoundId();
    expect(n).to.eq(1);

    const r1 = parseRoundCommitted(spin.interface, await tx.wait());
    expect(r1, "RoundCommitted not found").to.exist;
  });

  it("rejects a second commit while the round is sealed", async () => {
    const encA = await fhevm.createEncryptedInput(spinAddr, signers.alice.address).add8(1).encrypt();
    const txA = await spin.connect(signers.alice).commitRound(encA.handles[0], encA.inputProof);
    await txA.wait();

    const encB = await fhevm.createEncryptedInput(spinAddr, signers.bob.address).add8(0).encrypt();
    await expect(
      spin.connect(signers.bob).commitRound(encB.handles[0], encB.inputProof)
    ).to.be.revertedWith("SpinAndFold: Round already sealed");
  });

  it("settles a full round: commit, KMS public-decrypt, on-chain proof, reveal", async () => {
    // 1. Commit an encrypted HIT (choice = 1)
    const enc = await fhevm
      .createEncryptedInput(spinAddr, signers.alice.address)
      .add8(1)
      .encrypt();
    const tx = await spin.connect(signers.alice).commitRound(enc.handles[0], enc.inputProof);
    const receipt = await tx.wait();
    const r1 = parseRoundCommitted(spin.interface, receipt)!;

    // 2. KMS public-decrypt in the *same order* the contract will verify:
    //     [choice, houseCard]
    const results = await fhevm.publicDecrypt([r1.choiceCt, r1.houseCt]);
    expect(results.clearValues[r1.choiceCt]).to.be.a("bigint");
    expect(results.clearValues[r1.houseCt]).to.be.a("bigint");

    // 3. On-chain settlement via KMS proof; checkSignatures reverts on any mismatch.
    const revealTx = await spin
      .connect(signers.owner)
      .revealRound(r1.id, results.abiEncodedClearValues, results.decryptionProof);
    await revealTx.wait();

    expect(await spin.isLocked()).to.eq(false);
    const [, , , published] = await spin.getRound(r1.id);
    expect(published).to.eq(true);
  });

  it("rejects a proof that does NOT match the committed ciphertext (tampered clear values)", async () => {
    const enc = await fhevm
      .createEncryptedInput(spinAddr, signers.alice.address)
      .add8(1)
      .encrypt();
    const tx = await spin.connect(signers.alice).commitRound(enc.handles[0], enc.inputProof);
    const receipt = await tx.wait();
    const r1 = parseRoundCommitted(spin.interface, receipt)!;

    const results = await fhevm.publicDecrypt([r1.choiceCt, r1.houseCt]);

    // Tamper: fake the clear values. The KMS proof will not match, so
    // FHE.checkSignatures must revert with KMSInvalidSigner.
    const wrongAbi = ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint8", "uint8"],
      [
        (Number(results.clearValues[r1.choiceCt]) ^ 0xff) & 0xff,
        (Number(results.clearValues[r1.houseCt]) ^ 0xff) & 0xff
      ]
    );
    await expect(
      spin.revealRound(r1.id, wrongAbi, results.decryptionProof)
    ).to.be.reverted;
  });

  it("rejects a replayed reveal (idempotency guard)", async () => {
    const enc = await fhevm.createEncryptedInput(spinAddr, signers.alice.address).add8(1).encrypt();
    const tx = await spin.connect(signers.alice).commitRound(enc.handles[0], enc.inputProof);
    const receipt = await tx.wait();
    const r1 = parseRoundCommitted(spin.interface, receipt)!;

    const results = await fhevm.publicDecrypt([r1.choiceCt, r1.houseCt]);
    const revealTx = await spin.revealRound(
      r1.id,
      results.abiEncodedClearValues,
      results.decryptionProof
    );
    await revealTx.wait();

    // Reveal again with a fresh proof against the same round id must revert.
    const results2 = await fhevm.publicDecrypt([r1.choiceCt, r1.houseCt]);
    await expect(
      spin.revealRound(r1.id, results2.abiEncodedClearValues, results2.decryptionProof)
    ).to.be.revertedWith("SpinAndFold: Round already published");
  });
});