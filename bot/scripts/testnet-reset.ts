#!/usr/bin/env tsx
/**
 * testnet-reset.ts
 *
 * Marks all UNDER_ATTACK / PROMOTION_REQUESTED agreements as CORRUPTED,
 * removing them from the scanner. Use this to clean up between test runs
 * before recording your demo.
 *
 * Only agreements where your wallet is the attackModerator (i.e. ones
 * you deployed) will be affected — other teams' contracts are untouched.
 *
 * Usage:
 *   npm run testnet:reset
 *   # or directly:
 *   tsx scripts/testnet-reset.ts
 *
 * Requires: PRIVATE_KEY or BOT_KEY in bc-hackathon/.env or environment.
 */

import { createPublicClient, createWalletClient, http, parseAbi } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { attackRegistryAbi } from "../src/abis/attackRegistry.js"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))

function loadEnv() {
  const envPath = join(__dirname, "../../../.env")
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([^#=\s][^=]*)=(.*)$/)
    if (m) process.env[m[1].trim()] ??= m[2].trim().replace(/^["']|["']$/g, "")
  }
}

loadEnv()

const RPC_URL         = process.env.RPC_URL ?? "https://testnet.battlechain.com:3051"
const ATTACK_REGISTRY = "0x9E62988ccA776ff6613Fa68D34c9AB5431Ce57e1" as const

const REGISTRY_ABI = parseAbi([
  "function markCorrupted(address agreementAddress) external",
  "function getAttackModerator(address agreementAddress) external view returns (address)",
])

// States visible in scanner — the ones we want to clear
const CLEARABLE_STATES = new Set([3, 4]) // UNDER_ATTACK, PROMOTION_REQUESTED

// ─── Find all agreements currently in clearable states ───────────────────────
async function findClearable(
  publicClient: ReturnType<typeof createPublicClient>,
  myAddress: string,
): Promise<`0x${string}`[]> {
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

  // Build map: agreement → latest state
  const latest = new Map<string, number>()
  for (const log of logs) {
    const args = log.args as { agreementAddress?: `0x${string}`; newState?: number }
    if (args.agreementAddress && args.newState !== undefined) {
      latest.set(args.agreementAddress.toLowerCase(), Number(args.newState))
    }
  }

  // Filter to clearable states
  const candidates = [...latest.entries()]
    .filter(([, state]) => CLEARABLE_STATES.has(state))
    .map(([addr]) => addr as `0x${string}`)

  if (candidates.length === 0) return []

  // Only include agreements where we are the attackModerator
  const moderators = await Promise.all(
    candidates.map((addr) =>
      publicClient.readContract({
        address: ATTACK_REGISTRY,
        abi: REGISTRY_ABI,
        functionName: "getAttackModerator",
        args: [addr],
      }),
    ),
  )

  return candidates.filter(
    (_, i) => (moderators[i] as string).toLowerCase() === myAddress.toLowerCase(),
  )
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
  const chainedClient = createPublicClient({ chain, transport: http(RPC_URL) })

  console.log(`\n  BattleChain Testnet — Reset Scanner`)
  console.log(`  RPC:     ${RPC_URL}`)
  console.log(`  Wallet:  ${account.address}\n`)

  const toCorrupt = await findClearable(publicClient, account.address)

  if (toCorrupt.length === 0) {
    console.log("  No UNDER_ATTACK / PROMOTION_REQUESTED agreements owned by your wallet.\n")
    process.exit(0)
  }

  console.log(`  Found ${toCorrupt.length} agreement(s) to corrupt:\n`)

  for (const agreementAddress of toCorrupt) {
    console.log(`  Corrupting: ${agreementAddress}`)
    try {
      const hash = await wallet.writeContract({
        address: ATTACK_REGISTRY,
        abi: REGISTRY_ABI,
        functionName: "markCorrupted",
        args: [agreementAddress],
      })
      console.log(`  TX: ${hash}`)
      await chainedClient.waitForTransactionReceipt({ hash })
      console.log(`  CORRUPTED — removed from scanner.\n`)
    } catch (e) {
      console.error(`  Failed: ${e instanceof Error ? e.message : String(e)}\n`)
    }
  }

  console.log("  Done. Scanner will no longer show these contracts.\n")
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
