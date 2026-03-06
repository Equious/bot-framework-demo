import type { PublicClient } from "viem"
import type { IDetector, ResolvedFunction } from "./types.js"
import { UnprotectedWithdrawDetector } from "./unprotectedWithdraw.js"
import { ReentrancyDetector } from "./reentrancy.js"
import { AccessControlDetector } from "./accessControl.js"

export const detectors: IDetector[] = [
  new UnprotectedWithdrawDetector(),
  new ReentrancyDetector(),
  new AccessControlDetector(),
]

const FOURBYTE_BASE = "https://www.4byte.directory/api/v1/signatures/"

/**
 * Parse bytecode for function selectors by scanning PUSH4 + EQ patterns.
 * Returns array of 4-byte hex selectors.
 */
export function parseSelectorsFromBytecode(bytecode: string): string[] {
  const selectors = new Set<string>()
  // Remove 0x prefix
  const hex = bytecode.startsWith("0x") ? bytecode.slice(2) : bytecode
  const bytes = Buffer.from(hex, "hex")

  for (let i = 0; i < bytes.length - 5; i++) {
    const opcode = bytes[i]
    // PUSH4 = 0x63
    if (opcode === 0x63) {
      const selector = bytes.slice(i + 1, i + 5).toString("hex")
      // Skip obviously non-selector values (all zeros, all ff, etc.)
      if (selector !== "00000000" && selector !== "ffffffff") {
        // Check if followed by EQ (0x14) within a few bytes (dispatcher pattern)
        // EQ is usually right after or within 2 bytes of PUSH4
        for (let j = i + 5; j < Math.min(i + 8, bytes.length); j++) {
          if (bytes[j] === 0x14) {
            selectors.add(`0x${selector}`)
            break
          }
        }
      }
      i += 4 // skip the 4 pushed bytes
    }
  }

  return [...selectors]
}

const selectorCache = new Map<string, string | null>()

/**
 * Resolve a 4-byte selector to a human-readable signature via 4byte.directory.
 * Returns null if not found.
 */
async function resolveSelector(selector: string): Promise<string | null> {
  if (selectorCache.has(selector)) {
    return selectorCache.get(selector) ?? null
  }

  try {
    const url = `${FOURBYTE_BASE}?hex_signature=${selector}`
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) {
      selectorCache.set(selector, null)
      return null
    }
    const data = (await res.json()) as { results?: { text_signature: string }[] }
    const sig = data.results?.[0]?.text_signature ?? null
    selectorCache.set(selector, sig)
    return sig
  } catch {
    selectorCache.set(selector, null)
    return null
  }
}

/**
 * Full pre-processing: fetch bytecode → parse selectors → resolve signatures.
 * Returns ResolvedFunction[] to feed all detectors.
 */
export async function resolveContractFunctions(
  client: PublicClient,
  contractAddress: `0x${string}`,
): Promise<{ functions: ResolvedFunction[]; bytecodeSize: number }> {
  let bytecode: string
  try {
    bytecode = await client.getBytecode({ address: contractAddress }).then((b) => b ?? "0x")
  } catch {
    return { functions: [], bytecodeSize: 0 }
  }

  const bytecodeSize = (bytecode.length - 2) / 2

  if (bytecodeSize === 0) {
    return { functions: [], bytecodeSize: 0 }
  }

  const selectors = parseSelectorsFromBytecode(bytecode)

  // Resolve selectors in parallel (with rate-limit via batching)
  const BATCH_SIZE = 5
  const resolved: ResolvedFunction[] = []

  for (let i = 0; i < selectors.length; i += BATCH_SIZE) {
    const batch = selectors.slice(i, i + BATCH_SIZE)
    const sigs = await Promise.all(batch.map(resolveSelector))
    for (let j = 0; j < batch.length; j++) {
      resolved.push({ selector: batch[j], signature: sigs[j] })
    }
  }

  return { functions: resolved, bytecodeSize }
}
