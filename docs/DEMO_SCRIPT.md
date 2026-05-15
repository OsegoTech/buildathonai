# Demo script

Three rehearsed prompts to run live, in the order they should be shown. Time per prompt: ~30–60 seconds depending on Gemma latency.

**Before the talk:**

1. **Warm Gemma 60 minutes before** by sending `/v1/models` — Cloud Run scales to zero. A cold start mid-demo is dead air for 6+ min.
2. Keep a warming loop running in a background terminal:
   ```bash
   set -a; source backend/.env; set +a
   while true; do
     curl -s -o /dev/null -w "%{http_code} %{time_total}s\n" \
       "$GEMMA_ENDPOINT_URL/models" -H "Authorization: Bearer $GEMMA_API_KEY"
     sleep 180
   done
   ```
3. **Boot both servers:**
   ```bash
   # tab 1
   cd backend && uv run uvicorn app.main:app --port 8000
   # tab 2
   cd frontend && npm run dev
   ```
4. Open `http://localhost:3000` in a clean browser window. Hide bookmarks bar. Zoom to 100%.
5. Dry-run **at least one preset** end-to-end before the audience walks in.

---

## Prompt 1 — Opening: "Nyama choma · Westlands"

**Why first**: most-tested, location is well-served by Places API, dish is iconic.

**What to say while it runs**:
- "We've given the agent a dish and a neighborhood. Watch the right panel — every blue card is a real tool call to Google Maps."
- "These tool calls are happening because Gemma 4 31B decided, on its own, that to find restaurants it needs to call `maps_search_places`."

**Action**: click the preset button **"Nyama choma · Westlands"** → click **"Build my food tour"**.

**Expected timeline**:
- 0–2s: first `tool_call` event (geocode or search_places)
- 2–6s: `tool_result` with restaurants, then a `places` event → markers appear
- 6–10s: `tool_call` for `maps_directions`
- 10–14s: `route` event → polyline draws, walker animation starts
- 14–25s: `agent_text` streams in the right-bottom panel

**Fallback**: if the agent doesn't call Maps tools (rare, but Gemma 4B can flake), click **Build my food tour** again. The preset state is still loaded.

---

## Prompt 2 — Photo upload demo: "Pizza · Kilimani"

**Why second**: shows the multimodal angle — different model (Gemini 2.5 Flash) handles vision, then the dish name is handed to the Gemma tool-calling pipeline.

**What to say**:
- "We don't make Gemma do vision — small models are bad at multimodal + tool use simultaneously. Different model for different jobs."
- "Gemini identifies the dish, then hands the name to the agent loop."

**Action**: drag a pizza photo into the drop zone (have one ready on the desktop — e.g. `~/Desktop/pizza.jpg`). The dish field auto-fills. Edit location to "Kilimani, Nairobi" if not already set, then click **Build my food tour**.

If the photo flow misbehaves: just click the preset button **"Pizza · Kilimani"**.

---

## Prompt 3 — More ambitious: "Coffee crawl · Karen"

**Why last**: Karen is greener and a different vibe — visually different on the map. Shows the agent generalizes beyond food.

**What to say**:
- "Same agent, same tools — just a different prompt. No prompt engineering tricks per neighborhood. Maps MCP gives the agent enough vocabulary to handle any food + place combination."

**Action**: click preset **"Coffee crawl · Karen"** → **"Build my food tour"**.

---

## If everything breaks

Have the **"Street food · CBD"** preset as a final fallback — short prompt, dense neighborhood, almost always returns results.

If Gemma itself is dead (you'll know because the `/v1/models` warm loop returns 503): the demo can't run. Talk about the architecture from the slides, screenshot the events panel from your rehearsal, and move to Q&A.
