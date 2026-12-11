export class FhevmInstance {
  isMock = true;
  publicDecrypt = async (handles) => {
    throw new Error("local mock — see `hardhat test` for the real path");
  };
}