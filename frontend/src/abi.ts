export const ABI = [
  {
    type: "constructor",
    stateMutability: "nonpayable",
    inputs: [],
  },
  {
    type: "event",
    name: "RoundCommitted",
    inputs: [
      { indexed: true, internalType: "uint256", name: "id", type: "uint256" },
      { indexed: true, internalType: "address", name: "player", type: "address" },
      { indexed: false, internalType: "euint8", name: "choice", type: "bytes32" },
      { indexed: false, internalType: "euint8", name: "houseCard", type: "bytes32" },
    ],
  },
  {
    type: "event",
    name: "RoundRevealed",
    inputs: [
      { indexed: true, internalType: "uint256", name: "id", type: "uint256" },
      { indexed: false, internalType: "uint8", name: "choice", type: "uint8" },
      { indexed: false, internalType: "uint8", name: "houseCard", type: "uint8" },
      { indexed: false, internalType: "uint8", name: "houseFace", type: "uint8" },
      { indexed: false, internalType: "bool", name: "houseBust", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "commitRound",
    stateMutability: "nonpayable",
    inputs: [
      { internalType: "bytes32", name: "choice", type: "bytes32" },
      { internalType: "bytes", name: "inputProof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "revealRound",
    stateMutability: "nonpayable",
    inputs: [
      { internalType: "uint256", name: "id", type: "uint256" },
      { internalType: "bytes", name: "abiEncodedClear", type: "bytes" },
      { internalType: "bytes", name: "decryptionProof", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getRound",
    stateMutability: "view",
    inputs: [{ internalType: "uint256", name: "id", type: "uint256" }],
    outputs: [
      { internalType: "address", name: "player", type: "address" },
      { internalType: "euint8", name: "choice", type: "bytes32" },
      { internalType: "euint8", name: "houseCard", type: "bytes32" },
      { internalType: "bool", name: "published", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "getLastRoundId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ internalType: "uint256", name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "isLocked",
    stateMutability: "view",
    inputs: [],
    outputs: [{ internalType: "bool", name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "owner",
    stateMutability: "view",
    inputs: [],
    outputs: [{ internalType: "address", name: "", type: "address" }],
  },
] as const;

export const SPIN_AND_FOLD_ADDRESS =
  (import.meta as { env: Record<string, string | undefined> }).env?.VITE_SPIN_ADDRESS ?? "";

export const SEPOLIA_RPC =
  (import.meta as { env: Record<string, string | undefined> }).env?.VITE_SEPOLIA_RPC ??
  "https://eth-sepolia.g.alchemy.com/v2/demo";