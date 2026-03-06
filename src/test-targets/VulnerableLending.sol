// SPDX-License-Identifier: MIT
pragma solidity ^0.8.23;

/// @title VulnerableLending
/// @notice Intentionally vulnerable contract for BattleChain testing.
/// @dev Contains one vulnerability:
///   1. Unprotected price oracle — setPrice() has no access control.
///      Attacker sets price to max uint, borrows everything with minimal collateral.
contract VulnerableLending {
    uint256 public price = 1e18; // price of collateral in USD (18 decimals)
    mapping(address => uint256) public collateral;
    mapping(address => uint256) public debt;

    event Deposited(address indexed user, uint256 amount);
    event Borrowed(address indexed user, uint256 amount);
    event PriceSet(uint256 newPrice);

    /// @notice VULN: Anyone can set the oracle price — no access control.
    /// Attacker sets price to type(uint256).max, deposits 1 wei of collateral,
    /// and borrows the entire pool balance.
    function setPrice(uint256 _price) public {
        // BUG: No `onlyOwner` or oracle validation
        require(_price > 0, "Zero price");
        price = _price;
        emit PriceSet(_price);
    }

    /// @notice Deposit ETH as collateral
    function deposit() public payable {
        collateral[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    /// @notice Borrow ETH against deposited collateral
    /// @param amount Amount in wei to borrow
    function borrow(uint256 amount) public {
        require(amount > 0, "Zero borrow");
        require(amount <= address(this).balance, "Insufficient liquidity");

        // Collateral value check — exploitable when price is manipulated
        uint256 collateralValue = (collateral[msg.sender] * price) / 1e18;
        require(collateralValue >= amount, "Undercollateralized");

        debt[msg.sender] += amount;
        payable(msg.sender).transfer(amount);
        emit Borrowed(msg.sender, amount);
    }

    receive() external payable {}
}
