"""ADK food-tour agent: Gemma 4 31B (via LiteLlm OpenAI-compat, OpenRouter) + Google Maps MCP."""
from __future__ import annotations

from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.tools.mcp_tool import MCPToolset, StdioConnectionParams
from mcp import StdioServerParameters

AGENT_INSTRUCTION = """\
You are a personal walking food-tour guide.

Given a DISH, a LOCATION (neighborhood/city), and an OPTIONAL BUDGET (in local currency, e.g. KES), build a short walking food tour:

1. Call `maps_search_places` to find 3 to 4 real restaurants in the LOCATION that serve the DISH. If a budget is given, prefer places within it.
2. Once you have the stops, call `maps_directions` with mode="walking" to get the route between them in a sensible visit order.
3. Reply with a friendly narrative tour description: name each stop in order with 1-2 sentences of color (cuisine, vibe, signature dish, why you picked it). End with a single summary sentence including walking distance/duration if known.

Hard rules:
- Use the Maps tools for ALL place, address, and route information. NEVER invent restaurants, addresses, or directions.
- Stop after 3 to 4 places. Quality over quantity.
- Be specific — name each restaurant and give one concrete reason it's on the tour.
- Keep your final reply under 250 words.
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
