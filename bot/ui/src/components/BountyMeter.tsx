interface Props {
  percentage: number
  retainable: boolean
}

export function BountyMeter({ percentage, retainable }: Props) {
  const color =
    percentage >= 70
      ? "bg-green-500"
      : percentage >= 40
        ? "bg-yellow-500"
        : "bg-slate-600"

  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full ${color} rounded-full transition-all`}
          style={{ width: `${Math.min(percentage, 100)}%` }}
        />
      </div>
      <span className="text-xs text-slate-300 tabular-nums">{percentage}%</span>
      {retainable && (
        <span className="text-[10px] text-green-400 font-medium">KEEP</span>
      )}
    </div>
  )
}
