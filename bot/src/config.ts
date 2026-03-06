export const config = {
  rpcUrl: process.env.RPC_URL ?? "https://testnet.battlechain.com:3051",
  chainId: 325n,
  contracts: {
    attackRegistry: "0x9E62988ccA776ff6613Fa68D34c9AB5431Ce57e1" as `0x${string}`,
    agreementFactory: "0x0EbBEeB3aBeF51801a53Fdd1fb263Ac0f2E3Ed36" as `0x${string}`,
    safeHarborRegistry: "0xCb2A561395118895e2572A04C2D8AB8eCA8d7E5D" as `0x${string}`,
    battleChainDeployer: "0x8f57054CBa2021bEE15631067dd7B7E0B43F17Dc" as `0x${string}`,
  },
  // States we care about as scan targets
  attackableStates: [3, 4], // UNDER_ATTACK = 3, PROMOTION_REQUESTED = 4
  scanIntervalMs: 30_000,
  apiPort: 3001,
  botAddress: (process.env.BOT_ADDRESS ?? "0x0000000000000000000000000000000000000001") as `0x${string}`,
} as const

export type Config = typeof config
