#!/usr/bin/env bash
set -euo pipefail

# ===========================================
# Biz OS Installation Script
# ===========================================
# This script installs all dependencies and sets up the project.
# Run this once before using start-all.sh

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WEB_DIR="$ROOT_DIR/web"
MCP_DIR="$ROOT_DIR/mcp-servers/email-mcp"
INSTALLED_MARKER="$ROOT_DIR/.installed"

echo "============================================"
echo "  Biz OS Installer"
echo "============================================"
echo ""

# ---------------------------------------------
# Check Prerequisites
# ---------------------------------------------
echo "Checking prerequisites..."

MISSING_DEPS=()

# Node.js
if command -v node >/dev/null 2>&1; then
  NODE_VERSION=$(node -v)
  echo "✅ Node.js $NODE_VERSION"
else
  MISSING_DEPS+=("Node.js (https://nodejs.org)")
fi

# npm
if command -v npm >/dev/null 2>&1; then
  NPM_VERSION=$(npm -v)
  echo "✅ npm $NPM_VERSION"
else
  MISSING_DEPS+=("npm (comes with Node.js)")
fi

# Python
if command -v python3 >/dev/null 2>&1; then
  PYTHON_VERSION=$(python3 --version)
  echo "✅ $PYTHON_VERSION"
else
  MISSING_DEPS+=("Python 3.11+ (https://python.org)")
fi

# uv (Python package manager)
if command -v uv >/dev/null 2>&1; then
  UV_VERSION=$(uv --version)
  echo "✅ $UV_VERSION"
else
  MISSING_DEPS+=("uv (curl -LsSf https://astral.sh/uv/install.sh | sh)")
fi

# Docker
if command -v docker >/dev/null 2>&1; then
  if docker info >/dev/null 2>&1; then
    echo "✅ Docker (running)"
  else
    echo "⚠️  Docker installed but not running - start Docker Desktop"
  fi
else
  MISSING_DEPS+=("Docker Desktop (https://docker.com)")
fi

# Supabase CLI
if command -v supabase >/dev/null 2>&1; then
  SUPA_VERSION=$(supabase --version)
  echo "✅ Supabase CLI $SUPA_VERSION"
else
  MISSING_DEPS+=("Supabase CLI (brew install supabase/tap/supabase)")
fi

echo ""

# Exit if missing dependencies
if [ ${#MISSING_DEPS[@]} -gt 0 ]; then
  echo "❌ Missing dependencies:"
  for dep in "${MISSING_DEPS[@]}"; do
    echo "   - $dep"
  done
  echo ""
  echo "Please install the missing dependencies and run this script again."
  exit 1
fi

echo "All prerequisites satisfied!"
echo ""

# ---------------------------------------------
# Setup Environment Files
# ---------------------------------------------
echo "Setting up environment files..."

ENV_CREATED=false

# Web .env.local (from root .env.example)
if [[ ! -f "$WEB_DIR/.env.local" ]]; then
  if [[ -f "$ROOT_DIR/.env.example" ]]; then
    cp "$ROOT_DIR/.env.example" "$WEB_DIR/.env.local"
    echo "📄 Created web/.env.local"
    ENV_CREATED=true
  fi
else
  echo "📄 web/.env.local already exists (skipping)"
fi

# MCP Server .env.local
if [[ ! -f "$MCP_DIR/.env.local" ]]; then
  if [[ -f "$MCP_DIR/.env.example" ]]; then
    cp "$MCP_DIR/.env.example" "$MCP_DIR/.env.local"
    echo "📄 Created mcp-servers/email-mcp/.env.local"
    ENV_CREATED=true
  fi
else
  echo "📄 mcp-servers/email-mcp/.env.local already exists (skipping)"
fi

if [ "$ENV_CREATED" = true ]; then
  echo ""
  echo "⚠️  Environment files created! You need to configure them:"
  echo "   - web/.env.local"
  echo "   - mcp-servers/email-mcp/.env.local"
  echo ""
  echo "   Required credentials:"
  echo "   • Auth0 (domain, client ID, client secret)"
  echo "   • OpenAI API key"
  echo "   • Google OAuth (client ID, client secret)"
fi

echo ""

# ---------------------------------------------
# Install Web Dependencies
# ---------------------------------------------
echo "Installing web dependencies..."
cd "$WEB_DIR"
npm install
echo "✅ Web dependencies installed"
echo ""

# ---------------------------------------------
# Install MCP Server Dependencies
# ---------------------------------------------
echo "Installing MCP server dependencies..."
cd "$MCP_DIR"
uv sync
echo "✅ MCP server dependencies installed"
echo ""

# ---------------------------------------------
# Create Installed Marker
# ---------------------------------------------
echo "$(date)" > "$INSTALLED_MARKER"

# ---------------------------------------------
# Done!
# ---------------------------------------------
echo "============================================"
echo "  Installation Complete!"
echo "============================================"
echo ""
echo "Next steps:"
echo ""
echo "1. Configure your environment variables:"
echo "   - Edit: web/.env.local"
echo "   - Edit: mcp-servers/email-mcp/.env.local"
echo ""
echo "   Required variables:"
echo "   - AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET"
echo "   - AUTH0_SECRET (run: openssl rand -hex 32)"
echo "   - OPENAI_API_KEY"
echo ""
echo "2. Start the application:"
echo "   ./scripts/start-all.sh"
echo ""
echo "3. Open http://localhost:3000"
echo ""
