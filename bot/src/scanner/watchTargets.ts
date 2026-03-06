import { client } from "../client.js"
import { config } from "../config.js"
import { attackRegistryAbi } from "../abis/attackRegistry.js"

export type StateChangeCallback = (agreementAddress: `0x${string}`, newState: number) => void

/**
 * Watch for AgreementStateChanged events on the AttackRegistry.
 * Calls onStateChange immediately when a relevant log is seen.
 * Returns an unwatch function.
 */
export function watchAgreementStateChanges(onStateChange: StateChangeCallback): () => void {
  // Find the event ABI entry
  const eventAbi = attackRegistryAbi.find(
    (e): e is Extract<(typeof attackRegistryAbi)[number], { type: "event" }> =>
      e.type === "event" && "name" in e && e.name === "AgreementStateChanged",
  )!

  const unwatch = client.watchContractEvent({
    address: config.contracts.attackRegistry,
    abi: [eventAbi],
    eventName: "AgreementStateChanged",
    onLogs: (logs) => {
      for (const log of logs) {
        const args = log.args as { agreementAddress?: `0x${string}`; newState?: number }
        if (args.agreementAddress && args.newState !== undefined) {
          onStateChange(args.agreementAddress, Number(args.newState))
        }
      }
    },
    onError: (() => {
      let lastLogged = 0
      return (err: Error) => {
        // non-fatal — viem recreates the filter automatically; throttle log spam
        const now = Date.now()
        if (now - lastLogged > 60_000) {
          console.error("[watcher] event polling error (will retry):", err.message.split("\n")[0])
          lastLogged = now
        }
      }
    })(),
  })

  return unwatch
}
