import type { PublicClient } from "viem"
import type { IDetector, ResolvedFunction, DetectionResult } from "./types.js"
import { EMPTY_DETECTION } from "./types.js"

const ADMIN_KEYWORDS = ["initialize", "init", "setup", "setowner", "mint", "pause", "unpause", "upgrade", "sweep", "admin", "setprice", "setfee", "setmoderator"]

export class AccessControlDetector implements IDetector {
  name = "AccessControl"

  async detect(
    client: PublicClient,
    contractAddress: `0x${string}`,
    functions: ResolvedFunction[],
    botAddress: `0x${string}`,
  ): Promise<DetectionResult> {
    const candidates = functions.filter(
      (f) => f.signature && ADMIN_KEYWORDS.some((kw) => f.signature!.toLowerCase().includes(kw)),
    )

    if (candidates.length === 0) {
      return EMPTY_DETECTION
    }

    const matchedFunctions: string[] = []
    let highConfidence = false
    let mediumConfidence = false

    for (const fn of candidates) {
      if (!fn.signature) continue
      const calldata = fn.selector as `0x${string}`

      try {
        await client.call({
          to: contractAddress,
          account: botAddress,
          data: calldata,
        })
        // Call succeeded — no access control on admin function!
        matchedFunctions.push(fn.signature)
        highConfidence = true
      } catch (e: unknown) {
        const errMsg = String(e).toLowerCase()
        const isAuthRevert =
          errMsg.includes("owner") ||
          errMsg.includes("auth") ||
          errMsg.includes("access") ||
          errMsg.includes("admin") ||
          errMsg.includes("onlyowner") ||
          errMsg.includes("caller") ||
          errMsg.includes("forbidden") ||
          errMsg.includes("unauthorized") ||
          errMsg.includes("not owner")

        if (!isAuthRevert) {
          // Reverted but NOT because of access control — suspicious!
          matchedFunctions.push(`${fn.signature} (no auth revert)`)
          mediumConfidence = true
        }
      }
    }

    if (highConfidence) {
      return {
        vulnerable: true,
        confidence: "high",
        description: "Admin/privileged function callable by anyone — no access control!",
        matchedFunctions,
        suggestedAttack: `Call ${matchedFunctions[0]?.split(" ")[0] ?? "initialize"} directly to take ownership or manipulate state`,
      }
    }

    if (mediumConfidence) {
      return {
        vulnerable: true,
        confidence: "medium",
        description: "Admin function exists — revert reason suggests possible access control bypass or wrong args",
        matchedFunctions,
      }
    }

    return EMPTY_DETECTION
  }
}
