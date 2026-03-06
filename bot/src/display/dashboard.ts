import Table from "cli-table3"
import chalk from "chalk"
import type { ScanResult, ContractInfo, DetectionResult } from "../detectors/types.js"
import { IDENTITY_LABELS } from "../detectors/types.js"

function formatEth(wei: bigint): string {
  const eth = Number(wei) / 1e18
  return eth.toFixed(4)
}

function confidenceColor(confidence: "high" | "medium" | "low"): (s: string) => string {
  switch (confidence) {
    case "high":
      return chalk.red.bold
    case "medium":
      return chalk.yellow
    case "low":
      return chalk.dim
  }
}

function stateColor(state: number): (s: string) => string {
  switch (state) {
    case 3: // UNDER_ATTACK
      return chalk.red.bold
    case 4: // PROMOTION_REQUESTED
      return chalk.yellow
    default:
      return chalk.dim
  }
}

function formatDetections(contractInfos: ContractInfo[]): string {
  const allDetections = contractInfos.flatMap((c) => c.detections.filter((d) => d.vulnerable))
  if (allDetections.length === 0) return chalk.dim("none")

  return allDetections
    .map((d) => {
      const col = confidenceColor(d.confidence)
      return col(`[${d.confidence.toUpperCase()}] ${d.matchedFunctions[0] ?? d.description.slice(0, 30)}`)
    })
    .join("\n")
}

function formatCountdown(cantChangeUntil: bigint): string {
  const nowSec = BigInt(Math.floor(Date.now() / 1000))
  if (cantChangeUntil <= nowSec) return chalk.green("EXPIRED")
  const secs = Number(cantChangeUntil - nowSec)
  const days = Math.floor(secs / 86400)
  const hours = Math.floor((secs % 86400) / 3600)
  return chalk.yellow(`${days}d ${hours}h`)
}

export function renderDashboard(results: ScanResult[]): void {
  console.clear()
  console.log(chalk.cyan.bold("\n  ⚔  BattleChain Scanner Bot\n"))

  if (results.length === 0) {
    console.log(chalk.dim("  No attackable targets found. Waiting for contracts in UNDER_ATTACK state...\n"))
    return
  }

  const totalEth = results.reduce((sum, r) => sum + r.totalEthBalance, 0n)
  const vulnCount = results.filter((r) => r.contracts.some((c) => c.detections.some((d) => d.vulnerable))).length

  console.log(
    chalk.white(`  ${results.length} agreements | `) +
      chalk.red.bold(`Ξ ${formatEth(totalEth)} ETH at risk | `) +
      chalk.yellow(`${vulnCount} with detected vulnerabilities`) +
      "\n",
  )

  const table = new Table({
    head: [
      chalk.cyan("PROTOCOL"),
      chalk.cyan("STATE"),
      chalk.cyan("CONTRACTS"),
      chalk.cyan("BOUNTY%"),
      chalk.cyan("CAP(USD)"),
      chalk.cyan("RETAIN"),
      chalk.cyan("KYC"),
      chalk.cyan("COMMIT WINDOW"),
      chalk.cyan("ETH BALANCE"),
      chalk.cyan("VULNERABILITIES"),
    ],
    style: { head: [], border: ["dim"] },
    wordWrap: true,
    colWidths: [18, 16, 10, 8, 10, 7, 12, 13, 12, 45],
  })

  for (const result of results) {
    const hasVulns = result.contracts.some((c) => c.detections.some((d) => d.vulnerable))
    const nameFn = hasVulns
      ? chalk.red.bold
      : result.bountyTerms.retainable && Number(result.bountyTerms.bountyPercentage) >= 50
        ? chalk.green.bold
        : chalk.white

    table.push([
      nameFn(result.protocolName.slice(0, 16)),
      stateColor(result.state)(result.stateLabel),
      String(result.contracts.length),
      `${result.bountyTerms.bountyPercentage}%`,
      result.bountyTerms.bountyCapUsd === 0n ? "∞" : `$${Number(result.bountyTerms.bountyCapUsd).toLocaleString()}`,
      result.bountyTerms.retainable ? chalk.green("YES") : chalk.dim("NO"),
      IDENTITY_LABELS[result.bountyTerms.identity] ?? "?",
      formatCountdown(result.cantChangeUntil),
      `Ξ ${formatEth(result.totalEthBalance)}`,
      formatDetections(result.contracts),
    ])
  }

  console.log(table.toString())

  // Details section for vulnerable contracts
  const vulnResults = results.filter((r) => r.contracts.some((c) => c.detections.some((d) => d.vulnerable)))
  if (vulnResults.length > 0) {
    console.log(chalk.red.bold("\n  ⚠  Vulnerability Details\n"))
    for (const result of vulnResults) {
      console.log(chalk.white.bold(`  ${result.protocolName} (${result.agreementAddress})`))
      for (const contract of result.contracts) {
        const vulnDetections = contract.detections.filter((d) => d.vulnerable)
        if (vulnDetections.length === 0) continue
        console.log(chalk.dim(`    Contract: ${contract.address} | Ξ ${formatEth(contract.ethBalance)} | ${contract.functions.length} functions`))
        for (const det of vulnDetections) {
          const col = confidenceColor(det.confidence)
          console.log(col(`      [${det.confidence.toUpperCase()}] ${det.description}`))
          if (det.matchedFunctions.length > 0) {
            console.log(chalk.dim(`        Functions: ${det.matchedFunctions.join(", ")}`))
          }
          if (det.suggestedAttack) {
            console.log(chalk.yellow(`        Attack: ${det.suggestedAttack}`))
          }
        }
      }
      console.log()
    }
  }

  const scannedAt = new Date(results[0]?.scannedAt ?? Date.now()).toLocaleTimeString()
  console.log(chalk.dim(`  Last scanned: ${scannedAt}\n`))
}
