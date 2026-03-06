#!/usr/bin/env node
import { client } from "./client.js"
import { runScan } from "./scanner/runScan.js"
import { renderDashboard } from "./display/dashboard.js"
import { config } from "./config.js"
import chalk from "chalk"

const args = process.argv.slice(2)
const mode = args.includes("--watch") ? "watch" : "scan"

async function doScan(): Promise<void> {
  console.log(chalk.dim("Scanning BattleChain..."))
  const results = await runScan(client)
  renderDashboard(results)
}

if (mode === "watch") {
  console.log(chalk.cyan(`Watching BattleChain (refreshes every ${config.scanIntervalMs / 1000}s). Ctrl+C to exit.\n`))
  await doScan()
  setInterval(doScan, config.scanIntervalMs)
} else {
  await doScan()
}
