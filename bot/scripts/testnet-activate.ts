#!/usr/bin/env tsx
/**
 * testnet-activate.ts
 *
 * Calls MockRegistryModerator.approveAttack() on the BattleChain testnet,
 * transitioning all ATTACK_REQUESTED agreements to UNDER_ATTACK.
 *
 * Unlike the local demo, no impersonation is needed — MockRegistryModerator
 * is permissionless on the testnet so any account can call it.
 *
 * Usage:
 *   npm run testnet:activate
 *   # or directly:
 *   tsx scripts/testnet-activate.ts
 *
 * Requires: PRIVATE_KEY or BOT_KEY set in bc-hackathon/.env or environment.
 */

import { createPublicClient, createWalletClient, http, parseAbi } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { attackRegistryAbi } from "../src/abis/attackRegistry.js"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))

// Load bc-hackathon/.env so BOT_KEY / PRIVATE_KEY are available
function loadEnv() {
  const envPath = join(__dirname, "../../../.env")
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([^#=\s][^=]*)=(.*)$/)
    if (m) process.env[m[1].trim()] ??= m[2].trim().replace(/^["']|["']$/g, "")
  }
}

loadEnv()

const RPC_URL        = "https://testnet.battlechain.com:3051"
const ATTACK_REGISTRY = "0x9E62988ccA776ff6613Fa68D34c9AB5431Ce57e1" as const
const MOCK_MODERATOR  = "0x6C2DFbdF0714FC8CE065039911758b2821818745" as const

const MOCK_ABI = parseAbi(["function approveAttack(address agreementAddress) external"])

// ─── Find ATTACK_REQUESTED agreements via event logs ─────────────────────────
async function findPending(publicClient: ReturnType<typeof createPublicClient>): Promise<`0x${string}`[]> {
  const eventAbi = attackRegistryAbi.find(
    (e): e is Extract<(typeof attackRegistryAbi)[number], { type: "event" }> =>
      e.type === "event" && "name" in e && e.name === "AgreementStateChanged",
  )!

  const logs = await publicClient.getLogs({
    address: ATTACK_REGISTRY,
    event: eventAbi,
    fromBlock: 0n,
    toBlock: "latest",
  })

  const latest = new Map<string, number>()
  for (const log of logs) {
    const args = log.args as { agreementAddress?: `0x${string}`; newState?: number }
    if (args.agreementAddress && args.newState !== undefined) {
      latest.set(args.agreementAddress.toLowerCase(), Number(args.newState))
    }
  }

  return [...latest.entries()]
    .filter(([, state]) => state === 2) // ATTACK_REQUESTED
    .map(([addr]) => addr as `0x${string}`)
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const rawKey = process.env.PRIVATE_KEY ?? process.env.BOT_KEY
  if (!rawKey) {
    console.error("  ERROR: Set PRIVATE_KEY or BOT_KEY in bc-hackathon/.env")
    process.exit(1)
  }

  const transport    = http(RPC_URL)
  const publicClient = createPublicClient({ transport })

  const chainId = await publicClient.getChainId()
  const chain = {
    id: chainId,
    name: "BattleChain Testnet",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [RPC_URL] } },
  }

  const key     = (rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`) as `0x${string}`
  const account = privateKeyToAccount(key)
  const wallet  = createWalletClient({ account, chain, transport: http(RPC_URL) })
  const chainedPublicClient = createPublicClient({ chain, transport: http(RPC_URL) })

  console.log(`\n  BattleChain Testnet — Activate Attack Mode`)
  console.log(`  RPC:            ${RPC_URL}`)
  console.log(`  Chain ID:       ${chainId}`)
  console.log(`  Caller:         ${account.address}`)
  console.log(`  MockModerator:  ${MOCK_MODERATOR}\n`)

  const pending = await findPending(publicClient)
  if (pending.length === 0) {
    console.log("  No agreements in ATTACK_REQUESTED state.")
    console.log("  Run 'npm run testnet:deploy' first.\n")
    process.exit(0)
  }

  console.log(`  Found ${pending.length} pending agreement(s): ${pending.join(", ")}\n`)

  for (const agreementAddress of pending) {
    console.log(`  Approving: ${agreementAddress}`)
    try {
      const hash = await wallet.writeContract({
        address: MOCK_MODERATOR,
        abi: MOCK_ABI,
        functionName: "approveAttack",
        args: [agreementAddress],
      })
      console.log(`  TX: ${hash}`)
      await chainedPublicClient.waitForTransactionReceipt({ hash })
      console.log(`  UNDER_ATTACK!\n`)
    } catch (e) {
      console.error(`  Failed: ${e instanceof Error ? e.message : String(e)}\n`)
    }
  }

  console.log("  Done! Scanner will pick up the state change within seconds.\n")
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
