import type { PublicClient } from "viem"
import type { IDetector, ResolvedFunction, DetectionResult } from "./types.js"
import { EMPTY_DETECTION } from "./types.js"

const WITHDRAW_KEYWORDS = ["withdraw", "drain", "sweep", "pull", "rescue", "claim"]

export class UnprotectedWithdrawDetector implements IDetector {
  name = "UnprotectedWithdraw"

  async detect(
    client: PublicClient,
    contractAddress: `0x${string}`,
    functions: ResolvedFunction[],
    botAddress: `0x${string}`,
  ): Promise<DetectionResult> {
    const candidates = functions.filter(
      (f) => f.signature && WITHDRAW_KEYWORDS.some((kw) => f.signature!.toLowerCase().includes(kw)),
    )

    if (candidates.length === 0) {
      return EMPTY_DETECTION
    }

    const matchedFunctions: string[] = []
    let highConfidence = false
    let mediumConfidence = false

    // Check ETH balance
    let ethBalance = 0n
    try {
      ethBalance = await client.getBalance({ address: contractAddress })
    } catch {
      // ignore
    }

    for (const fn of candidates) {
      if (!fn.signature) continue

      // Build calldata for the function — we try calling with minimal args
      const calldata = fn.selector as `0x${string}`

      try {
        await client.call({
          to: contractAddress,
          account: botAddress,
          data: calldata,
        })
        // Call succeeded — no access control!
        matchedFunctions.push(fn.signature)
        if (ethBalance > 0n) {
          highConfidence = true
        } else {
          mediumConfidence = true
        }
      } catch (e: unknown) {
        // If it reverts, check revert reason
        const errMsg = String(e).toLowerCase()
        const isAuthRevert =
          errMsg.includes("owner") ||
          errMsg.includes("auth") ||
          errMsg.includes("access") ||
          errMsg.includes("onlyowner") ||
          errMsg.includes("caller") ||
          errMsg.includes("forbidden") ||
          errMsg.includes("unauthorized")

        if (!isAuthRevert) {
          // Reverted for non-auth reason — could be wrong args, still suspicious
          matchedFunctions.push(`${fn.signature} (reverts w/o auth check)`)
          mediumConfidence = true
        }
      }
    }

    if (highConfidence) {
      return {
        vulnerable: true,
        confidence: "high",
        description: `Unprotected withdrawal function callable by anyone with ETH balance ${ethBalance} wei`,
        matchedFunctions,
        suggestedAttack: `Call ${matchedFunctions[0]?.split(" ")[0] ?? "withdraw"} directly from bot address`,
      }
    }

    if (mediumConfidence) {
      return {
        vulnerable: true,
        confidence: "medium",
        description: "Withdrawal function lacks clear access control (no auth revert detected)",
        matchedFunctions,
        suggestedAttack: "Manually verify — function may be callable without proper auth",
      }
    }

    return EMPTY_DETECTION
  }
}
