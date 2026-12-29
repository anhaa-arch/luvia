# LUVIA

**A little world for two.**

A cozy 2D multiplayer life-simulation game — a persistent shared home for two people. Hand-illustrated dollhouse aesthetic, gentle gameplay, letters and gifts left on the doorstep.

## Quick start

```bash
npm install
cp .env.example .env.local   # fill in Supabase credentials
npm run dev                  # http://localhost:3000 (or next free port)
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright smoke tests (auto-starts dev on :3100) |

## Documentation

Everything lives in [`docs/`](docs/) — start with [PRODUCT_VISION](docs/PRODUCT_VISION.md), [TECHNICAL_ARCHITECTURE](docs/TECHNICAL_ARCHITECTURE.md), and [PROGRESS](docs/PROGRESS.md).

## Status

Phase 00 foundation complete. See [docs/PROGRESS.md](docs/PROGRESS.md) for verification results and known placeholders.
