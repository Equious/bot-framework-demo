#!/usr/bin/env tsx
/**
 * testnet-clear-stuck.ts
 *
 * Detects stuck transactions (pendingNonce > latestNonce) and clears them
 * by sending a 0-value self-transfer at each stuck nonce with 10x current gas price.
 *
 * Usage:
 *   npm run testnet:clear-stuck
 */

import { createPublicClient, createWalletClient, http, parseEther } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))

function loadEnv() {
  const envPath = join(__dirname, "../../../.env")
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([^#=\s][^=]*)=(.*)$/)
    if (m) process.env[m[1].trim()] ??= m[2].trim().replace(/^["']|["']$/g, "")
  }
}

loadEnv()

const RPC_URL = "https://testnet.battlechain.com:3051"

async function main() {
  const rawKey = process.env.PRIVATE_KEY ?? process.env.BOT_KEY
  if (!rawKey) { console.error("  ERROR: Set PRIVATE_KEY or BOT_KEY"); process.exit(1) }

  const key     = (rawKey.startsWith("0x") ? rawKey : `0x${rawKey}`) as `0x${string}`
  const account = privateKeyToAccount(key)
  const chainId = await createPublicClient({ transport: http(RPC_URL) }).getChainId()
  const chain   = {
    id: chainId, name: "BattleChain Testnet",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [RPC_URL] } },
  }

  const pub    = createPublicClient({ chain, transport: http(RPC_URL) })
  const wallet = createWalletClient({ account, chain, transport: http(RPC_URL) })

  console.log(`\n  Clear Stuck Transactions`)
  console.log(`  Wallet: ${account.address}\n`)

  const [latestNonce, pendingNonce, gasPrice] = await Promise.all([
    pub.getTransactionCount({ address: account.address, blockTag: "latest" }),
    pub.getTransactionCount({ address: account.address, blockTag: "pending" }),
    pub.getGasPrice(),
  ])

  console.log(`  Latest nonce:  ${latestNonce}`)
  console.log(`  Pending nonce: ${pendingNonce}`)

  if (pendingNonce <= latestNonce) {
    console.log(`\n  No stuck transactions. Nothing to clear.\n`)
    return
  }

  const stuckCount = pendingNonce - latestNonce
  console.log(`  Stuck txs:     ${stuckCount} (nonces ${latestNonce}–${pendingNonce - 1})`)

  // Use 10x current gas price to reliably replace whatever is stuck
  const replacementGasPrice = gasPrice * 10n
  console.log(`  Replacement gas price: ${replacementGasPrice} wei (10x current)\n`)

  for (let nonce = latestNonce; nonce < pendingNonce; nonce++) {
    console.log(`  Clearing nonce ${nonce}...`)
    try {
      const hash = await wallet.sendTransaction({
        to: account.address,  // self-transfer
        value: 0n,
        nonce,
        gasPrice: replacementGasPrice,
        gas: 21000n,
      })
      console.log(`  TX: ${hash}`)
      const receipt = await pub.waitForTransactionReceipt({ hash, timeout: 60_000 })
      console.log(`  Confirmed in block ${receipt.blockNumber} ✓\n`)
    } catch (e) {
      console.error(`  Failed for nonce ${nonce}: ${e instanceof Error ? e.message : String(e)}\n`)
    }
  }

  const finalNonce = await pub.getTransactionCount({ address: account.address, blockTag: "pending" })
  console.log(`  Done. Pending nonce is now ${finalNonce}.\n`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
