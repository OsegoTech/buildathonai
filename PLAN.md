# Food Tour Agent — Build Plan

A demo-critical Next.js + FastAPI + ADK build. The talk topic is **"Tool Calling: ADK Agent with Gemma and Google Maps MCP Server"** (from Google's Gemma Growth Sprint GDG Organizer Guide — Gemma 4 31B specifically). Reliability beats breadth.

## Architecture

```
Next.js (browser)
  └─ SSE → FastAPI (Python)
              ├─ ADK LlmAgent
              │    ├─ LiteLlm → Gemma 4 31B via OpenRouter (OpenAI-compatible)
              │    └─ MCPToolset → Google Maps MCP server (stdio, npx subprocess)
              └─ google-genai → gemini-2.5-flash (dish photo identification)
```

## Phase plan

Every phase ends with a **stop-and-confirm** checkpoint.

| # | Phase | Output |
|---|-------|--------|
| 0 | Plan + clarifying questions | This file + answers |
| 1 | Backend skeleton | FastAPI + uv, `/api/health` |
| 2 | ADK agent + Maps MCP (non-streaming) | `/api/tour-test` returns JSON; agent calls Maps MCP tools |
| 3 | SSE streaming | `/api/tour` emits typed events: `tool_call`, `tool_result`, `places`, `route`, `agent_text`, `done` |
| 4 | Dish photo identification | `/api/identify-dish` (Gemini 2.5 Flash) |
| 5 | Frontend skeleton | Next.js App Router + Tailwind, 3-panel layout |
| 6 | Input panel | Dish/photo/location/budget + preset buttons |
| 7 | Static map | Numbered markers, polyline from props |
| 8 | Animated walking marker | Decoded polyline, inline SVG, looping |
| 9 | Events panel + SSE wiring | Live events drive map + chat |
| 10 | Polish | Skeletons, errors, animations, responsive |
| 11 | Docs | `DEMO_SCRIPT.md`, `DEPLOYMENT.md`, `TROUBLESHOOTING.md`, top-level README |
| 12 | Rehearsal | 3 prompts end-to-end, fix flakes |

## Decisions (confirmed in Phase 0)

- **Cloud Run Gemma endpoint**: cloud-only. See [`docs/SETUP.md`](docs/SETUP.md).
- **API keys**: cloud-only. See `docs/SETUP.md`.
- **Maps MCP package**: `@modelcontextprotocol/server-google-maps` v0.6.2 is live on npm — using it.
- **Gemma fallback**: try prompt tuning first; escalate to user only if it stays unreliable. No silent fallbacks to Gemini for tool calls.
- **Walking-person marker**: inline SVG.

## File layout

```
food-tour-agent/
├── PLAN.md
├── README.md
├── docs/
│   ├── SETUP.md            # how to provision keys + Cloud Run Gemma
│   ├── DEMO_SCRIPT.md      # (Phase 11)
│   ├── DEPLOYMENT.md       # (Phase 11)
│   └── TROUBLESHOOTING.md  # (Phase 11)
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py
│   │   ├── agent.py        # (Phase 2)
│   │   ├── streaming.py    # (Phase 3)
│   │   ├── dish_identify.py# (Phase 4)
│   │   └── config.py       # (Phase 2)
│   ├── pyproject.toml
│   ├── .env.example
│   └── README.md
└── frontend/               # (Phase 5+)
    ├── app/
    ├── components/
    ├── lib/
    └── package.json
```

## Quality bar

- No silent failures. Every error visible in UI.
- No mock tool results — Maps MCP must be called for real.
- No placeholder data shown to user.
- Reliability > flash. Preset buttons exist so the live demo can always fall back to a known-good prompt.
