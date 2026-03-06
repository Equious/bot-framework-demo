export const attackRegistryAbi = [
  // Events
  {
    type: "event",
    name: "AgreementStateChanged",
    inputs: [
      { name: "agreementAddress", type: "address", indexed: true },
      { name: "newState", type: "uint8", indexed: false },
    ],
  },
  {
    type: "event",
    name: "ContractRegistered",
    inputs: [
      { name: "contractAddress", type: "address", indexed: true },
      { name: "agreementAddress", type: "address", indexed: true },
    ],
  },
  // View functions
  {
    type: "function",
    name: "getAgreementState",
    inputs: [{ name: "agreementAddress", type: "address" }],
    outputs: [{ name: "", type: "uint8" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getAgreementForContract",
    inputs: [{ name: "contractAddress", type: "address" }],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getAgreementInfo",
    inputs: [{ name: "agreementAddress", type: "address" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "state", type: "uint8" },
          { name: "attackModerator", type: "address" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "isTopLevelContractUnderAttack",
    inputs: [{ name: "contractAddress", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getRegistryModerator",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getBattleChainDeployer",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
    stateMutability: "view",
  },
  // State-changing functions (for scripts)
  {
    type: "function",
    name: "authorizeAgreementOwner",
    inputs: [
      { name: "contractAddress", type: "address" },
      { name: "newOwner", type: "address" },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "requestUnderAttack",
    inputs: [{ name: "agreementAddress", type: "address" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
  {
    type: "function",
    name: "approveAttack",
    inputs: [{ name: "agreementAddress", type: "address" }],
    outputs: [],
    stateMutability: "nonpayable",
  },
] as const
