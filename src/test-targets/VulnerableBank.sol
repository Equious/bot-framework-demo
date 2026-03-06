// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

/// @title VulnerableBank
/// @notice Intentionally vulnerable contract for BattleChain testing.
/// @dev Contains two classic vulnerabilities:
///   1. Unprotected withdraw — anyone can drain any user's balance (no auth check)
///   2. Reentrancy — withdrawMine() does external call before zeroing balance (CEI violation)
contract VulnerableBank {
    mapping(address => uint256) public balances;

    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);

    /// @notice Deposit ETH into the bank
    function deposit() public payable {
        balances[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    /// @notice VULN 1: Unprotected withdraw — no access control.
    /// Anyone can call this and drain any user's balance to themselves.
    function withdraw(address user) public {
        uint256 amount = balances[user];
        require(amount > 0, "Nothing to withdraw");
        balances[user] = 0;
        (bool ok,) = msg.sender.call{ value: amount }("");
        require(ok, "Transfer failed");
        emit Withdrawn(user, amount);
    }

    /// @notice VULN 2: Reentrancy — external call before state update (violates CEI).
    /// An attacker contract can re-enter this function on receive() to drain the bank.
    function withdrawMine() public {
        uint256 amount = balances[msg.sender];
        require(amount > 0, "Nothing to withdraw");
        // BUG: external call BEFORE zeroing balance
        (bool ok,) = msg.sender.call{ value: amount }("");
        require(ok, "Transfer failed");
        // State update comes AFTER the external call — classic reentrancy
        balances[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);
    }

    receive() external payable {}
}
