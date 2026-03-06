import type { PublicClient } from "viem"

export interface ResolvedFunction {
  selector: string    // e.g. "0x12345678"
  signature: string | null  // e.g. "withdraw(address)" or null if unresolved
}

export interface DetectionResult {
  vulnerable: boolean
  confidence: "high" | "medium" | "low"
  description: string
  matchedFunctions: string[]
  suggestedAttack?: string
}

export interface IDetector {
  name: string
  detect(
    client: PublicClient,
    contractAddress: `0x${string}`,
    functions: ResolvedFunction[],
    botAddress: `0x${string}`,
  ): Promise<DetectionResult>
}

export const EMPTY_DETECTION: DetectionResult = {
  vulnerable: false,
  confidence: "low",
  description: "No vulnerability detected",
  matchedFunctions: [],
}

// Contract states from AttackRegistry
export enum ContractState {
  NOT_DEPLOYED = 0,
  NEW_DEPLOYMENT = 1,
  ATTACK_REQUESTED = 2,
  UNDER_ATTACK = 3,
  PROMOTION_REQUESTED = 4,
  PRODUCTION = 5,
  CORRUPTED = 6,
}

export const STATE_LABELS: Record<number, string> = {
  0: "NOT_DEPLOYED",
  1: "NEW_DEPLOYMENT",
  2: "ATTACK_REQUESTED",
  3: "UNDER_ATTACK",
  4: "PROMOTION_REQUESTED",
  5: "PRODUCTION",
  6: "CORRUPTED",
}

export const IDENTITY_LABELS: Record<number, string> = {
  0: "Anonymous",
  1: "Pseudonymous",
  2: "Named",
}

export interface BountyTerms {
  bountyPercentage: bigint
  bountyCapUsd: bigint
  retainable: boolean
  identity: number
  diligenceRequirements: string
  aggregateBountyCapUsd: bigint
}

export interface ContractInfo {
  address: `0x${string}`
  ethBalance: bigint
  bytecodeSize: number
  functions: ResolvedFunction[]
  detections: DetectionResult[]
}

export interface ScanResult {
  agreementAddress: `0x${string}`
  protocolName: string
  state: number
  stateLabel: string
  contracts: ContractInfo[]
  bountyTerms: BountyTerms
  cantChangeUntil: bigint
  totalEthBalance: bigint
  scannedAt: number
}
