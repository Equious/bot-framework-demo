import { Hono } from "hono"
import { cors } from "hono/cors"
import { stream } from "hono/streaming"
import { client } from "../client.js"
import { findAttackableTargets } from "../scanner/findTargets.js"
import { fetchAgreementDetails } from "../scanner/fetchDetails.js"
import { runScan } from "../scanner/runScan.js"
import type { ScanResult } from "../detectors/types.js"
import { config } from "../config.js"

export const app = new Hono()

app.use("*", cors())

// BigInt → string so JSON.stringify doesn't throw
function serialize(data: unknown): string {
  return JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v))
}

// ─── Shared scan state ────────────────────────────────────────────────────────
let cachedResults: ScanResult[] = []
let lastScanTime = 0
let scanInProgress = false

// ─── SSE subscriber set ───────────────────────────────────────────────────────
// Each entry is a function that writes a data line to an open SSE connection.
const subscribers = new Set<(data: string) => void>()

function pushToSubscribers(results: ScanResult[], scannedAt: number) {
  if (subscribers.size === 0) return
  const payload = serialize({ results, scannedAt })
  for (const send of subscribers) {
    try {
      send(payload)
    } catch {
      // subscriber may have disconnected — will be cleaned up on stream close
    }
  }
}

async function doScan(force = false): Promise<ScanResult[]> {
  const now = Date.now()
  if (!force && now - lastScanTime < config.scanIntervalMs && cachedResults.length > 0) {
    return cachedResults
  }
  if (scanInProgress) return cachedResults
  scanInProgress = true
  try {
    cachedResults = await runScan(client)
    lastScanTime = Date.now()
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error(`[scan] RPC error, using cached results: ${msg.slice(0, 120)}`)
  } finally {
    scanInProgress = false
  }
  return cachedResults
}

// ─── Event-driven refresh ─────────────────────────────────────────────────────
// Called by the watcher (server.ts) when an AgreementStateChanged fires.
export async function onStateChange(agreementAddress: `0x${string}`, newState: number) {
  const isAttackable = (config.attackableStates as readonly number[]).includes(newState)
  const wasAttackable = cachedResults.some((r) => r.agreementAddress.toLowerCase() === agreementAddress.toLowerCase())

  if (isAttackable || wasAttackable) {
    // Force a fresh scan and push to all SSE clients
    try {
      const results = await doScan(true)
      pushToSubscribers(results, lastScanTime)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`[onStateChange] scan error: ${msg.slice(0, 120)}`)
    }
  }
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// GET /api/targets — list of agreement addresses currently in scope
app.get("/api/targets", async (c) => {
  const targets = await findAttackableTargets(client)
  return c.json({ targets, count: targets.length })
})

// GET /api/scan — full scan results (cached, refreshes after scanIntervalMs)
app.get("/api/scan", async (c) => {
  const results = await doScan()
  return c.text(serialize({ results, scannedAt: lastScanTime }), 200, {
    "Content-Type": "application/json",
  })
})

// GET /api/scan/stream — SSE stream
// Sends current results immediately on connect, then pushes on every state change or periodic refresh.
app.get("/api/scan/stream", (c) => {
  c.header("Content-Type", "text/event-stream")
  c.header("Cache-Control", "no-cache")
  c.header("Connection", "keep-alive")
  c.header("X-Accel-Buffering", "no") // disable nginx buffering if behind proxy

  return stream(c, async (s) => {
    let closed = false
    c.req.raw.signal.addEventListener("abort", () => { closed = true })

    const send = (data: string) => {
      if (!closed) {
        s.write(`data: ${data}\n\n`).catch(() => { closed = true })
      }
    }

    // Register subscriber
    subscribers.add(send)

    // Send current results immediately
    const results = await doScan()
    send(serialize({ results, scannedAt: lastScanTime }))

    // Periodic heartbeat + re-scan (fallback if event watcher misses something)
    const interval = setInterval(async () => {
      if (closed) return
      const fresh = await doScan()
      send(serialize({ results: fresh, scannedAt: lastScanTime }))
    }, config.scanIntervalMs)

    // Wait until client disconnects
    await new Promise<void>((resolve) => {
      c.req.raw.signal.addEventListener("abort", () => resolve())
    })

    clearInterval(interval)
    subscribers.delete(send)
  })
})

// GET /api/agreement/:address — details for a single agreement
app.get("/api/agreement/:address", async (c) => {
  const address = c.req.param("address") as `0x${string}`
  const result = await fetchAgreementDetails(client, address)
  return c.text(serialize(result), 200, { "Content-Type": "application/json" })
})
