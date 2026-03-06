import { useState, useEffect, useRef } from "react"
import { StatusBar } from "./components/StatusBar"
import { TargetTable } from "./components/TargetTable"

export interface BountyTerms {
  bountyPercentage: string
  bountyCapUsd: string
  retainable: boolean
  identity: number
  diligenceRequirements: string
  aggregateBountyCapUsd: string
}

export interface DetectionResult {
  vulnerable: boolean
  confidence: "high" | "medium" | "low"
  description: string
  matchedFunctions: string[]
  suggestedAttack?: string
}

export interface ContractInfo {
  address: string
  ethBalance: string
  bytecodeSize: number
  functions: { selector: string; signature: string | null }[]
  detections: DetectionResult[]
}

export interface ScanResult {
  agreementAddress: string
  protocolName: string
  state: number
  stateLabel: string
  contracts: ContractInfo[]
  bountyTerms: BountyTerms
  cantChangeUntil: string
  totalEthBalance: string
  scannedAt: number
}

export default function App() {
  const [results, setResults] = useState<ScanResult[]>([])
  const [lastScan, setLastScan] = useState<number>(0)
  const [connected, setConnected] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const esRef = useRef<EventSource | null>(null)

  const connect = () => {
    if (esRef.current) {
      esRef.current.close()
    }

    setScanning(true)
    const es = new EventSource("/api/scan/stream")
    esRef.current = es

    es.onopen = () => {
      setConnected(true)
      setError(null)
    }

    es.onmessage = (e) => {
      setScanning(false)
      try {
        const data = JSON.parse(e.data) as { results: ScanResult[]; scannedAt: number }
        setResults(data.results)
        setLastScan(data.scannedAt)
      } catch {
        // ignore parse errors
      }
    }

    es.onerror = () => {
      setConnected(false)
      setScanning(false)
      setError("SSE connection lost. Reconnecting...")
      es.close()
      esRef.current = null
      // Retry after 3s
      setTimeout(connect, 3000)
    }
  }

  useEffect(() => {
    connect()
    return () => {
      esRef.current?.close()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const totalEth = results.reduce((sum, r) => sum + Number(BigInt(r.totalEthBalance || "0")) / 1e18, 0)
  const vulnCount = results.filter((r) =>
    r.contracts.some((c) => c.detections.some((d) => d.vulnerable)),
  ).length

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-200">
      <StatusBar
        contractCount={results.length}
        totalEth={totalEth}
        vulnCount={vulnCount}
        scanning={scanning}
        connected={connected}
        lastScan={lastScan}
      />

      <main className="px-4 py-6 max-w-[1600px] mx-auto">
        {error && (
          <div className="mb-4 px-4 py-3 bg-yellow-900/40 border border-yellow-700 rounded-lg text-yellow-300 text-sm">
            {error}
          </div>
        )}

        {results.length === 0 && !scanning && !error && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="text-4xl mb-4">⚔</div>
            <p className="text-slate-400 text-lg">No attackable targets found</p>
            <p className="text-slate-600 text-sm mt-2">
              Waiting for agreements in UNDER_ATTACK or PROMOTION_REQUESTED state
            </p>
            {connected && (
              <p className="text-green-600 text-xs mt-3">● Live — will update automatically</p>
            )}
          </div>
        )}

        {results.length > 0 && <TargetTable results={results} />}
      </main>
    </div>
  )
}
