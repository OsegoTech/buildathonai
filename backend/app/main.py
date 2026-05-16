"""FastAPI entrypoint for the Food Tour Agent backend."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from google.adk.runners import InMemorySessionService, Runner
from google.genai import types as genai_types
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from .agent import build_agent
from .config import frontend_origin, gemma_model_id, require_env
from .dish_identify import identify_dish
from .streaming import stream_agent_run

logger = logging.getLogger("food_tour")
logging.basicConfig(level=logging.INFO)


_runtime: dict[str, Any] = {"runner": None, "toolset": None, "session_service": None}


async def _get_runner() -> Runner:
    """Lazy: build agent + toolset on first call, then reuse."""
    if _runtime["runner"] is None:
        logger.info("Building ADK agent + Maps MCP toolset (first request)...")
        agent, toolset = build_agent(
            gemma_model_id=gemma_model_id(),
            gemma_endpoint=require_env("GEMMA_ENDPOINT_URL"),
            gemma_api_key=require_env("GEMMA_API_KEY"),
            google_maps_api_key=require_env("GOOGLE_MAPS_API_KEY"),
        )
        session_service = InMemorySessionService()
        runner = Runner(
            agent=agent, app_name="food_tour", session_service=session_service
        )
        _runtime["runner"] = runner
        _runtime["toolset"] = toolset
        _runtime["session_service"] = session_service
        logger.info("Agent + toolset ready.")
    return _runtime["runner"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    toolset = _runtime["toolset"]
    if toolset is not None:
        try:
            await toolset.close()
        except Exception as e:
            logger.warning("Error closing MCP toolset: %s", e)


app = FastAPI(title="Food Tour Agent", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_origin()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/identify-dish")
async def identify_dish_endpoint(
    photo: UploadFile = File(...),
) -> dict[str, str]:
    if not photo.content_type or not photo.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Upload must be an image")
    data = await photo.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty upload")

    try:
        dish = await identify_dish(
            image_bytes=data,
            mime_type=photo.content_type,
            gemini_api_key=require_env("GEMINI_API_KEY"),
        )
    except Exception as e:
        logger.exception("Vision call failed")
        raise HTTPException(status_code=502, detail=f"Vision API failed: {e}")

    return {"dish": dish}


class TourRequest(BaseModel):
    dish: str
    location: str
    budget: int | None = None


def _build_user_message(req: TourRequest) -> str:
    msg = f"Build me a walking food tour. Dish: {req.dish}. Location: {req.location}."
    if req.budget:
        msg += f" Budget per person: {req.budget} KES."
    return msg


@app.post("/api/tour")
async def tour(req: TourRequest) -> EventSourceResponse:
    """Phase 3: SSE-streamed agent run."""
    runner = await _get_runner()
    session_service = _runtime["session_service"]
    session = await session_service.create_session(
        app_name="food_tour", user_id="demo"
    )
    content = genai_types.Content(
        role="user",
        parts=[genai_types.Part.from_text(text=_build_user_message(req))],
    )
    return EventSourceResponse(
        stream_agent_run(
            runner=runner,
            session_id=session.id,
            user_id="demo",
            new_message=content,
            maps_api_key=require_env("GOOGLE_MAPS_API_KEY"),
        )
    )


async def _get_or_create_session(session_id: str, user_id: str) -> Any:
    """Reuse an existing ADK session by id, or create one with that id."""
    session_service = _runtime["session_service"]
    try:
        existing = await session_service.get_session(
            app_name="food_tour", user_id=user_id, session_id=session_id
        )
        if existing is not None:
            return existing
    except Exception:
        pass
    return await session_service.create_session(
        app_name="food_tour", user_id=user_id, session_id=session_id
    )


@app.post("/api/chat")
async def chat(
    session_id: str = Form(...),
    message: str = Form(""),
    photo: UploadFile | None = File(None),
    default_location: str | None = Form(None),
) -> EventSourceResponse:
    """Multi-turn chat. Reuses the ADK session keyed by session_id so the
    agent remembers prior turns. Accepts an optional photo as multimodal input
    and an optional default_location string (e.g. a reverse-geocoded area name)
    used as the default location for tours when the user doesn't specify one.
    """
    runner = await _get_runner()
    user_id = "demo"
    session = await _get_or_create_session(session_id=session_id, user_id=user_id)

    parts: list[Any] = []
    if photo is not None and (photo.filename or photo.size):
        if not photo.content_type or not photo.content_type.startswith("image/"):
            raise HTTPException(
                status_code=400, detail="Attached file must be an image."
            )
        data = await photo.read()
        if data:
            parts.append(
                genai_types.Part.from_bytes(
                    data=data, mime_type=photo.content_type
                )
            )

    text = (message or "").strip()
    loc = (default_location or "").strip()
    if loc:
        # Prepend a brief context line. The agent's instruction tells it to
        # use this as the default location only when the user hasn't given one.
        text = f"(Context: the user is currently near {loc}.)\n\n{text}".rstrip()
    if text:
        parts.append(genai_types.Part.from_text(text=text))

    if not parts:
        raise HTTPException(
            status_code=400, detail="Provide a message and/or a photo."
        )

    content = genai_types.Content(role="user", parts=parts)
    return EventSourceResponse(
        stream_agent_run(
            runner=runner,
            session_id=session.id,
            user_id=user_id,
            new_message=content,
            maps_api_key=require_env("GOOGLE_MAPS_API_KEY"),
        )
    )


@app.post("/api/tour-test")
async def tour_test(req: TourRequest) -> dict[str, Any]:
    """Phase 2: synchronous agent run. Returns full result + raw event list as JSON."""
    runner = await _get_runner()
    session_service = _runtime["session_service"]
    session = await session_service.create_session(
        app_name="food_tour", user_id="demo"
    )

    user_message = _build_user_message(req)
    content = genai_types.Content(
        role="user",
        parts=[genai_types.Part.from_text(text=user_message)],
    )

    events: list[dict[str, Any]] = []
    final_text: list[str] = []

    try:
        async for event in runner.run_async(
            user_id="demo",
            session_id=session.id,
            new_message=content,
        ):
            events.append(_event_to_dict(event))
            if event.content and event.content.parts:
                for p in event.content.parts:
                    if getattr(p, "text", None):
                        final_text.append(p.text)
    except Exception as e:
        logger.exception("Agent run failed")
        raise HTTPException(status_code=502, detail=f"Agent failed: {e}")

    return {
        "prompt": user_message,
        "final_text": "".join(final_text),
        "events": events,
    }


def _event_to_dict(event: Any) -> dict[str, Any]:
    """Flatten an ADK event for JSON serialization."""
    out: dict[str, Any] = {"author": getattr(event, "author", None)}
    content = getattr(event, "content", None)
    if content and getattr(content, "parts", None):
        for p in content.parts:
            if getattr(p, "text", None):
                out.setdefault("text_parts", []).append(p.text)
            fc = getattr(p, "function_call", None)
            if fc is not None:
                out.setdefault("tool_calls", []).append(
                    {
                        "name": getattr(fc, "name", None),
                        "args": dict(fc.args) if getattr(fc, "args", None) else {},
                    }
                )
            fr = getattr(p, "function_response", None)
            if fr is not None:
                out.setdefault("tool_results", []).append(
                    {
                        "name": getattr(fr, "name", None),
                        "response": (
                            dict(fr.response) if getattr(fr, "response", None) else {}
                        ),
                    }
                )
    return out
