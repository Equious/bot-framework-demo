#!/usr/bin/env tsx
/**
 * testnet-register.ts
 *
 * Reads deployed contract addresses from bot/scripts/.contract-addresses,
 * then performs each registration step with awaited receipts:
 *   1. AgreementFactory.create()
 *   2. Agreement.extendCommitmentWindow()
 *   3. AttackRegistry.authorizeAgreementOwner() x3
 *   4. AttackRegistry.requestUnderAttack()
 *   5. MockRegistryModerator.approveAttack()
 *
 * Usage:
 *   npm run testnet:register
 */

import { createPublicClient, createWalletClient, http, parseAbi, keccak256, encodePacked } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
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

const RPC_URL           = "https://testnet.battlechain.com:3051"
const ATTACK_REGISTRY   = "0x9E62988ccA776ff6613Fa68D34c9AB5431Ce57e1" as const
const AGREEMENT_FACTORY = "0x0EbBEeB3aBeF51801a53Fdd1fb263Ac0f2E3Ed36" as const
const MOCK_MODERATOR    = "0x6C2DFbdF0714FC8CE065039911758b2821818745" as const
const CAIP2_CHAIN_ID    = "eip155:627"
const COMMITMENT_DAYS   = 8n

const FACTORY_ABI = parseAbi([
  "function create((string protocolName, (string name, string contact)[] contactDetails, (string assetRecoveryAddress, (string accountAddress, uint8 childContractScope)[] accounts, string caip2ChainId)[] chains, (uint256 bountyPercentage, uint256 bountyCapUsd, bool retainable, uint8 identity, string diligenceRequirements, uint256 aggregateBountyCapUsd) bountyTerms, string agreementURI) details, address agreementOwner, bytes32 salt) external returns (address)",
])
const AGREEMENT_ABI = parseAbi([
  "function extendCommitmentWindow(uint256 newCantChangeUntil) external",
])
const REGISTRY_ABI = parseAbi([
  "function authorizeAgreementOwner(address contractAddress, address agreementOwner) external",
  "function requestUnderAttack(address agreementAddress) external",
])
const MODERATOR_ABI = parseAbi([
  "function approveAttack(address agreementAddress) external",
])

async function main() {
  // ─── Load contract addresses ───────────────────────────────────────────────
  const addrFile = join(__dirname, ".contract-addresses")
  if (!existsSync(addrFile)) {
    console.error("  ERROR: .contract-addresses not found. Run 'npm run testnet:deploy' first.")
    process.exit(1)
  }

  const lines = readFileSync(addrFile, "utf8").trim().split("\n").map((l) => l.trim() as `0x${string}`)
  const [bankAddr, vaultAddr, lendingAddr] = lines
  if (!bankAddr || !vaultAddr || !lendingAddr) {
    console.error("  ERROR: .contract-addresses is incomplete.")
    process.exit(1)
  }

  // ─── Setup ─────────────────────────────────────────────────────────────────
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

  console.log(`\n  BattleChain — Register + Activate`)
  console.log(`  Caller:  ${account.address}`)
  console.log(`  Bank:    ${bankAddr}`)
  console.log(`  Vault:   ${vaultAddr}`)
  console.log(`  Lending: ${lendingAddr}\n`)

  async function send(label: string, hash: `0x${string}`) {
    console.log(`  [${label}] tx: ${hash}`)
    // Retry receipt polling — node returns 502 intermittently even after tx is included
    let receipt = null
    let attempts = 0
    const deadline = Date.now() + 180_000
    while (!receipt && Date.now() < deadline) {
      try {
        receipt = await pub.getTransactionReceipt({ hash })
      } catch (e) {
        attempts++
        const msg = e instanceof Error ? e.message.split("\n")[0] : String(e)
        console.log(`  [${label}] poll attempt ${attempts} failed: ${msg} — retrying in 3s`)
        await new Promise((r) => setTimeout(r, 3000))
      }
      if (!receipt) await new Promise((r) => setTimeout(r, 3000))
    }
    if (!receipt) throw new Error(`${label} receipt not found after 3 min`)
    if (receipt.status === "reverted") throw new Error(`${label} reverted`)
    console.log(`  [${label}] confirmed ✓ (block ${receipt.blockNumber})`)
  }

  // ─── 1. Create agreement (simulate first to get return address) ────────────
  console.log("  Step 1: Creating agreement...")
  const salt = keccak256(encodePacked(["string", "uint256"], ["battlechain-test-targets", BigInt(Date.now())]))

  const agreementDetails = {
    protocolName: "BattleChain Test Targets",
    contactDetails: [{ name: "BattleChain Bot", contact: "bot@battlechain.test" }],
    chains: [{
      assetRecoveryAddress: account.address.toLowerCase(),
      accounts: [
        { accountAddress: bankAddr.toLowerCase(),    childContractScope: 0 },
        { accountAddress: vaultAddr.toLowerCase(),   childContractScope: 0 },
        { accountAddress: lendingAddr.toLowerCase(), childContractScope: 0 },
      ],
      caip2ChainId: CAIP2_CHAIN_ID,
    }],
    bountyTerms: {
      bountyPercentage: 50n, bountyCapUsd: 10_000n,
      retainable: true, identity: 0,
      diligenceRequirements: "", aggregateBountyCapUsd: 0n,
    },
    agreementURI: "ipfs://battlechain-test-targets",
  } as const

  const { result: agreement, request: createRequest } = await pub.simulateContract({
    address: AGREEMENT_FACTORY,
    abi: FACTORY_ABI,
    functionName: "create",
    args: [agreementDetails, account.address, salt],
    account,
  })

  console.log(`  Agreement will be at: ${agreement}`)
  await send("create", await wallet.writeContract(createRequest))

  // ─── 2. Extend commitment window ──────────────────────────────────────────
  console.log("\n  Step 2: Setting commitment window...")
  const latestBlock = await pub.getBlock()
  const windowEnd = latestBlock.timestamp + COMMITMENT_DAYS * 86400n

  await send("extendCommitmentWindow", await wallet.writeContract({
    address: agreement,
    abi: AGREEMENT_ABI,
    functionName: "extendCommitmentWindow",
    args: [windowEnd],
  }))

  // ─── 3. Authorize agreement owner ─────────────────────────────────────────
  console.log("\n  Step 3: Authorizing agreement owner...")
  for (const [label, addr] of [["bank", bankAddr], ["vault", vaultAddr], ["lending", lendingAddr]] as const) {
    await send(`authorize(${label})`, await wallet.writeContract({
      address: ATTACK_REGISTRY,
      abi: REGISTRY_ABI,
      functionName: "authorizeAgreementOwner",
      args: [addr, account.address],
    }))
  }

  // ─── 4. Request under attack ───────────────────────────────────────────────
  console.log("\n  Step 4: Requesting UNDER_ATTACK...")
  await send("requestUnderAttack", await wallet.writeContract({
    address: ATTACK_REGISTRY,
    abi: REGISTRY_ABI,
    functionName: "requestUnderAttack",
    args: [agreement],
  }))

  // ─── 5. Approve ───────────────────────────────────────────────────────────
  console.log("\n  Step 5: Approving via MockRegistryModerator...")
  await send("approveAttack", await wallet.writeContract({
    address: MOCK_MODERATOR,
    abi: MODERATOR_ABI,
    functionName: "approveAttack",
    args: [agreement],
  }))

  // ─── Done ──────────────────────────────────────────────────────────────────
  writeFileSync(join(__dirname, ".agreement-address"), agreement)
  console.log(`\n  Agreement: ${agreement}`)
  console.log(`  Saved to bot/scripts/.agreement-address`)
  console.log(`\n  Done! Agreement is now UNDER_ATTACK. Scanner will update shortly.\n`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
