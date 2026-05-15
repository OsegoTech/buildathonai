# Backend — Food Tour Agent

FastAPI server hosting the ADK agent.

## Run

```bash
cp .env.example .env  # fill in secrets — see ../docs/SETUP.md
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

## Endpoints

| Method | Path | Purpose | Phase |
|--------|------|---------|-------|
| GET | `/api/health` | Liveness probe | 1 |
| POST | `/api/tour-test` | Synchronous agent run, returns JSON | 2 |
| POST | `/api/tour` | SSE stream of agent events | 3 |
| POST | `/api/identify-dish` | Photo → dish name (Gemini 2.5 Flash) | 4 |

Currently implemented through **Phase 1** only.
