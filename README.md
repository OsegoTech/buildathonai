# Food Tour Agent

Conference-demo app: an ADK agent (Gemma 4 31B + Google Maps MCP) that builds a personalized walking food tour from a dish + location + budget, with live tool-call events and an animated route on a real Google Map.

## Docs

- [`PLAN.md`](PLAN.md) — phased build plan
- [`docs/SETUP.md`](docs/SETUP.md) — cloud key + endpoint setup (one-time)
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — pre-talk checklist + warming Gemma
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) — three rehearsed prompts
- [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) — top failure modes

## Quick start (after `docs/SETUP.md` is done)

```bash
# Backend
cd backend
cp .env.example .env  # fill in values — see docs/SETUP.md
uv sync
uv run uvicorn app.main:app --reload --port 8000

# Frontend (separate terminal)
cd frontend
cp .env.local.example .env.local  # fill in NEXT_PUBLIC_MAPS_API_KEY
npm install
npm run dev
```

Open http://localhost:3000.

## Architecture

```
Next.js (browser, :3000)
  └─ SSE ─→ FastAPI (Python, :8000)
              ├─ ADK LlmAgent
              │    ├─ LiteLlm → OpenRouter Gemma 4 31B (OpenAI-compatible)
              │    └─ MCPToolset → Google Maps MCP (stdio, npx subprocess)
              └─ google-genai → Gemini 2.5 Flash (dish photo identification)
```

## Status

- ✓ Phase 1–11 (backend + frontend + docs)
- Awaiting Gemma Cloud Run deploy + Phase 12 (rehearsal)
