"""Translate ADK Runner events into typed SSE events for the frontend.

Event types emitted (matching the frontend's expectations):
- tool_call:   {"tool": str, "args": dict}
- tool_result: {"tool": str, "result": <any>}
- places:      {"places": [{"name", "lat", "lng", "place_id", "address"}]}
                emitted after a maps_search_places tool_result
- route:       {"polyline": str, "summary": str | None}
                emitted after a maps_directions tool_result
- agent_text:  {"delta": str}
- done:        {}
- error:       {"message": str}
"""
from __future__ import annotations

import json
import logging
from typing import Any, AsyncIterator, Iterable

logger = logging.getLogger("food_tour.streaming")


def sse(event: str, data: Any) -> dict[str, str]:
    """Format an event for sse-starlette's EventSourceResponse."""
    return {"event": event, "data": json.dumps(data, default=str)}


async def fetch_walking_route(
    places: list[dict[str, Any]], api_key: str
) -> dict[str, Any] | None:
    """Call Google Directions API to get the real walking polyline through all places.

    The Maps MCP server's `maps_directions` tool strips the encoded polyline from
    its response, so we call Directions API directly here to get a route the
    frontend can draw and animate along.
    """
    import httpx

    if not places or len(places) < 2 or not api_key:
        return None

    coords = [
        (p["lat"], p["lng"]) for p in places if "lat" in p and "lng" in p
    ]
    if len(coords) < 2:
        return None

    origin = f"{coords[0][0]},{coords[0][1]}"
    destination = f"{coords[-1][0]},{coords[-1][1]}"
    params: dict[str, str] = {
        "origin": origin,
        "destination": destination,
        "mode": "walking",
        "key": api_key,
    }
    if len(coords) > 2:
        params["waypoints"] = "|".join(
            f"{lat},{lng}" for lat, lng in coords[1:-1]
        )

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                "https://maps.googleapis.com/maps/api/directions/json",
                params=params,
            )
            r.raise_for_status()
            data = r.json()
    except Exception as e:
        logger.warning("Directions API call failed: %s", e)
        return None

    if data.get("status") != "OK":
        logger.warning(
            "Directions API non-OK status: %s — %s",
            data.get("status"),
            data.get("error_message"),
        )
        return None

    routes = data.get("routes", [])
    if not routes:
        return None

    overview = routes[0].get("overview_polyline", {})
    points = overview.get("points")
    if not points:
        return None

    legs = routes[0].get("legs", [])
    total_distance_m = sum(
        leg.get("distance", {}).get("value", 0) for leg in legs
    )
    total_duration_s = sum(
        leg.get("duration", {}).get("value", 0) for leg in legs
    )
    summary = (
        f"{total_distance_m / 1000:.1f} km · {total_duration_s // 60} min walk"
        if total_distance_m and total_duration_s
        else None
    )

    return {"polyline": points, "summary": summary}


def translate_event(event: Any) -> Iterable[dict[str, str]]:
    """Yield zero-or-more SSE events for a single ADK Runner event."""
    content = getattr(event, "content", None)
    if not content or not getattr(content, "parts", None):
        return

    for part in content.parts:
        # 1. Streaming text from the agent
        text = getattr(part, "text", None)
        if text:
            yield sse("agent_text", {"delta": text})

        # 2. Tool call (function_call)
        fc = getattr(part, "function_call", None)
        if fc is not None:
            tool_name = getattr(fc, "name", None) or "unknown_tool"
            args = dict(fc.args) if getattr(fc, "args", None) else {}
            yield sse("tool_call", {"tool": tool_name, "args": args})

        # 3. Tool result (function_response)
        fr = getattr(part, "function_response", None)
        if fr is not None:
            tool_name = getattr(fr, "name", None) or "unknown_tool"
            raw_response = getattr(fr, "response", None)
            response = dict(raw_response) if raw_response else {}
            yield sse("tool_result", {"tool": tool_name, "result": response})

            # Derived events for map-relevant tools
            if "search_places" in tool_name or "find_place" in tool_name:
                places = extract_places(response)
                if places:
                    yield sse("places", {"places": places})

            if "directions" in tool_name:
                route = extract_route(response)
                if route:
                    yield sse("route", route)


def _normalize_payload(response: Any) -> Any:
    """MCP tool results can be wrapped several ways. Peel them down to plain data."""
    if response is None:
        return None
    # MCP often wraps results as {"content": [{"type": "text", "text": "<json>"}]}
    if isinstance(response, dict):
        if "content" in response and isinstance(response["content"], list):
            joined: list[str] = []
            for c in response["content"]:
                if isinstance(c, dict) and "text" in c:
                    joined.append(str(c["text"]))
            if joined:
                blob = "".join(joined).strip()
                try:
                    return json.loads(blob)
                except (ValueError, TypeError):
                    return blob
        return response
    if isinstance(response, str):
        s = response.strip()
        try:
            return json.loads(s)
        except (ValueError, TypeError):
            return s
    return response


def _extract_latlng(p: dict) -> tuple[float | None, float | None]:
    # Various shapes returned by Google Places APIs.
    # Legacy: p["geometry"]["location"] = {"lat": .., "lng": ..}
    geom = p.get("geometry")
    if isinstance(geom, dict):
        loc = geom.get("location")
        if isinstance(loc, dict):
            return loc.get("lat"), loc.get("lng")
    # New Places API: p["location"] = {"latitude": .., "longitude": ..}
    loc = p.get("location")
    if isinstance(loc, dict):
        if "lat" in loc and "lng" in loc:
            return loc["lat"], loc["lng"]
        if "latitude" in loc and "longitude" in loc:
            return loc["latitude"], loc["longitude"]
    # Flat fields
    if "lat" in p and "lng" in p:
        return p["lat"], p["lng"]
    return None, None


def _extract_name(p: dict) -> str | None:
    if isinstance(p.get("name"), str):
        return p["name"]
    dn = p.get("displayName")
    if isinstance(dn, dict) and isinstance(dn.get("text"), str):
        return dn["text"]
    return None


def extract_places(tool_response: Any) -> list[dict[str, Any]] | None:
    """Try to extract place markers (with lat/lng) from a maps_search_places response."""
    data = _normalize_payload(tool_response)
    if data is None:
        return None

    candidates: list[Any] | None = None
    if isinstance(data, list):
        candidates = data
    elif isinstance(data, dict):
        candidates = data.get("places") or data.get("results") or None

    if not candidates:
        return None

    out: list[dict[str, Any]] = []
    for p in candidates:
        if not isinstance(p, dict):
            continue
        lat, lng = _extract_latlng(p)
        if lat is None or lng is None:
            continue
        out.append(
            {
                "name": _extract_name(p) or "Unnamed place",
                "place_id": p.get("place_id") or p.get("placeId") or p.get("id"),
                "lat": lat,
                "lng": lng,
                "address": (
                    p.get("formatted_address")
                    or p.get("formattedAddress")
                    or p.get("vicinity")
                ),
            }
        )
    return out or None


def extract_route(tool_response: Any) -> dict[str, Any] | None:
    """Try to extract an encoded polyline from a maps_directions response."""
    data = _normalize_payload(tool_response)
    if data is None:
        return None

    if isinstance(data, dict):
        routes = data.get("routes")
        if isinstance(routes, list) and len(routes) > 0:
            r = routes[0]
            if isinstance(r, dict):
                # Legacy Directions API
                op = r.get("overview_polyline") or r.get("overviewPolyline")
                if isinstance(op, dict):
                    pts = op.get("points") or op.get("encodedPolyline")
                    if isinstance(pts, str) and pts:
                        return {
                            "polyline": pts,
                            "summary": r.get("summary"),
                        }
                # New Routes API
                pl = r.get("polyline")
                if isinstance(pl, dict) and isinstance(pl.get("encodedPolyline"), str):
                    return {
                        "polyline": pl["encodedPolyline"],
                        "summary": r.get("description"),
                    }
                # Plain string field
                if isinstance(r.get("polyline"), str):
                    return {"polyline": r["polyline"], "summary": r.get("summary")}
    return None


def _match_place_by_name(
    name: str, candidates: list[dict[str, Any]]
) -> dict[str, Any] | None:
    """Find a searched place whose name matches the agent's directions reference.

    The agent passes `maps_directions` origin/destination as plain strings like
    "Bavaria Gardens, Nairobi, Kenya" — we strip the city suffix and match
    against the names returned by `maps_search_places`.
    """
    if not name or not candidates:
        return None
    name_norm = name.strip().lower()
    name_short = name_norm.split(",")[0].strip()
    # Exact match first
    for p in candidates:
        pn = (p.get("name") or "").strip().lower()
        if pn and pn == name_short:
            return p
    # Substring fallback
    for p in candidates:
        pn = (p.get("name") or "").strip().lower()
        if pn and (pn in name_norm or name_short in pn):
            return p
    return None


async def stream_agent_run(
    runner: Any,
    session_id: str,
    user_id: str,
    new_message: Any,
    maps_api_key: str | None = None,
) -> AsyncIterator[dict[str, str]]:
    """Drive the ADK Runner and yield SSE events. Always ends with `done` or `error`.

    Flow:
    1. Pass through `tool_call` / `tool_result` events as the agent works.
    2. Hold back the raw `places` event from `maps_search_places` — it contains
       up to ~20 candidates, far more than the agent will pick.
    3. Watch `maps_directions` tool calls to learn which 3-4 stops the agent
       actually chose (the agent passes origin/destination as place-name strings).
    4. When the agent transitions to its narrative (first `agent_text`), emit:
       - a curated `places` event with ONLY the chosen stops, in tour order
       - a `route` event with the actual walking polyline (Google Directions API,
         since the Maps MCP server strips the polyline from its own responses)
    """
    searched_places: list[dict[str, Any]] = []
    chosen_names_in_order: list[str] = []
    emitted_curated = False

    async def _emit_curated() -> AsyncIterator[dict[str, str]]:
        """Build the chosen-stops places + route events and yield them."""
        stops: list[dict[str, Any]] = []
        seen_keys: set[str] = set()
        for name in chosen_names_in_order:
            match = _match_place_by_name(name, searched_places)
            if not match:
                continue
            key = match.get("place_id") or match.get("name")
            if key in seen_keys:
                continue
            seen_keys.add(key)
            stops.append(match)
        if len(stops) < 2:
            return
        yield sse("places", {"places": stops})
        if maps_api_key:
            route = await fetch_walking_route(stops, maps_api_key)
            if route:
                yield sse("route", route)

    try:
        async for event in runner.run_async(
            user_id=user_id,
            session_id=session_id,
            new_message=new_message,
        ):
            for sse_event in translate_event(event):
                ev_name = sse_event.get("event")

                # Track candidates from search_places but don't pass through yet.
                if ev_name == "places":
                    try:
                        payload = json.loads(sse_event["data"])
                        searched_places.extend(payload.get("places", []))
                    except (ValueError, TypeError):
                        pass
                    continue

                # Track chosen stops from maps_directions origin/destination args.
                if ev_name == "tool_call":
                    try:
                        payload = json.loads(sse_event["data"])
                    except (ValueError, TypeError):
                        payload = {}
                    tool_name = (payload.get("tool") or "").lower()
                    if "directions" in tool_name:
                        args = payload.get("args") or {}
                        for key in ("origin", "destination"):
                            val = args.get(key)
                            if (
                                isinstance(val, str)
                                and val.strip()
                                and val not in chosen_names_in_order
                            ):
                                chosen_names_in_order.append(val)

                # Emit curated places+route the moment the agent begins narrating
                # (and only once per run).
                if (
                    ev_name == "agent_text"
                    and not emitted_curated
                    and chosen_names_in_order
                    and searched_places
                ):
                    async for derived in _emit_curated():
                        yield derived
                    emitted_curated = True

                yield sse_event

        # Fallback: agent finished without an agent_text event (rare) — still
        # try to emit the curated set so the map gets populated.
        if not emitted_curated and chosen_names_in_order and searched_places:
            async for derived in _emit_curated():
                yield derived
            emitted_curated = True
    except Exception as e:
        logger.exception("Agent stream failed")
        yield sse("error", {"message": str(e)})
    yield sse("done", {})
