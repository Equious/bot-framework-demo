import type { DetectionResult } from "../App"

interface Props {
  detections: DetectionResult[]
}

const CONFIDENCE_STYLES = {
  high: "bg-red-900/60 border-red-700 text-red-300",
  medium: "bg-yellow-900/60 border-yellow-700 text-yellow-300",
  low: "bg-slate-800 border-slate-700 text-slate-400",
}

export function VulnBadges({ detections }: Props) {
  const vulns = detections.filter((d) => d.vulnerable)
  if (vulns.length === 0) {
    return <span className="text-slate-600 text-xs">—</span>
  }

  return (
    <div className="flex flex-wrap gap-1">
      {vulns.map((d, i) => (
        <span
          key={i}
          className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-mono ${CONFIDENCE_STYLES[d.confidence]}`}
          title={d.description}
        >
          {d.confidence === "high" ? "⚠ " : d.confidence === "medium" ? "△ " : ""}
          {d.matchedFunctions[0]?.split("(")[0] ?? d.description.slice(0, 15)}
        </span>
      ))}
    </div>
  )
}
