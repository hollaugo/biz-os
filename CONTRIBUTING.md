# Contributing to Biz OS

Thank you for your interest in contributing to Biz OS! This document provides guidelines for contributing to the project.

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/YOUR_USERNAME/biz-os.git`
3. Create a branch: `git checkout -b feature/your-feature`
4. Make your changes
5. Test your changes
6. Submit a pull request

## Development Setup

```bash
# Install dependencies
./scripts/install.sh

# Configure environment
cp .env.example web/.env.local
cp mcp-servers/email-mcp/.env.example mcp-servers/email-mcp/.env.local

# Start development
./scripts/start-all.sh
```

## Project Structure

- `web/` - Next.js 15 application
- `mcp-servers/email-mcp/` - FastMCP Gmail server (Python)
- `supabase/` - Database migrations and config
- `scripts/` - Setup and startup scripts

## Code Style

### TypeScript/JavaScript (web/)
- Use TypeScript for all new code
- Follow existing patterns in the codebase
- Run `npm run lint` before committing

### Python (mcp-servers/)
- Use type hints
- Follow PEP 8 conventions
- Use `uv` for dependency management

## Pull Request Process

1. Update documentation if needed
2. Test your changes locally
3. Ensure linting passes
4. Write a clear PR description explaining:
   - What changes you made
   - Why you made them
   - How to test them

## Types of Contributions

### Bug Fixes
- Open an issue first to discuss
- Reference the issue in your PR

### New Features
- Discuss in an issue before implementing
- Consider backwards compatibility

### Documentation
- Always welcome!
- Keep examples up to date

### New Agents
- Follow the pattern in `web/src/lib/agents/`
- Include both ambient and conversational modes if applicable
- Document the agent's capabilities

## Questions?

Open an issue or start a discussion. We're happy to help!
