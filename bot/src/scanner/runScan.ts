import type { PublicClient } from "viem"
import { findAttackableTargets } from "./findTargets.js"
import { fetchAgreementDetails } from "./fetchDetails.js"
import type { ScanResult } from "../detectors/types.js"

/**
 * Full scan: discover targets → fetch details → run detectors.
 * Returns sorted results: most ETH at risk first.
 */
export async function runScan(client: PublicClient): Promise<ScanResult[]> {
  const targets = await findAttackableTargets(client)

  if (targets.length === 0) {
    return []
  }

  const results = await Promise.allSettled(targets.map((addr) => fetchAgreementDetails(client, addr)))

  return results
    .filter((r): r is PromiseFulfilledResult<ScanResult> => r.status === "fulfilled")
    .map((r) => r.value)
    .sort((a, b) => (b.totalEthBalance > a.totalEthBalance ? 1 : -1))
}
