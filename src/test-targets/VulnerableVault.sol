// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

/// @title VulnerableVault
/// @notice Intentionally vulnerable contract for BattleChain testing.
/// @dev Contains two classic vulnerabilities:
///   1. Missing initializer guard — initialize() has no "only once" check, anyone can take ownership
///   2. tx.origin authentication — sweepFunds() uses tx.origin instead of msg.sender
contract VulnerableVault {
    address public owner;

    event OwnerSet(address indexed newOwner);
    event Swept(address indexed to, uint256 amount);

    /// @notice VULN 1: No initializer guard — can be called multiple times.
    /// Anyone can call initialize() and set themselves as owner.
    function initialize(address _owner) public {
        // BUG: No check like `require(owner == address(0), "Already initialized")`
        owner = _owner;
        emit OwnerSet(_owner);
    }

    /// @notice VULN 2: tx.origin authentication bypass.
    /// A malicious contract can call this on behalf of the real owner.
    /// If the owner is tricked into interacting with the attacker contract,
    /// tx.origin will be the owner while msg.sender is the attacker.
    function sweepFunds(address payable to) public {
        // BUG: should use `msg.sender == owner`, not `tx.origin`
        require(tx.origin == owner, "Not owner");
        uint256 balance = address(this).balance;
        require(balance > 0, "No funds");
        to.transfer(balance);
        emit Swept(to, balance);
    }

    receive() external payable {}
}
