# Troubleshooting — top failure modes

Ordered by likelihood during a live demo.

## 1. Map shows "Google Maps key missing"

**Symptom**: center panel shows a placeholder card telling you to set `NEXT_PUBLIC_MAPS_API_KEY`.

**Cause**: `frontend/.env.local` is missing the browser key, or the dev server was started before the file existed.

**Fix**:
1. Confirm `frontend/.env.local` exists and contains `NEXT_PUBLIC_MAPS_API_KEY=AIza...`
2. Restart `npm run dev` (env vars are read at startup, not per-request).

## 2. Map loads but markers don't appear after running a tour

**Symptom**: tour runs, events show `tool_call`/`tool_result` entries, but no markers on the map.

**Possible causes & fixes**:
- **No `places` event was emitted**. Check the events panel for a violet "places" card. If absent: the Maps MCP returned a shape our extractor didn't anticipate. In `backend/app/streaming.py`, log the raw `tool_result.result` and adjust `extract_places()` to match.
- **Agent didn't call `maps_search_places`**. The agent sometimes answers from training instead of calling tools. Click **Build my food tour** again, or switch to a preset. If persistent: tighten the AGENT_INSTRUCTION in `backend/app/agent.py` ("You MUST call `maps_search_places` first").

## 3. OpenRouter returns 401 / 402 / 404

**401 No auth credentials**: `GEMMA_API_KEY` missing or wrong in `backend/.env`. Reload: `set -a; source backend/.env; set +a` and restart `uvicorn`.

**402 Insufficient credits**: hit the daily free-tier quota. Either wait 24h, add $1 of credit at https://openrouter.ai/settings/credits, or switch to paid by removing `:free` from `GEMMA_MODEL_ID`.

**404 Model not found**: typo in `GEMMA_MODEL_ID`. Must be exactly `google/gemma-4-31b-it:free` or `google/gemma-4-31b-it`.

## 4. Photo identification fails

**Symptom**: red error in the drop zone, dish field not auto-filled.

**Possible causes**:
- **Missing `GEMINI_API_KEY`** in `backend/.env`. Verify with:
  ```bash
  curl -sS "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY" | head -c 60
  ```
- **Photo too large** (>20 MB). Gemini caps inline media. Use a smaller file or resize.
- **CORS error** (browser DevTools network tab): confirm `FRONTEND_ORIGIN` in `backend/.env` matches the frontend URL (`http://localhost:3000`).

## 5. Agent invents restaurants instead of calling Maps

**Symptom**: events panel has no `tool_call` entries, just `agent_text`. The narrative names plausible-sounding restaurants but they don't exist on the map.

**Fixes (in order):**
1. Retry — the model is non-deterministic.
2. Use a preset button — prompts have been tuned to elicit tool use.
3. Edit `backend/app/agent.py` AGENT_INSTRUCTION: make the rule more imperative — "You MUST call `maps_search_places` before naming any restaurant. Do NOT name any place that did not appear in a tool result."
4. Persistent? Bump the model to the paid tier (drop `:free`) — sometimes free-tier providers serve slightly older snapshots.

## 6. SSE connection drops mid-stream

**Symptom**: events arrive partially, then the UI stops updating, no `done` event.

**Possible causes**:
- **Backend crashed** — check the terminal where you ran `uv run uvicorn`. Common cause: exception in `streaming.py` that wasn't caught.
- **OpenRouter rate-limited mid-request** — rare, but free tier can throttle. Switch to paid tier.
- **Browser killed an idle connection** — refresh and retry.

## 7. CORS error in browser console

**Symptom**: requests to `/api/identify-dish` or `/api/tour` fail with "blocked by CORS policy".

**Fix**: in `backend/.env`, set `FRONTEND_ORIGIN=http://localhost:3000`. Restart uvicorn.

## 8. "module not found" on backend boot

**Symptom**: uvicorn crashes with `ImportError`.

**Fix**: `cd backend && uv sync` to refresh the lockfile and venv, then re-run.

## 9. Slow first-token latency on demo day

**Symptom**: first tour after a long idle takes 3-5s before any events appear.

**Cause**: OpenRouter provider cold start. Usually settles after 1-2 requests.

**Fix**: fire one warm-up request before going on stage. Easiest: click any preset → Build my food tour → cancel after the first event appears. The next click will be fast.

## 10. Conference wifi is unreliable

The biggest non-software risk. The demo talks to OpenRouter + Google Maps + Gemini. Any link drop stalls the demo.

**Mitigations**:
- Mobile hotspot as backup.
- Pre-recorded fallback screencast of the full demo (record one at home tonight).
- The preset buttons + cached map tiles will *partially* work even on flaky wifi.
