#!/usr/bin/env bash
set -euo pipefail

# ===========================================
# Biz OS Start Script
# ===========================================
# Starts all services: Supabase, MCP Server, Web App
# Will auto-run install.sh if not already installed

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SCRIPTS_DIR="$ROOT_DIR/scripts"
SUPABASE_SCRIPT="$SCRIPTS_DIR/supabase-start.sh"
WEB_DIR="$ROOT_DIR/web"
MCP_DIR="$ROOT_DIR/mcp-servers/email-mcp"
INSTALLED_MARKER="$ROOT_DIR/.installed"

echo "============================================"
echo "  Biz OS"
echo "============================================"
echo ""

# ---------------------------------------------
# Check if installation has been run
# ---------------------------------------------
if [[ ! -f "$INSTALLED_MARKER" ]]; then
  echo "⚠️  First time setup detected!"
  echo ""
  echo "Running installation script..."
  echo ""
  bash "$SCRIPTS_DIR/install.sh"

  # Check if install succeeded
  if [[ ! -f "$INSTALLED_MARKER" ]]; then
    echo "❌ Installation failed. Please fix the issues and try again."
    exit 1
  fi
  echo ""
fi

# ---------------------------------------------
# Verify environment files exist
# ---------------------------------------------
if [[ ! -f "$WEB_DIR/.env.local" ]]; then
  echo "❌ Missing web/.env.local"
  echo "   Run: cp .env.example web/.env.local"
  echo "   Then fill in your credentials."
  exit 1
fi

# ---------------------------------------------
# Check required CLI tools
# ---------------------------------------------
if [[ ! -f "$SUPABASE_SCRIPT" ]]; then
  echo "❌ Supabase start script not found: $SUPABASE_SCRIPT"
  exit 1
fi

if ! command -v supabase >/dev/null 2>&1; then
  echo "❌ Supabase CLI not found. Install it:"
  echo "   brew install supabase/tap/supabase"
  exit 1
fi

if ! command -v uv >/dev/null 2>&1; then
  echo "❌ uv not found. Install it:"
  echo "   curl -LsSf https://astral.sh/uv/install.sh | sh"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "❌ npm not found. Install Node.js first."
  exit 1
fi

# ---------------------------------------------
# Check if Docker is running (needed for Supabase)
# ---------------------------------------------
if ! docker info >/dev/null 2>&1; then
  echo "❌ Docker is not running. Please start Docker Desktop."
  exit 1
fi

# ---------------------------------------------
# Start Services
# ---------------------------------------------
echo "Starting services..."
echo ""

echo "▶ Starting Supabase..."
bash "$SUPABASE_SCRIPT"

echo "▶ Starting Email MCP server (port 8001)..."
(cd "$MCP_DIR" && uv run python server.py) &
MCP_PID=$!

# Give MCP server a moment to start
sleep 2

echo "▶ Starting Web app (port 3000)..."
(cd "$WEB_DIR" && npm run dev) &
WEB_PID=$!

echo ""
echo "============================================"
echo "  All services started!"
echo "============================================"
echo ""
echo "  Web App:    http://localhost:3000"
echo "  MCP Server: http://localhost:8001"
echo "  Supabase:   http://localhost:54323 (Studio)"
echo ""
echo "  Press Ctrl+C to stop all services"
echo ""

# ---------------------------------------------
# Cleanup on exit
# ---------------------------------------------
cleanup() {
  echo ""
  echo "Stopping services..."
  kill "$MCP_PID" "$WEB_PID" 2>/dev/null || true
  echo "Services stopped."
}

trap cleanup INT TERM

wait "$MCP_PID" "$WEB_PID"
