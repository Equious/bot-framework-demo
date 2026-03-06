#!/usr/bin/env tsx
/**
 * activate-demo.ts
 *
 * Impersonates the BattleChain DAO moderator on a local Anvil fork and approves
 * all pending ATTACK_REQUESTED agreements → transitions them to UNDER_ATTACK.
 *
 * The SSE stream in the bot server will detect the state change within seconds
 * and push an update to all connected browser clients.
 *
 * Usage:
 *   npm run demo:activate
 *   # or directly:
 *   tsx scripts/activate-demo.ts
 */

import { createPublicClient, createWalletClient, http } from "viem"
import { attackRegistryAbi } from "../src/abis/attackRegistry.js"

const RPC_URL = process.env.RPC_URL ?? "http://localhost:8545"
const ATTACK_REGISTRY = "0x9E62988ccA776ff6613Fa68D34c9AB5431Ce57e1" as const

// Build a minimal transport first to query the actual chain ID,
// then reconstruct clients with the real chain so viem doesn't complain.
const transport = http(RPC_URL)

const publicClient = createPublicClient({ transport })

// ─── Find the DAO moderator ────────────────────────────────────────────────────
async function getModerator(): Promise<`0x${string}`> {
  return publicClient.readContract({
    address: ATTACK_REGISTRY,
    abi: attackRegistryAbi,
    functionName: "getRegistryModerator",
  }) as Promise<`0x${string}`>
}

// ─── Find agreements in ATTACK_REQUESTED state ────────────────────────────────
async function findPendingAgreements(): Promise<`0x${string}`[]> {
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
  const latestState = new Map<string, number>()
  for (const log of logs) {
    const args = log.args as { agreementAddress?: `0x${string}`; newState?: number }
    if (args.agreementAddress && args.newState !== undefined) {
      latestState.set(args.agreementAddress.toLowerCase(), Number(args.newState))
    }
  }

  // Return those in ATTACK_REQUESTED (state 2)
  return [...latestState.entries()]
    .filter(([, state]) => state === 2)
    .map(([addr]) => addr as `0x${string}`)
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\n  ⚔  BattleChain Demo — Activate Attack Mode`)
  console.log(`  RPC: ${RPC_URL}\n`)

  const moderator = await getModerator()
  console.log(`  DAO Moderator: ${moderator}`)

  const pending = await findPendingAgreements()
  if (pending.length === 0) {
    console.log(`\n  No agreements in ATTACK_REQUESTED state.`)
    console.log(`  Run 'npm run demo:setup' first to deploy test contracts.\n`)
    process.exit(0)
  }

  console.log(`  Found ${pending.length} pending agreement(s): ${pending.join(", ")}\n`)

  // ─── Resolve actual chain ID (fork preserves original chain ID) ──────────────
  const chainId = await publicClient.getChainId()
  const chain = {
    id: chainId,
    name: "BattleChain Fork",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [RPC_URL] } },
  }
  console.log(`  Chain ID: ${chainId}`)

  // ─── Fund moderator for gas (fork gives it no ETH by default) ───────────────
  await publicClient.request({
    // @ts-expect-error — Anvil-specific RPC method
    method: "anvil_setBalance",
    params: [moderator, "0x56BC75E2D63100000"], // 100 ETH in hex wei
  })

  // ─── Impersonate DAO moderator on Anvil ──────────────────────────────────────
  await publicClient.request({
    // @ts-expect-error — Anvil-specific RPC method
    method: "anvil_impersonateAccount",
    params: [moderator],
  })
  console.log(`  Impersonating DAO moderator...`)

  const wallet = createWalletClient({
    account: moderator,
    chain,
    transport: http(RPC_URL),
  })

  // Rebuild public client with correct chain for receipt polling
  const chainedPublicClient = createPublicClient({ chain, transport })

  // ─── Approve each pending agreement ──────────────────────────────────────────
  for (const agreementAddress of pending) {
    console.log(`  Approving: ${agreementAddress}`)
    try {
      const hash = await wallet.writeContract({
        address: ATTACK_REGISTRY,
        abi: attackRegistryAbi,
        functionName: "approveAttack",
        args: [agreementAddress],
      })
      console.log(`  TX: ${hash}`)

      // Wait for confirmation
      await chainedPublicClient.waitForTransactionReceipt({ hash })
      console.log(`  ✓ UNDER_ATTACK!`)
    } catch (e) {
      console.error(`  ✗ Failed: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  // ─── Stop impersonating ────────────────────────────────────────────────────
  await publicClient.request({
    // @ts-expect-error — Anvil-specific RPC method
    method: "anvil_stopImpersonatingAccount",
    params: [moderator],
  })

  console.log(`\n  Done! The scanner should update within seconds.`)
  console.log(`  Watch the browser at http://localhost:3000\n`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
