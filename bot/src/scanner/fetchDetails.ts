import type { PublicClient } from "viem"
import { agreementAbi } from "../abis/agreement.js"
import { attackRegistryAbi } from "../abis/attackRegistry.js"
import { config } from "../config.js"
import type { BountyTerms, ContractInfo, ScanResult } from "../detectors/types.js"
import { STATE_LABELS } from "../detectors/types.js"
import { detectors, resolveContractFunctions } from "../detectors/index.js"

/**
 * Fetch full details for a single agreement address and run detectors on each contract.
 */
export async function fetchAgreementDetails(
  client: PublicClient,
  agreementAddress: `0x${string}`,
): Promise<ScanResult> {
  // Fetch state, protocol name, bounty terms, scope addresses, commitment window in parallel
  const [state, protocolName, bountyTerms, scopeAddresses, cantChangeUntil] = await Promise.all([
    client
      .readContract({
        address: config.contracts.attackRegistry,
        abi: attackRegistryAbi,
        functionName: "getAgreementState",
        args: [agreementAddress],
      })
      .catch(() => 0 as number),
    client
      .readContract({
        address: agreementAddress,
        abi: agreementAbi,
        functionName: "getProtocolName",
      })
      .catch(() => "Unknown Protocol"),
    client
      .readContract({
        address: agreementAddress,
        abi: agreementAbi,
        functionName: "getBountyTerms",
      })
      .catch(
        () =>
          ({
            bountyPercentage: 0n,
            bountyCapUsd: 0n,
            retainable: false,
            identity: 0,
            diligenceRequirements: "",
            aggregateBountyCapUsd: 0n,
          }) satisfies BountyTerms,
      ),
    client
      .readContract({
        address: agreementAddress,
        abi: agreementAbi,
        functionName: "getBattleChainScopeAddresses",
      })
      .catch(() => [] as `0x${string}`[]),
    client
      .readContract({
        address: agreementAddress,
        abi: agreementAbi,
        functionName: "getCantChangeUntil",
      })
      .catch(() => 0n),
  ])

  // For each contract in scope, run detectors
  const contractInfos: ContractInfo[] = await Promise.all(
    (scopeAddresses as `0x${string}`[]).map(async (addr) => {
      const [ethBalance, { functions, bytecodeSize }] = await Promise.all([
        client.getBalance({ address: addr }).catch(() => 0n),
        resolveContractFunctions(client, addr),
      ])

      // Run all detectors in parallel
      const detectionResults = await Promise.all(
        detectors.map((d) => d.detect(client, addr, functions, config.botAddress).catch(() => ({
          vulnerable: false,
          confidence: "low" as const,
          description: `Detector ${d.name} failed`,
          matchedFunctions: [],
        }))),
      )

      return {
        address: addr,
        ethBalance,
        bytecodeSize,
        functions,
        detections: detectionResults,
      } satisfies ContractInfo
    }),
  )

  const totalEthBalance = contractInfos.reduce((sum, c) => sum + c.ethBalance, 0n)

  return {
    agreementAddress,
    protocolName: protocolName as string,
    state: Number(state),
    stateLabel: STATE_LABELS[Number(state)] ?? "UNKNOWN",
    contracts: contractInfos,
    bountyTerms: bountyTerms as BountyTerms,
    cantChangeUntil: cantChangeUntil as bigint,
    totalEthBalance,
    scannedAt: Date.now(),
  }
}
