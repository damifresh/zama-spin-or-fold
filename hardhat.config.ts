import "@fhevm/hardhat-plugin";
import "@nomicfoundation/hardhat-chai-matchers";
import "@nomicfoundation/hardhat-ethers";
import "@nomicfoundation/hardhat-verify";
import "@typechain/hardhat";
import "hardhat-deploy";
import "hardhat-gas-reporter";
import type { HardhatUserConfig } from "hardhat/config";
import { vars } from "hardhat/config";
import "solidity-coverage";

import "./tasks/accounts";
import "./tasks/spinAndFold";
import "./tasks/revealRound";
import "./tasks/serve-ui";

// `npx hardhat vars setup` lists the variables that need to be set.
// MNEMONIC defaults to the hardhat junk mnemonic for local testing; override it
// (npx hardhat vars set MNEMONIC) to deploy with your own funded Sepolia account.
const MNEMONIC: string = vars.get("MNEMONIC", "test test test test test test test test test test test junk");

// Optional: deploy Sepolia with a raw private key instead of a mnemonic.
// When set, account 0 (the named `deployer`) becomes that key's wallet.
const PRIVATE_KEY: string = vars.get("PRIVATE_KEY", "");

// On-chain RPC. Defaults to the public Alchemy Sepolia endpoint (rate-limited but
// free). Set SEPOLIA_RPC_URL to your own Infura/Alchemy URL for heavier usage.
const SEPOLIA_RPC_URL = vars.get("SEPOLIA_RPC_URL", "https://eth-sepolia.g.alchemy.com/v2/demo");

function accounts(mnemonic: string, path?: string, count?: number) {
  const a: { mnemonic: string; path?: string; count?: number } = { mnemonic };
  if (path) a.path = path;
  if (count) a.count = count;
  return a;
}

const config: HardhatUserConfig = {
  defaultNetwork: "hardhat",
  namedAccounts: {
    deployer: 0,
  },
  etherscan: {
    apiKey: {
      sepolia: vars.get("ETHERSCAN_API_KEY", ""),
    },
  },
  gasReporter: {
    currency: "USD",
    enabled: process.env.REPORT_GAS ? true : false,
    excludeContracts: [],
  },
  networks: {
    hardhat: {
      // In-process FHEVM coprocessor (mock engine) runs here by default.
      // Used by `npx hardhat test`.
      accounts: accounts(MNEMONIC),
      chainId: 31337,
    },
    // Named network for the FHEVM-aware runner: `npx hardhat node` binds to
    // 8545 by default, so the companion `npx hardhat --network localhost ...`
    // tasks read that same node. The FHEVM plugin maps the network name
    // `localhost` to provider kind `HardhatNode` and asserts port 8545
    // (see FhevmEnvironment.ts __guessDefaultProvider). Do NOT rename this to
    // `anvil`: that maps to the Anvil provider kind and errors with
    // "Expecting Anvil, got Hardhat-CLI".
    localhost: {
      url: "http://127.0.0.1:8545",
      accounts: accounts(MNEMONIC, "m/44'/60'/0'/0/", 10),
      chainId: 31337,
    },
    sepolia: {
      // Deploy with EITHER a mnemonic (default) OR an explicit private key.
      // Setting PRIVATE_KEY switches account 0 (the `deployer`) to that key.
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : accounts(MNEMONIC, "m/44'/60'/0'/0/", 10),
      chainId: 11155111,
      // Zama KMS relayer endpoint required for in-browser fhevm encryption and
      // publicDecrypt on a public testnet. Sepolia is supported for dev; use the
      // Zama mainnet-fork equivalent for production.
      fhevmRelayer: { url: "https://kms-1.zama.org" },
      url: SEPOLIA_RPC_URL,
    },
  },
  paths: {
    artifacts: "./artifacts",
    cache: "./cache",
    sources: "./contracts",
    tests: "./test",
  },
  solidity: {
    version: "0.8.27",
    settings: {
      metadata: {
        // FHE allows verification without including the metadata hash
        // https://github.com/paulrberg/hardhat-template/issues/31
        bytecodeHash: "none",
      },
      optimizer: {
        enabled: true,
        runs: 800,
      },
      evmVersion: "cancun",
    },
  },
  typechain: {
    outDir: "types",
    target: "ethers-v6",
  },
};

export default config;