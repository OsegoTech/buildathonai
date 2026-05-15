# Deployment checklist

The demo runs locally on stage (backend on `:8000`, frontend on `:3000`). The model serving is via **OpenRouter** (managed) — there's nothing to deploy.

Full setup walkthrough: see [`SETUP.md`](SETUP.md). This file is a condensed pre-flight checklist.

## Pre-flight checklist (run an hour before the talk)

| ✓ | Check | Command |
|---|-------|---------|
| ☐ | OpenRouter Gemma key works | `curl -sS "$GEMMA_ENDPOINT_URL/models" -H "Authorization: Bearer $GEMMA_API_KEY" \| python3 -c "import sys,json; print(len(json.load(sys.stdin)['data']),'models')"` |
| ☐ | Gemma 4 31B does tool calling | run the tool-calling smoke test in `SETUP.md` §4.4 |
| ☐ | Maps server key works | `curl -sS "https://maps.googleapis.com/maps/api/geocode/json?address=Westlands+Nairobi&key=$GOOGLE_MAPS_API_KEY" \| grep -o '"status"[^,}]*'` |
| ☐ | Gemini key works | `curl -sS "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY" \| head -c 60` |
| ☐ | Backend boots | `cd backend && uv run uvicorn app.main:app --port 8000` → `curl http://localhost:8000/api/health` |
| ☐ | Frontend boots | `cd frontend && npm run dev` → open `http://localhost:3000` |
| ☐ | Map renders (key in `frontend/.env.local`) | open page, see Nairobi center |
| ☐ | A full preset prompt runs end-to-end | click a preset → Build → see markers + polyline + narrative |

## Free-tier rate limits

`google/gemma-4-31b-it:free` is rate-limited (typically ~20 req/min, ~200/day). For the live demo this is plenty, but during rehearsal you may hit limits if you re-run the same prompt rapidly. Two options:

- **Wait it out** — limits reset on a rolling window.
- **Switch to the paid tier** — drop `:free` from `GEMMA_MODEL_ID` in `backend/.env`. ~$0.12/M input, $0.37/M output. A full demo run is fractions of a cent. Costs a few dollars across all your rehearsals.

## Network reliability

The demo has three external dependencies over your wifi: OpenRouter, Google Maps, and (for the photo step) Google AI Studio Gemini. Conference wifi is the #1 demo killer.

Mitigations:
- **Mobile hotspot as backup.** Test that you can reach all three from your hotspot before the talk.
- **Record a fallback screencast** of the full demo at home tonight. If wifi dies on stage, play the recording while you narrate.

## After the talk

Nothing mandatory. Optional housekeeping:
- Rotate the OpenRouter key at https://openrouter.ai/settings/keys
- Maps and Gemini keys: leave them, they cost nothing idle
