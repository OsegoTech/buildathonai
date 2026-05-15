# Cloud setup — step-by-step

Every click, every command. Total wall-clock: ~15 min.

By the end you will have populated `backend/.env`:

```
GEMMA_ENDPOINT_URL=https://openrouter.ai/api/v1
GEMMA_API_KEY=sk-or-v1-...
GEMMA_MODEL_ID=google/gemma-4-31b-it:free
GOOGLE_MAPS_API_KEY=AIza...
GEMINI_API_KEY=AIza...
```

And saved one more key for Phase 5 (`NEXT_PUBLIC_MAPS_API_KEY`).

---

## Step 1 — Google Cloud project + gcloud CLI

### 1.1 Pick or create a project

- **New project**: open https://console.cloud.google.com/projectcreate → name it `food-tour-demo` → **Create**. Wait ~20s.
- **Existing project**: open https://console.cloud.google.com/projectselector2/home/dashboard and pick one.

**Copy your Project ID** — it's at the top of the console next to "Google Cloud", e.g. `food-tour-demo-462314`. Not the display name; the **ID**.

### 1.2 Enable billing

Open https://console.cloud.google.com/billing/linkedaccount with that project selected. If you see "Billing is linked", you're done. Otherwise click **LINK A BILLING ACCOUNT** and pick one. Cloud Run and Vertex AI will refuse to deploy without it.

### 1.3 Install + authenticate gcloud CLI

```bash
gcloud --version
```

If "command not found": follow https://cloud.google.com/sdk/docs/install-sdk and restart your terminal.

Then authenticate (replace `YOUR_PROJECT_ID`):

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
gcloud auth application-default login
```

**Verify**:
```bash
gcloud config get-value project
# prints YOUR_PROJECT_ID
```

---

## Step 2 — Google Maps API keys (two of them)

You need two: one for the backend (Maps MCP, no referrer restriction), one for the browser (HTTP-referrer restricted).

### 2.1 Enable the six Maps APIs at once

```bash
gcloud services enable \
  places-backend.googleapis.com \
  places.googleapis.com \
  directions-backend.googleapis.com \
  geocoding-backend.googleapis.com \
  distance-matrix-backend.googleapis.com \
  maps-backend.googleapis.com
```

Takes 10–30s. Output ends with `Operation finished successfully.`

**Verify**:
```bash
gcloud services list --enabled --filter="name:(places OR directions OR geocoding OR distance-matrix OR maps-backend)" --format="value(name)"
```
You should see all six service names listed.

### 2.2 Create the SERVER key (`GOOGLE_MAPS_API_KEY`)

1. Open https://console.cloud.google.com/apis/credentials
2. Top of page: click **+ CREATE CREDENTIALS** → **API key**.
3. A dialog appears showing the new key (`AIza...`). **Copy it now** to a temp note. Click **CLOSE**.
4. Back on the Credentials list, find the new row (default name "API key 1") and click the **pencil icon** on the right to edit.
5. On the edit page set:
   - **Name**: `food-tour-server`
   - **Application restrictions**: **None** (selected by default — leave it)
   - **API restrictions**: click the **Restrict key** radio, then in the dropdown check exactly these five:
     - Places API
     - Places API (New)
     - Directions API
     - Geocoding API
     - Distance Matrix API
6. Click **SAVE** at the bottom.
7. Paste the key into `backend/.env`:
   ```
   GOOGLE_MAPS_API_KEY=AIza...
   ```

**Verify** (load `.env` into your shell first: `set -a; source backend/.env; set +a`):
```bash
curl -sS "https://maps.googleapis.com/maps/api/geocode/json?address=Westlands+Nairobi&key=$GOOGLE_MAPS_API_KEY" | grep -o '"status"[^,}]*'
```
Expected: `"status" : "OK"`. If you see `REQUEST_DENIED`, re-check the API restrictions in step 5.

### 2.3 Create the BROWSER key (`NEXT_PUBLIC_MAPS_API_KEY`)

1. Same page (https://console.cloud.google.com/apis/credentials), click **+ CREATE CREDENTIALS** → **API key** again. Copy the new key.
2. Click the pencil on the new row.
3. Settings:
   - **Name**: `food-tour-browser`
   - **Application restrictions**: select **Websites**. Click **ADD** under "Website restrictions" and add `http://localhost:3000/*`. (You can add your demo URL later.)
   - **API restrictions**: **Restrict key** → check **Maps JavaScript API** only.
4. **SAVE**.
5. Stash this key in a note — you'll need it for Phase 5 in `frontend/.env.local` as `NEXT_PUBLIC_MAPS_API_KEY`. **Don't put it in `backend/.env`.**

---

## Step 3 — Gemini API key (2 min)

For the dish-photo identification endpoint.

1. Open https://aistudio.google.com/app/apikey
2. Sign in with the same Google account.
3. Click **Create API key** (top right).
4. In the dialog, choose **Create API key in existing project** and pick the project from Step 1.
5. The key (`AIza...`) is shown. Copy it.
6. Paste into `backend/.env`:
   ```
   GEMINI_API_KEY=AIza...
   ```

**Verify** (after putting the key in `backend/.env` and `set -a; source backend/.env; set +a`):
```bash
curl -sS "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY" | head -c 80
```
Expected: starts with `{"models":[` followed by model entries.

If you see `{ "models": [ { "name": "models/gemini-2.5-flash", "version":` followed by `curl: (23) Failure writing output to destination` — that's a success. The `(23)` error is just `head` closing the pipe after 80 bytes; the response is fine.

---

## Step 4 — Gemma 4 31B via OpenRouter (~4 min)

This is the model serving step. We use OpenRouter (a managed multi-provider gateway) instead of self-hosting on Cloud Run. Rationale:

- **The official Gemma Growth Sprint demo** (per Google's organizer guide) is described as *"ADK Agent using Gemma 31B and Google Maps MCP Server to build a food tour"* — so Gemma 4 31B is the correct model, not Gemma 3 4B.
- **OpenRouter exposes Gemma 4 31B with native function calling** — confirmed via their model registry (`tools` and `tool_choice` in `supported_parameters`).
- **Free tier available** (`:free` suffix) — rate-limited but more than enough for one live demo.
- **No deploy, no GPU, no cold start** — OpenAI-compatible endpoint, just an API key.

### 4.1 Sign up

1. Open https://openrouter.ai/sign-in → sign in with Google (fastest) or create an account.
2. **(Optional) Add a few dollars of credit** at https://openrouter.ai/settings/credits if you want to bypass the free tier's rate limits during rehearsal. Skip and use `:free` if budget matters — for a single demo it's plenty.

### 4.2 Create an API key

1. Open https://openrouter.ai/settings/keys
2. Click **Create key** → name it `food-tour-demo` → optionally set a credit limit (e.g. `$1` to cap exposure).
3. Copy the `sk-or-v1-...` value.

### 4.3 Put it in `backend/.env`

```
GEMMA_ENDPOINT_URL=https://openrouter.ai/api/v1
GEMMA_API_KEY=sk-or-v1-paste-here
GEMMA_MODEL_ID=google/gemma-4-31b-it:free
```

Use `google/gemma-4-31b-it` (no `:free`) if you've added credit and want to skip rate limits.

### 4.4 Smoke test

```bash
set -a; source backend/.env; set +a

# Models list
curl -sS "$GEMMA_ENDPOINT_URL/models" -H "Authorization: Bearer $GEMMA_API_KEY" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('OK, models listed:', len(d.get('data',[])))"

# Tool-calling chat completion
curl -sS "$GEMMA_ENDPOINT_URL/chat/completions" \
  -H "Authorization: Bearer $GEMMA_API_KEY" \
  -H "Content-Type: application/json" \
  -d "{
    \"model\":\"$GEMMA_MODEL_ID\",
    \"messages\":[{\"role\":\"user\",\"content\":\"What is the weather in Nairobi? Call the tool.\"}],
    \"tools\":[{\"type\":\"function\",\"function\":{\"name\":\"get_weather\",\"description\":\"Get current weather\",\"parameters\":{\"type\":\"object\",\"properties\":{\"city\":{\"type\":\"string\"}},\"required\":[\"city\"]}}}],
    \"max_tokens\":200
  }" | python3 -m json.tool | head -40
```

Expected: a response with `tool_calls` containing `get_weather` and `Nairobi` in the args. That proves the agent path will work end-to-end.

### Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `401 No auth credentials found` | API key wrong or not in `.env` | Re-check `.env`, then `set -a; source backend/.env; set +a` to reload |
| `402 Insufficient credits` on `:free` | Daily free-tier quota exhausted | Wait 24h, add $1 of credit, or switch to paid model id (drop `:free`) |
| `404 Model not found` | Typo in `GEMMA_MODEL_ID` | Must be exactly `google/gemma-4-31b-it:free` or `google/gemma-4-31b-it` |
| Reply has no `tool_calls`, just text | Rare model flake | Retry. If persistent: tighten the AGENT_INSTRUCTION in `backend/app/agent.py` to be more imperative ("you MUST call the tool") |
| Latency > 5s for first token | Provider cold start on the OpenRouter side | Usually settles after 1-2 requests. For demo day, fire one warm request before going on stage. |

---

## Step 5 — Final pre-Phase-2 verification

Once `backend/.env` has all four values filled in, run this:

```bash
cd "/home/osego/Buildathon AI/food-tour-agent/backend"
set -a; source .env; set +a

echo "--- Maps ---"
curl -sS "https://maps.googleapis.com/maps/api/geocode/json?address=Westlands+Nairobi&key=$GOOGLE_MAPS_API_KEY" | grep -o '"status"[^,}]*' | head -1

echo "--- Gemini ---"
curl -sS "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY" | head -c 60; echo

echo "--- Gemma via OpenRouter ---"
curl -sS "$GEMMA_ENDPOINT_URL/models" -H "Authorization: Bearer $GEMMA_API_KEY" \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('OK,', len(d.get('data',[])), 'models accessible')"
```

All three should pass:
- Maps → `"status" : "OK"`
- Gemini → starts with `{"models":[`
- Gemma → prints `OK, N models accessible` where N is a positive number

Then run the tool-calling smoke test in §4.4. When that returns a response with `tool_calls`, Phase 2 is ready to wire up live.

---

## Cleanup after the talk

OpenRouter free-tier doesn't bill, so there's nothing to tear down for the model. Optional housekeeping:

- Rotate the OpenRouter key at https://openrouter.ai/settings/keys
- (If you ever managed to get a Cloud Run service running:) `gcloud run services delete gemma-3-4b --region=us-central1`

Maps and Gemini keys cost nothing idle — leave them.
