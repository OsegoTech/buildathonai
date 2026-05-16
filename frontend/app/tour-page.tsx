"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { ChatComposer } from "@/components/ChatComposer";
import { ChatThread, type Message, type ThinkingEvent } from "@/components/ChatThread";
import { MapPanel, type Stop } from "@/components/MapPanel";
import { streamSSE } from "@/lib/sse";
import { API_BASE_URL, buildChatFormData } from "@/lib/api";
import { useGeolocation } from "@/lib/geolocation";

const SUGGESTIONS = [
  "Nyama choma tour in Westlands, Nairobi, budget 2500 KES",
  "Pizza crawl in Kilimani, around 3000 KES",
  "Coffee crawl in Karen",
  "Street food in Nairobi CBD, under 1000 KES",
];

type IncomingEvent =
  | { event: "tool_call"; data: { tool: string; args: Record<string, unknown> } }
  | { event: "tool_result"; data: { tool: string; result: unknown } }
  | { event: "places"; data: { places: Stop[] } }
  | { event: "route"; data: { polyline: string; summary?: string } }
  | { event: "agent_text"; data: { delta: string } }
  | { event: "done"; data: Record<string, never> }
  | { event: "error"; data: { message: string } };

function newId(): string {
  return Math.random().toString(36).slice(2);
}

export function TourPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [stops, setStops] = useState<Stop[]>([]);
  const [polyline, setPolyline] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [area, setArea] = useState<string | null>(null);
  const geoloc = useGeolocation();
  const sessionIdRef = useRef<string>(
    typeof window !== "undefined"
      ? `s-${Date.now().toString(36)}-${newId()}`
      : "ssr",
  );

  const toggleThinking = useCallback((id: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.type === "thinking" && m.id === id
          ? { ...m, collapsed: !m.collapsed }
          : m,
      ),
    );
  }, []);

  const sendMessage = useCallback(
    async (text: string, photo?: File) => {
      if (submitting) return;
      const userMsgId = newId();
      const thinkingId = newId();
      let agentId: string | null = null;
      let thinkingExists = false;

      // photo preview URL kept alive for the duration of the message
      const imageUrl = photo ? URL.createObjectURL(photo) : undefined;

      setMessages((prev) => [
        ...prev,
        { type: "user", id: userMsgId, text, imageUrl },
      ]);
      setSubmitting(true);

      // helper to upsert the thinking message
      const ensureThinking = () => {
        if (thinkingExists) return;
        thinkingExists = true;
        setMessages((prev) => [
          ...prev,
          {
            type: "thinking",
            id: thinkingId,
            events: [],
            collapsed: false,
            complete: false,
          },
        ]);
      };

      const pushThinkingEvent = (ev: ThinkingEvent) => {
        ensureThinking();
        setMessages((prev) =>
          prev.map((m) =>
            m.type === "thinking" && m.id === thinkingId
              ? { ...m, events: [...m.events, ev] }
              : m,
          ),
        );
      };

      const collapseThinking = () => {
        setMessages((prev) =>
          prev.map((m) =>
            m.type === "thinking" && m.id === thinkingId
              ? { ...m, complete: true, collapsed: true }
              : m,
          ),
        );
      };

      const appendAgentText = (delta: string) => {
        if (!agentId) {
          agentId = newId();
          collapseThinking();
          const id = agentId;
          setMessages((prev) => [
            ...prev,
            { type: "agent", id, text: delta, streaming: true },
          ]);
        } else {
          const id = agentId;
          setMessages((prev) =>
            prev.map((m) =>
              m.type === "agent" && m.id === id
                ? { ...m, text: m.text + delta }
                : m,
            ),
          );
        }
      };

      try {
        for await (const raw of streamSSE(`${API_BASE_URL}/api/chat`, {
          method: "POST",
          body: buildChatFormData({
            sessionId: sessionIdRef.current,
            message: text,
            photo,
            // Intentionally not auto-sending detected area. The map badge
            // shows where the user is for context, but the agent should
            // ask where they want to explore unless they say so.
          }),
        })) {
          const evt = raw as IncomingEvent;
          switch (evt.event) {
            case "tool_call":
              pushThinkingEvent({
                kind: "tool_call",
                tool: evt.data.tool,
                args: evt.data.args,
              });
              break;
            case "tool_result":
              pushThinkingEvent({
                kind: "tool_result",
                tool: evt.data.tool,
                result: evt.data.result,
              });
              break;
            case "places":
              setStops(evt.data.places);
              pushThinkingEvent({
                kind: "places",
                count: evt.data.places.length,
                names: evt.data.places.map((p) => p.name),
              });
              break;
            case "route":
              setPolyline(evt.data.polyline);
              pushThinkingEvent({
                kind: "route",
                summary: evt.data.summary,
              });
              break;
            case "agent_text":
              appendAgentText(evt.data.delta);
              break;
            case "error":
              setMessages((prev) => [
                ...prev,
                { type: "error", id: newId(), message: evt.data.message },
              ]);
              break;
            case "done":
              break;
          }
        }
      } catch (e) {
        setMessages((prev) => [
          ...prev,
          {
            type: "error",
            id: newId(),
            message: e instanceof Error ? e.message : String(e),
          },
        ]);
      } finally {
        // finalize streaming agent bubble
        if (agentId) {
          const id = agentId;
          setMessages((prev) =>
            prev.map((m) =>
              m.type === "agent" && m.id === id
                ? { ...m, streaming: false }
                : m,
            ),
          );
        }
        // if thinking exists but never collapsed (no agent text arrived), collapse it now
        if (thinkingExists) collapseThinking();
        setSubmitting(false);
      }
    },
    [submitting],
  );

  const suggestions = useMemo(
    () => (messages.length === 0 ? SUGGESTIONS : []),
    [messages.length],
  );

  return (
    <main className="grid h-screen overflow-hidden grid-cols-1 md:grid-cols-[1fr_minmax(420px,40%)]">
      <section className="relative bg-zinc-950 overflow-hidden border-r border-zinc-800">
        <MapPanel
          stops={stops}
          encodedPolyline={polyline}
          userLocation={geoloc.coords}
          onAreaResolved={setArea}
        />
        <div className="absolute top-4 left-4 px-3 py-1.5 rounded-md bg-zinc-900/80 backdrop-blur border border-zinc-800 text-xs text-zinc-400">
          <span className="text-zinc-200 font-medium">Food Tour Agent</span>
          <span className="ml-2 text-zinc-600">ADK · Gemma · Maps MCP</span>
        </div>
        <LocationBadge geoloc={geoloc} area={area} />
      </section>

      <aside className="flex flex-col bg-zinc-900 min-h-0">
        <ChatThread messages={messages} onToggleThinking={toggleThinking} />
        <ChatComposer
          onSend={sendMessage}
          disabled={submitting}
          suggestions={suggestions}
          area={area}
        />
      </aside>
    </main>
  );
}

function LocationBadge({
  geoloc,
  area,
}: {
  geoloc: ReturnType<typeof useGeolocation>;
  area: string | null;
}) {
  let label: string;
  let color = "text-zinc-400";
  if (geoloc.status === "requesting") {
    label = "Detecting location…";
  } else if (geoloc.status === "granted" && area) {
    label = `📍 ${area}`;
    color = "text-sky-300";
  } else if (geoloc.status === "granted") {
    label = "📍 Locating…";
    color = "text-sky-300";
  } else if (geoloc.status === "denied") {
    label = "📍 Location blocked — type a city in chat";
    color = "text-zinc-500";
  } else if (geoloc.status === "unavailable") {
    label = "📍 Default: Nairobi";
    color = "text-zinc-500";
  } else {
    return null;
  }
  return (
    <div
      className={`absolute top-4 right-4 px-3 py-1.5 rounded-md bg-zinc-900/80 backdrop-blur border border-zinc-800 text-xs ${color}`}
    >
      {label}
    </div>
  );
}
