export type SSEEvent = { event: string; data: unknown };

/**
 * Consume an SSE stream from a fetch (supports POST, unlike native EventSource).
 * Yields {event, data} where data is JSON-parsed when possible.
 */
export async function* streamSSE(
  url: string,
  init: RequestInit,
): AsyncIterable<SSEEvent> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `SSE request failed: ${res.status} ${res.statusText}${body ? ` — ${body}` : ""}`,
    );
  }
  if (!res.body) {
    throw new Error("SSE response has no body");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    // sse-starlette emits CRLF line endings (`\r\n\r\n` between events).
    // Normalize to LF so the `\n\n` boundary scan finds them.
    buffer = (buffer + decoder.decode(value, { stream: true })).replace(
      /\r\n/g,
      "\n",
    );

    let idx: number;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const frame = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const evt = parseSSEFrame(frame);
      if (evt) yield evt;
    }
  }
  // Flush any trailing frame
  if (buffer.trim()) {
    const evt = parseSSEFrame(buffer);
    if (evt) yield evt;
  }
}

function parseSSEFrame(frame: string): SSEEvent | null {
  let event = "message";
  let dataLines: string[] = [];
  for (const line of frame.split("\n")) {
    if (line.startsWith(":")) continue; // SSE comment
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (dataLines.length === 0) return null;
  const dataStr = dataLines.join("\n");
  try {
    return { event, data: JSON.parse(dataStr) };
  } catch {
    return { event, data: dataStr };
  }
}
