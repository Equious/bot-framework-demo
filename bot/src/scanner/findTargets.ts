import type { PublicClient } from "viem"
import { attackRegistryAbi } from "../abis/attackRegistry.js"
import { config } from "../config.js"

const EVENT_ABI = attackRegistryAbi.find(
  (e): e is Extract<(typeof attackRegistryAbi)[number], { type: "event" }> =>
    e.type === "event" && "name" in e && e.name === "AgreementStateChanged",
)!

// Fetch logs in chunks to avoid 502s on large ranges; retries once on failure.
async function fetchLogsChunked(client: PublicClient, fromBlock: bigint, toBlock: bigint) {
  const CHUNK = 500n
  const allLogs: Awaited<ReturnType<typeof client.getLogs>> = []
  for (let start = fromBlock; start <= toBlock; start += CHUNK) {
    const end = start + CHUNK - 1n < toBlock ? start + CHUNK - 1n : toBlock
    let attempts = 0
    while (attempts < 3) {
      try {
        const chunk = await client.getLogs({
          address: config.contracts.attackRegistry,
          event: EVENT_ABI,
          fromBlock: start,
          toBlock: end,
        })
        allLogs.push(...chunk)
        break
      } catch (err) {
        attempts++
        if (attempts >= 3) throw err
        await new Promise((r) => setTimeout(r, 1000 * attempts))
      }
    }
  }
  return allLogs
}

/**
 * Scan all AgreementStateChanged logs from block 0, build a map of
 * agreement → latest state, and return those in UNDER_ATTACK (3) or
 * PROMOTION_REQUESTED (4).
 */
export async function findAttackableTargets(client: PublicClient): Promise<`0x${string}`[]> {
  const latest = await client.getBlockNumber()
  const logs = await fetchLogsChunked(client, 0n, latest)

  // Build map: agreement → latest state (last log wins)
  const latestState = new Map<string, number>()
  for (const log of logs) {
    const args = (log as unknown as { args: { agreementAddress?: `0x${string}`; newState?: number } }).args
    if (args.agreementAddress && args.newState !== undefined) {
      latestState.set(args.agreementAddress.toLowerCase(), Number(args.newState))
    }
  }

  // Filter for attackable states
  const targets: `0x${string}`[] = []
  for (const [address, state] of latestState.entries()) {
    if ((config.attackableStates as readonly number[]).includes(state)) {
      targets.push(address as `0x${string}`)
    }
  }

  return targets
}
