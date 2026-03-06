interface Props {
  contractCount: number
  totalEth: number
  vulnCount: number
  scanning: boolean
  connected: boolean
  lastScan: number
}

export function StatusBar({ contractCount, totalEth, vulnCount, scanning, connected, lastScan }: Props) {
  const ago = lastScan ? Math.floor((Date.now() - lastScan) / 1000) : null

  return (
    <header className="sticky top-0 z-10 bg-[#0d0d16] border-b border-slate-800 px-6 py-3">
      <div className="max-w-[1600px] mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-red-500 text-xl font-bold">⚔</span>
          <span className="text-slate-100 font-bold tracking-wide text-sm">BATTLECHAIN SCANNER</span>
        </div>

        <div className="flex items-center gap-6 text-sm">
          <Stat label="Agreements" value={String(contractCount)} color="text-slate-300" />
          <Stat
            label="ETH at Risk"
            value={`Ξ ${totalEth.toFixed(4)}`}
            color={totalEth > 0 ? "text-red-400 font-bold" : "text-slate-500"}
          />
          <Stat
            label="Vulnerable"
            value={String(vulnCount)}
            color={vulnCount > 0 ? "text-orange-400 font-bold" : "text-slate-500"}
          />

          {/* Live / scanning indicator */}
          <div className="flex items-center gap-1.5 text-xs">
            {scanning ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                <span className="text-cyan-400">Scanning...</span>
              </>
            ) : connected ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                <span className="text-green-500">Live</span>
                {ago !== null && <span className="text-slate-600 ml-1">{ago}s ago</span>}
              </>
            ) : (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                <span className="text-red-500">Disconnected</span>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className={`${color} text-sm leading-none`}>{value}</span>
      <span className="text-slate-600 text-[10px] uppercase tracking-wider">{label}</span>
    </div>
  )
}
