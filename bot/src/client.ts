import { createPublicClient, http } from "viem"
import { config } from "./config.js"

// Use 2s polling so state changes appear near-instantly on local Anvil,
// and within a reasonable window on testnet.
const pollingInterval = config.rpcUrl.includes("localhost") || config.rpcUrl.includes("127.0.0.1") ? 1_000 : 4_000

export const client = createPublicClient({
  pollingInterval,
  transport: http(config.rpcUrl, {
    timeout: 30_000,
    retryCount: 3,
  }),
  chain: {
    id: Number(config.chainId),
    name: "BattleChain Testnet",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: {
      default: { http: [config.rpcUrl] },
    },
  },
})
