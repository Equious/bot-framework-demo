import { useState } from "react"
import type { ScanResult, ContractInfo } from "../App"
import { VulnBadges } from "./VulnBadges"
import { BountyMeter } from "./BountyMeter"

interface Props {
  results: ScanResult[]
}

const STATE_STYLES: Record<number, string> = {
  3: "bg-red-900/40 border-red-700 text-red-300",
  4: "bg-yellow-900/40 border-yellow-700 text-yellow-300",
}

const IDENTITY_LABELS: Record<number, string> = {
  0: "Anon",
  1: "Pseudo",
  2: "Named",
}

function formatEth(wei: string | bigint): string {
  const n = typeof wei === "bigint" ? wei : BigInt(wei || "0")
  return (Number(n) / 1e18).toFixed(4)
}

function formatCap(usd: string): string {
  const n = Number(BigInt(usd || "0"))
  if (n === 0) return "∞"
  return `$${n.toLocaleString()}`
}

function formatCountdown(cantChangeUntil: string): string {
  const ts = Number(BigInt(cantChangeUntil || "0"))
  const now = Math.floor(Date.now() / 1000)
  if (ts <= now) return "Expired"
  const secs = ts - now
  const days = Math.floor(secs / 86400)
  const hours = Math.floor((secs % 86400) / 3600)
  return `${days}d ${hours}h`
}

function ContractRow({ contract }: { contract: ContractInfo }) {
  const allDetections = contract.detections.filter((d) => d.vulnerable)

  return (
    <div className="bg-slate-900/60 rounded-lg p-3 border border-slate-800 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <code className="text-xs text-slate-400 font-mono">{contract.address}</code>
        <span className="text-xs text-slate-500">Ξ {formatEth(contract.ethBalance)}</span>
      </div>
      <div className="text-[10px] text-slate-600">
        {contract.functions.length} functions | {contract.bytecodeSize} bytes
      </div>
      {allDetections.length > 0 && (
        <div className="space-y-1 pt-1">
          {allDetections.map((det, i) => (
            <div key={i} className="text-xs">
              <div className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono mr-2 ${
                det.confidence === "high"
                  ? "bg-red-900/60 text-red-300"
                  : det.confidence === "medium"
                    ? "bg-yellow-900/60 text-yellow-300"
                    : "bg-slate-800 text-slate-400"
              }`}>
                {det.confidence.toUpperCase()}
              </div>
              <span className="text-slate-300">{det.description}</span>
              {det.matchedFunctions.length > 0 && (
                <div className="mt-0.5 ml-12 text-slate-500 font-mono text-[10px]">
                  {det.matchedFunctions.join(", ")}
                </div>
              )}
              {det.suggestedAttack && (
                <div className="mt-0.5 ml-12 text-yellow-500 text-[10px]">
                  💡 {det.suggestedAttack}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {contract.functions.length > 0 && (
        <details className="mt-1">
          <summary className="text-[10px] text-slate-600 cursor-pointer hover:text-slate-400">
            Show all functions ({contract.functions.length})
          </summary>
          <div className="mt-1 font-mono text-[10px] text-slate-600 grid grid-cols-2 gap-0.5">
            {contract.functions.map((f, i) => (
              <span key={i} title={f.selector}>
                {f.signature ?? f.selector}
              </span>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}

function TargetRow({ result }: { result: ScanResult }) {
  const [expanded, setExpanded] = useState(false)
  const allDetections = result.contracts.flatMap((c) => c.detections.filter((d) => d.vulnerable))
  const hasVulns = allDetections.length > 0
  const stateStyle = STATE_STYLES[result.state] ?? "bg-slate-800 border-slate-700 text-slate-400"

  return (
    <>
      <tr
        className={`border-b border-slate-800/50 cursor-pointer transition-colors ${
          hasVulns ? "hover:bg-red-950/20" : "hover:bg-slate-900/40"
        }`}
        onClick={() => setExpanded(!expanded)}
      >
        <td className="px-4 py-3">
          <div className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${hasVulns ? "bg-red-500 animate-pulse" : "bg-slate-600"}`} />
            <span className="font-medium text-sm text-slate-100">{result.protocolName}</span>
          </div>
          <div className="ml-3.5 text-[10px] text-slate-600 font-mono mt-0.5">{result.agreementAddress}</div>
        </td>
        <td className="px-4 py-3">
          <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-mono ${stateStyle}`}>
            {result.stateLabel}
          </span>
        </td>
        <td className="px-4 py-3 text-center text-sm text-slate-400">{result.contracts.length}</td>
        <td className="px-4 py-3">
          <BountyMeter
            percentage={Number(result.bountyTerms.bountyPercentage)}
            retainable={result.bountyTerms.retainable}
          />
        </td>
        <td className="px-4 py-3 text-sm text-slate-400">{formatCap(result.bountyTerms.bountyCapUsd)}</td>
        <td className="px-4 py-3 text-xs text-slate-500">{IDENTITY_LABELS[result.bountyTerms.identity] ?? "?"}</td>
        <td className="px-4 py-3 text-xs text-slate-500">{formatCountdown(result.cantChangeUntil)}</td>
        <td className="px-4 py-3 text-sm">
          <span className={Number(BigInt(result.totalEthBalance || "0")) > 0 ? "text-amber-400" : "text-slate-600"}>
            Ξ {formatEth(result.totalEthBalance)}
          </span>
        </td>
        <td className="px-4 py-3">
          <VulnBadges detections={allDetections} />
        </td>
        <td className="px-4 py-3 text-slate-600 text-sm">{expanded ? "▲" : "▼"}</td>
      </tr>
      {expanded && (
        <tr className="bg-slate-950/60">
          <td colSpan={10} className="px-6 py-4">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Contracts in Scope
              </h3>
              <div className="grid gap-3">
                {result.contracts.map((contract) => (
                  <ContractRow key={contract.address} contract={contract} />
                ))}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

export function TargetTable({ results }: Props) {
  return (
    <div className="rounded-xl border border-slate-800 overflow-hidden">
      <table className="w-full text-left">
        <thead>
          <tr className="bg-slate-900/80 border-b border-slate-800">
            {["Protocol", "State", "Contracts", "Bounty", "Cap (USD)", "KYC", "Commit Window", "ETH Balance", "Vulnerabilities", ""].map(
              (h) => (
                <th key={h} className="px-4 py-3 text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                  {h}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {results.map((r) => (
            <TargetRow key={r.agreementAddress} result={r} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
