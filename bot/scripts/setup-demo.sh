#!/usr/bin/env bash
set -euo pipefail

# ─── BattleChain Demo Setup ────────────────────────────────────────────────────
# Deploys vulnerable test contracts to a running Anvil fork, then dumps the
# Anvil state so the demo can be replayed with `npm run demo:start`.
#
# Prerequisites:
#   1. Anvil is running:  anvil --fork-url https://testnet.battlechain.com:3051 --dump-state ../anvil-state.json
#   2. You are in the bot/ directory: cd battlechain-bot-framework/bot
#   3. .env exists at bc-hackathon/.env with BOT_ADDRESS and BOT_KEY

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ROOT_DIR="$(cd "$BOT_DIR/.." && pwd)"

RPC_URL="${RPC_URL:-http://localhost:8545}"

# Anvil account #0 — always funded with 10000 ETH, no setup required
ANVIL_KEY="0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"
ANVIL_ADDR="0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"

echo ""
echo "  ⚔  BattleChain Demo Setup"
echo "  RPC:      $RPC_URL"
echo "  Deployer: $ANVIL_ADDR (Anvil account #0)"
echo ""

# ─── Check Anvil is running ────────────────────────────────────────────────────
if ! cast block-number --rpc-url "$RPC_URL" &>/dev/null; then
  echo "ERROR: Anvil not running at $RPC_URL"
  echo ""
  echo "Start it first:"
  echo "  anvil --fork-url https://testnet.battlechain.com:3051 --dump-state ../anvil-state.json"
  exit 1
fi

echo "Anvil is up. Block: $(cast block-number --rpc-url "$RPC_URL")"

# ─── Deploy vulnerable contracts + create agreement ───────────────────────────
echo ""
echo "Deploying vulnerable contracts..."
cd "$ROOT_DIR"

PRIVATE_KEY="$ANVIL_KEY" forge script script/DeployAndRegister.s.sol \
  --rpc-url "$RPC_URL" \
  --broadcast \
  --legacy \
  2>&1 | tee /tmp/deploy-output.txt

# Extract agreement address from output
AGREEMENT_ADDRESS=$(grep -oP 'Agreement:\s+\K0x[0-9a-fA-F]{40}' /tmp/deploy-output.txt | head -1)

if [[ -z "$AGREEMENT_ADDRESS" ]]; then
  echo "WARNING: Could not extract agreement address from output"
else
  echo ""
  echo "Agreement: $AGREEMENT_ADDRESS"
  # Save for activate script
  echo "$AGREEMENT_ADDRESS" > "$BOT_DIR/scripts/.agreement-address"
fi

echo ""
echo "  ✓ Contracts deployed and registered (state: ATTACK_REQUESTED)"
echo ""
echo "Next steps:"
echo "  1. Stop Anvil (Ctrl+C) — state will auto-save to anvil-state.json"
echo "  2. Restart for demo:   npm run demo:start"
echo "  3. Start bot:          npm run serve"
echo "  4. Activate attack:    npm run demo:activate"
echo ""
