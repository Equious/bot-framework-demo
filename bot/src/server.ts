import { serve } from "@hono/node-server"
import { app, onStateChange } from "./api/routes.js"
import { watchAgreementStateChanges } from "./scanner/watchTargets.js"
import { config } from "./config.js"
import chalk from "chalk"

const port = config.apiPort

// Start the event watcher so SSE clients get immediate pushes on state changes
const unwatch = watchAgreementStateChanges((agreementAddress, newState) => {
  const label = newState === 3 ? "UNDER_ATTACK" : newState === 4 ? "PROMOTION_REQUESTED" : `state_${newState}`
  console.log(chalk.cyan(`[watcher] ${agreementAddress} → ${label}`))
  onStateChange(agreementAddress, newState).catch(console.error)
})

process.on("SIGINT", () => {
  unwatch()
  process.exit(0)
})

serve({ fetch: app.fetch, port }, () => {
  console.log(chalk.cyan(`\n  ⚔  BattleChain API Server`))
  console.log(chalk.white(`  API:      http://localhost:${port}/api/scan`))
  console.log(chalk.white(`  Stream:   http://localhost:${port}/api/scan/stream`))
  console.log(chalk.dim(`  Frontend: http://localhost:3000  (npm run dev:ui)\n`))
  console.log(chalk.dim(`  Watching AttackRegistry for state changes...\n`))
})
