// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import { Script, console } from "forge-std/Script.sol";
import { VulnerableBank } from "src/test-targets/VulnerableBank.sol";
import { VulnerableVault } from "src/test-targets/VulnerableVault.sol";
import { VulnerableLending } from "src/test-targets/VulnerableLending.sol";

/// @title DeployAndRegister
/// @notice Deploys and funds three vulnerable test contracts via BattleChainDeployer.
///         Registration (agreement creation, requestUnderAttack, approveAttack) is handled
///         by bot/scripts/testnet-register.ts which awaits each transaction individually.
///
/// Usage:
///   forge script script/DeployAndRegister.s.sol \
///     --rpc-url https://testnet.battlechain.com:3051 \
///     --broadcast --private-key <key>
contract DeployAndRegister is Script {
    address constant BC_DEPLOYER = 0x8f57054CBa2021bEE15631067dd7B7E0B43F17Dc;

    uint256 constant FUND_AMOUNT = 0.005 ether;

    function run() external {
        vm.startBroadcast();
        address deployer = msg.sender;

        console.log("=== BattleChain Contract Deploy ===");
        console.log("Deployer:         ", deployer);
        console.log("Balance:          ", deployer.balance / 1e15, "mETH");

        bytes memory bankCode    = type(VulnerableBank).creationCode;
        bytes memory vaultCode   = type(VulnerableVault).creationCode;
        bytes memory lendingCode = type(VulnerableLending).creationCode;

        // Use a timestamp-based salt so each run deploys to fresh addresses
        bytes32 salt = keccak256(abi.encodePacked(block.timestamp, deployer));

        address bankAddr    = _deployVia2(BC_DEPLOYER, salt, bankCode);
        address vaultAddr   = _deployVia2(BC_DEPLOYER, keccak256(abi.encodePacked(salt, "vault")), vaultCode);
        address lendingAddr = _deployVia2(BC_DEPLOYER, keccak256(abi.encodePacked(salt, "lending")), lendingCode);

        payable(bankAddr).transfer(FUND_AMOUNT);
        payable(vaultAddr).transfer(FUND_AMOUNT);
        payable(lendingAddr).transfer(FUND_AMOUNT);

        // Output in parseable format for testnet-deploy.sh
        console.log("BANK_ADDR:        ", bankAddr);
        console.log("VAULT_ADDR:       ", vaultAddr);
        console.log("LENDING_ADDR:     ", lendingAddr);
        console.log("Funded each with 0.005 ETH");

        vm.stopBroadcast();
    }

    function _deployVia2(address deployer_, bytes32 salt, bytes memory initCode) internal returns (address newContract) {
        (bool success, bytes memory data) = deployer_.call(
            abi.encodeWithSignature("deployCreate2(bytes32,bytes)", salt, initCode)
        );
        require(success, "deployCreate2 failed");
        newContract = abi.decode(data, (address));
        require(newContract != address(0), "deployed to zero address");
    }
}
