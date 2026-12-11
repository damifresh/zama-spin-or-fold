import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deploy } = hre.deployments;
  const { deployer } = await hre.getNamedAccounts();

  const deployed = await deploy("SpinAndFold", {
    from: deployer,
    log: true,
  });

  console.log("\n🗡️  Spin-and-Fold deployed:");
  console.log(`   contract  → ${deployed.address}`);
  console.log(`   network   → ${hre.network.name}`);
  console.log(`   explorer  → https://sepolia.etherscan.io/address/${deployed.address}`);
};
export default func;
func.id = "deploy_spin_and_fold";
func.tags = ["SpinAndFold"];