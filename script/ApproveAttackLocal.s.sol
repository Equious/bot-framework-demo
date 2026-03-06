// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import { Script, console } from "forge-std/Script.sol";
import { IAttackRegistry } from "battlechain/interface/IAttackRegistry.sol";

/// @title ApproveAttackLocal
/// @notice Impersonates the DAO registry moderator to approve attack mode on Anvil fork.
///         DO NOT USE ON MAINNET OR REAL TESTNET — this script uses vm.prank which is
///         only available in test/simulation mode.
///
/// Prerequisites:
///   1. Start an Anvil fork: `anvil --fork-url https://testnet.battlechain.com:3051`
///   2. Run DeployAndRegister.s.sol against localhost: `forge script script/DeployAndRegister.s.sol --rpc-url http://localhost:8545 --broadcast --unlocked --sender <addr>`
///   3. Run this script: `forge script script/ApproveAttackLocal.s.sol --rpc-url http://localhost:8545 --broadcast --unlocked --sender <any-addr>`
///
/// The agreement address to approve is read from the AGREEMENT_ADDRESS env var:
///   `AGREEMENT_ADDRESS=0x... forge script script/ApproveAttackLocal.s.sol ...`
contract ApproveAttackLocal is Script {
    address constant ATTACK_REGISTRY = 0x9E62988ccA776ff6613Fa68D34c9AB5431Ce57e1;

    function run() external {
        // Read the agreement address from env (set by DeployAndRegister output)
        address agreementAddress = vm.envAddress("AGREEMENT_ADDRESS");
        require(agreementAddress != address(0), "Set AGREEMENT_ADDRESS env var");

        IAttackRegistry registry = IAttackRegistry(ATTACK_REGISTRY);

        // Get the current registry moderator (DAO multisig on testnet)
        address moderator = registry.getRegistryModerator();
        console.log("Registry moderator (DAO): ", moderator);
        console.log("Agreement to approve:     ", agreementAddress);

        // Check current state
        IAttackRegistry.ContractState state = registry.getAgreementState(agreementAddress);
        console.log("Current state:             ", uint8(state));
        require(
            state == IAttackRegistry.ContractState.ATTACK_REQUESTED,
            "Agreement must be in ATTACK_REQUESTED state"
        );

        // On Anvil fork: impersonate the DAO moderator and approve
        vm.startBroadcast();

        // Use prank to impersonate (works with --unlocked flag on Anvil)
        vm.stopBroadcast();

        // Impersonate moderator — on Anvil this works because we can unlock any account
        vm.startPrank(moderator);
        registry.approveAttack(agreementAddress);
        vm.stopPrank();

        // Verify state transition
        IAttackRegistry.ContractState newState = registry.getAgreementState(agreementAddress);
        require(
            newState == IAttackRegistry.ContractState.UNDER_ATTACK,
            "State transition failed"
        );

        console.log("SUCCESS: Agreement is now UNDER_ATTACK");
        console.log("New state:", uint8(newState));
        console.log("");
        console.log("Run the scanner to see results:");
        console.log("  cd bot && npm run scan");
    }
}
