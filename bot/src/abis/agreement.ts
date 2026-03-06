export const agreementAbi = [
  // View functions
  {
    type: "function",
    name: "getProtocolName",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getBountyTerms",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "bountyPercentage", type: "uint256" },
          { name: "bountyCapUsd", type: "uint256" },
          { name: "retainable", type: "bool" },
          { name: "identity", type: "uint8" }, // IdentityRequirements enum
          { name: "diligenceRequirements", type: "string" },
          { name: "aggregateBountyCapUsd", type: "uint256" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getBattleChainScopeAddresses",
    inputs: [],
    outputs: [{ name: "", type: "address[]" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getCantChangeUntil",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getBattleChainCaip2ChainId",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "getDetails",
    inputs: [],
    outputs: [
      {
        name: "details",
        type: "tuple",
        components: [
          { name: "protocolName", type: "string" },
          {
            name: "contactDetails",
            type: "tuple[]",
            components: [
              { name: "name", type: "string" },
              { name: "contact", type: "string" },
            ],
          },
          {
            name: "chains",
            type: "tuple[]",
            components: [
              { name: "assetRecoveryAddress", type: "string" },
              {
                name: "accounts",
                type: "tuple[]",
                components: [
                  { name: "accountAddress", type: "string" },
                  { name: "childContractScope", type: "uint8" },
                ],
              },
              { name: "caip2ChainId", type: "string" },
            ],
          },
          {
            name: "bountyTerms",
            type: "tuple",
            components: [
              { name: "bountyPercentage", type: "uint256" },
              { name: "bountyCapUsd", type: "uint256" },
              { name: "retainable", type: "bool" },
              { name: "identity", type: "uint8" },
              { name: "diligenceRequirements", type: "string" },
              { name: "aggregateBountyCapUsd", type: "uint256" },
            ],
          },
          { name: "agreementURI", type: "string" },
        ],
      },
    ],
    stateMutability: "view",
  },
  {
    type: "function",
    name: "isContractInScope",
    inputs: [{ name: "contractAddress", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "view",
  },
  // Owner functions (for scripts)
  {
    type: "function",
    name: "addAccounts",
    inputs: [
      { name: "caip2ChainId", type: "string" },
      {
        name: "newAccounts",
        type: "tuple[]",
        components: [
          { name: "accountAddress", type: "string" },
          { name: "childContractScope", type: "uint8" },
        ],
      },
    ],
    outputs: [],
    stateMutability: "nonpayable",
  },
] as const
