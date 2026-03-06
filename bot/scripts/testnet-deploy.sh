#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ROOT_DIR="$(cd "$BOT_DIR/../.." && pwd)"
FRAMEWORK_DIR="$(cd "$BOT_DIR/.." && pwd)"

RPC_URL="${RPC_URL:-https://testnet.battlechain.com:3051}"

if [[ -f "$ROOT_DIR/.env" ]]; then
  set -a; source "$ROOT_DIR/.env"; set +a
fi

PRIVATE_KEY="${PRIVATE_KEY:-${BOT_KEY:-}}"
PRIVATE_KEY="${PRIVATE_KEY//\"/}"
PRIVATE_KEY="${PRIVATE_KEY//\'/}"
[[ "$PRIVATE_KEY" != 0x* ]] && PRIVATE_KEY="0x${PRIVATE_KEY}"

if [[ -z "$PRIVATE_KEY" || "$PRIVATE_KEY" == "0x" ]]; then
  echo "  ERROR: Set PRIVATE_KEY or BOT_KEY in bc-hackathon/.env"
  exit 1
fi

echo ""
echo "  BattleChain — Deploy Contracts"
echo "  RPC:  $RPC_URL"
echo "  Key:  ${PRIVATE_KEY:0:6}...${PRIVATE_KEY: -4}"
echo ""

cd "$FRAMEWORK_DIR"

GAS_PRICE=$(cast gas-price --rpc-url "$RPC_URL" 2>/dev/null || echo "500000000")
GAS_PRICE=$((GAS_PRICE * 2))
echo "  Gas price: ${GAS_PRICE} wei"

timeout 90 forge script script/DeployAndRegister.s.sol \
  --rpc-url "$RPC_URL" \
  --private-key "$PRIVATE_KEY" \
  --broadcast \
  --gas-price "$GAS_PRICE" \
  --gas-limit 15000000 \
  --skip-simulation \
  2>&1 | tee /tmp/testnet-deploy-output.txt || true

# Extract contract addresses
BANK_ADDR=$(grep -oP 'BANK_ADDR:\s+\K0x[0-9a-fA-F]{40}' /tmp/testnet-deploy-output.txt | head -1)
VAULT_ADDR=$(grep -oP 'VAULT_ADDR:\s+\K0x[0-9a-fA-F]{40}' /tmp/testnet-deploy-output.txt | head -1)
LENDING_ADDR=$(grep -oP 'LENDING_ADDR:\s+\K0x[0-9a-fA-F]{40}' /tmp/testnet-deploy-output.txt | head -1)

if [[ -z "$BANK_ADDR" || -z "$VAULT_ADDR" || -z "$LENDING_ADDR" ]]; then
  echo ""
  echo "  ERROR: Could not extract contract addresses from forge output."
  echo "  Check /tmp/testnet-deploy-output.txt for details."
  exit 1
fi

echo ""
echo "  Bank:    $BANK_ADDR"
echo "  Vault:   $VAULT_ADDR"
echo "  Lending: $LENDING_ADDR"

# Save for testnet-register.ts
echo "$BANK_ADDR" >  "$SCRIPT_DIR/.contract-addresses"
echo "$VAULT_ADDR"    >> "$SCRIPT_DIR/.contract-addresses"
echo "$LENDING_ADDR"  >> "$SCRIPT_DIR/.contract-addresses"
echo "  Saved to bot/scripts/.contract-addresses"

echo ""
echo "  Next: npm run testnet:register"
echo ""
