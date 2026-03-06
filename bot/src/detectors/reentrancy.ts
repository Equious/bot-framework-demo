import type { PublicClient } from "viem"
import type { IDetector, ResolvedFunction, DetectionResult } from "./types.js"
import { EMPTY_DETECTION } from "./types.js"

const ETH_TRANSFER_KEYWORDS = ["withdraw", "claim", "redeem", "send", "transfer"]

/**
 * Check bytecode for CALL opcode appearing before SSTORE in a function body.
 * This is a heuristic — not perfect but good for known patterns.
 *
 * CALL = 0xf1, SSTORE = 0x55
 */
function hasCallBeforeSstore(bytecode: string): boolean {
  const hex = bytecode.startsWith("0x") ? bytecode.slice(2) : bytecode
  const bytes = Buffer.from(hex, "hex")

  let lastCallIndex = -1
  let lastSstoreIndex = -1

  for (let i = 0; i < bytes.length; i++) {
    const op = bytes[i]
    if (op === 0xf1 || op === 0xf0 || op === 0xfa) {
      // CALL, CREATE, STATICCALL
      lastCallIndex = i
    }
    if (op === 0x55) {
      // SSTORE
      if (lastCallIndex !== -1 && lastCallIndex < i) {
        // There's a CALL before an SSTORE — potential reentrancy
        lastSstoreIndex = i
        if (lastSstoreIndex > lastCallIndex) return true
      }
    }

    // Skip PUSH data bytes
    if (op >= 0x60 && op <= 0x7f) {
      i += op - 0x5f // skip N bytes of push data
    }
  }

  return false
}

export class ReentrancyDetector implements IDetector {
  name = "Reentrancy"

  async detect(
    client: PublicClient,
    contractAddress: `0x${string}`,
    functions: ResolvedFunction[],
    botAddress: `0x${string}`,
  ): Promise<DetectionResult> {
    const candidates = functions.filter(
      (f) => f.signature && ETH_TRANSFER_KEYWORDS.some((kw) => f.signature!.toLowerCase().includes(kw)),
    )

    if (candidates.length === 0) {
      return EMPTY_DETECTION
    }

    // Check ETH balance
    let ethBalance = 0n
    try {
      ethBalance = await client.getBalance({ address: contractAddress })
    } catch {
      // ignore
    }

    // Get bytecode for static analysis
    let bytecode = "0x"
    try {
      bytecode = (await client.getBytecode({ address: contractAddress })) ?? "0x"
    } catch {
      // ignore
    }

    const hasStaticPattern = hasCallBeforeSstore(bytecode)
    const matchedFunctions: string[] = []

    // Try calling each candidate
    let callSucceeds = false
    for (const fn of candidates) {
      if (!fn.signature) continue
      const calldata = fn.selector as `0x${string}`
      try {
        await client.call({
          to: contractAddress,
          account: botAddress,
          data: calldata,
        })
        matchedFunctions.push(fn.signature)
        callSucceeds = true
      } catch (e: unknown) {
        const errMsg = String(e).toLowerCase()
        // Not a lock-style revert
        const isReentrancyGuard =
          errMsg.includes("reentrant") || errMsg.includes("locked") || errMsg.includes("mutex")
        if (!isReentrancyGuard) {
          matchedFunctions.push(fn.signature)
        }
      }
    }

    if (hasStaticPattern && callSucceeds && ethBalance > 0n) {
      return {
        vulnerable: true,
        confidence: "high",
        description: `CALL opcode before SSTORE detected in bytecode — classic reentrancy pattern. ETH balance: ${ethBalance} wei`,
        matchedFunctions,
        suggestedAttack: "Deploy a reentrant attacker contract that calls back into the vulnerable function on receive()",
      }
    }

    if (hasStaticPattern && matchedFunctions.length > 0) {
      return {
        vulnerable: true,
        confidence: "medium",
        description: "Possible reentrancy: CALL before SSTORE pattern in bytecode with ETH-related functions present",
        matchedFunctions,
      }
    }

    return EMPTY_DETECTION
  }
}
