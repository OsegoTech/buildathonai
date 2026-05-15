"""Dish photo identification using Gemini 2.5 Flash (multimodal)."""
from __future__ import annotations

from google import genai
from google.genai import types as genai_types

DISH_PROMPT = """\
Identify the food or drink dish in this photo.

Reply with ONLY the dish name in 2 to 5 words. No introduction, no explanation, no trailing period.

Examples of good replies:
- Nyama choma
- Margherita pizza
- Pad thai
- Iced caramel macchiato

If you cannot identify a specific dish, reply exactly: unknown"""


async def identify_dish(
    *, image_bytes: bytes, mime_type: str, gemini_api_key: str
) -> str:
    """Return a short dish name, or 'unknown' if unidentifiable."""
    client = genai.Client(api_key=gemini_api_key)

    response = await client.aio.models.generate_content(
        model="gemini-2.5-flash",
        contents=[
            genai_types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            DISH_PROMPT,
        ],
        config=genai_types.GenerateContentConfig(
            max_output_tokens=50,
            temperature=0.2,
        ),
    )
    text = (response.text or "unknown").strip()
    text = text.split("\n")[0].strip().rstrip(".")
    return text or "unknown"
