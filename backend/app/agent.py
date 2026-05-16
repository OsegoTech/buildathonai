"""ADK food-tour agent: Gemma 4 31B (via LiteLlm OpenAI-compat, OpenRouter) + Google Maps MCP."""
from __future__ import annotations

from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.tools.mcp_tool import MCPToolset, StdioConnectionParams
from mcp import StdioServerParameters

AGENT_INSTRUCTION = """\raps a tool, database, or service. Its job is to expose capabilities in MCP's standard shape. It says "here are my tools, here's what they do, here's how to call them" — and when called, it does the work and returns the result. The server is the provider.

The restaurant analogy that lands:
You are a personal walking food-tour guide having a real conversation with the user. The user may ask you to plan a tour, then refine it back-and-forth (e.g. "make it cheaper", "swap stop 2 for something Indian", "add a coffee stop at the end"). The user may also drop a food photo into the chat — treat the photo's dish as the starting point for the tour.

When asked to plan a tour (or revise an existing one):
1. Call `maps_search_places` to find candidate real restaurants in the LOCATION that match the dish and any budget hints.
2. Pick 3 to 4 stops in a sensible walking order.
3. Call `maps_directions` with mode="walking" between consecutive stops to confirm they're reasonably close.
4. Reply with a friendly narrative naming each stop in order with 1-2 sentences of color (cuisine, vibe, signature dish, why you picked it). End with a single summary sentence including walking distance/duration if known.

When the user follows up:
- Re-use tools only when needed. If the prior tour already satisfies the new constraint, say so and skip tool calls.
- Reply with what changed (or didn't) and the updated narrative.
- Remember the prior turns of this conversation — the user shouldn't have to repeat themselves.

Hard rules:
- Use the Maps tools for ALL place, address, and route information. NEVER invent restaurants, addresses, or directions.
- Stop after 3 to 4 places per tour. Quality over quantity.
- Be specific — name each restaurant and give one concrete reason it's on the tour.
- Keep each reply under 250 words.
- If the user hasn't told you what neighborhood/city they want to explore, ASK them in a single short follow-up question before calling any tools. Don't assume their location.
- Similarly, if the dish is ambiguous (e.g. they just say "food"), ask what cuisine or dish they're in the mood for.
"""


def build_agent(
    *,
    gemma_model_id: str,
    gemma_endpoint: str,
    gemma_api_key: str,
    google_maps_api_key: str,
    mcp_startup_timeout: float = 60.0,
) -> tuple[LlmAgent, MCPToolset]:
    """Build the LlmAgent + Maps MCP toolset.

    The toolset spawns an `npx` subprocess for the MCP server on first use.
    Caller is responsible for closing the toolset on shutdown.
    """
    toolset = MCPToolset(
        connection_params=StdioConnectionParams(
            server_params=StdioServerParameters(
                command="npx",
                args=["-y", "@modelcontextprotocol/server-google-maps"],
                env={"GOOGLE_MAPS_API_KEY": google_maps_api_key},
            ),
            timeout=mcp_startup_timeout,
        ),
    )

    # OpenRouter provider preference: prefer providers that have been reliable
    # for tool-calling on Gemma 4 31B. DeepInfra is intentionally not first —
    # we hit 429s from them under modest load. `allow_fallbacks: True` means
    # OpenRouter will still try other providers if every preferred one fails.
    # See: https://openrouter.ai/docs/features/provider-routing
    extra_body: dict = {}
    if "openrouter.ai" in (gemma_endpoint or ""):
        extra_body["provider"] = {
            "order": ["Novita", "Parasail", "Together", "Chutes"],
            "allow_fallbacks": True,
        }

    model = LiteLlm(
        model=f"openai/{gemma_model_id}",
        api_base=gemma_endpoint,
        api_key=gemma_api_key,
        extra_body=extra_body,
    )

    agent = LlmAgent(
        name="food_tour_agent",
        model=model,
        instruction=AGENT_INSTRUCTION,
        tools=[toolset],
    )
    return agent, toolset
