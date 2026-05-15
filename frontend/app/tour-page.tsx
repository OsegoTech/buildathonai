"use client";

import { useCallback, useState } from "react";
import { InputPanel } from "@/components/InputPanel";
import { MapPanel, type Stop } from "@/components/MapPanel";
import { EventsPanel } from "@/components/EventsPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { streamSSE } from "@/lib/sse";
import { API_BASE_URL, type TourRequest } from "@/lib/api";

export type AgentEvent =
  | { event: "tool_call"; data: { tool: string; args: Record<string, unknown> } }
  | { event: "tool_result"; data: { tool: string; result: unknown } }
  | { event: "places"; data: { places: Stop[] } }
  | { event: "route"; data: { polyline: string; summary?: string } }
  | { event: "agent_text"; data: { delta: string } }
  | { event: "done"; data: Record<string, never> }
  | { event: "error"; data: { message: string } };

export function TourPage() {
  const [stops, setStops] = useState<Stop[]>([]);
  const [polyline, setPolyline] = useState<string | undefined>(undefined);
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [agentText, setAgentText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runTour = useCallback(async (req: TourRequest) => {
    setSubmitting(true);
    setError(null);
    setEvents([]);
    setAgentText("");
    setStops([]);
    setPolyline(undefined);

    try {
      for await (const evt of streamSSE(`${API_BASE_URL}/api/tour`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
      })) {
        const typed = evt as AgentEvent;
        setEvents((prev) => [...prev, typed]);

        switch (typed.event) {
          case "places":
            setStops(typed.data.places);
            break;
          case "route":
            setPolyline(typed.data.polyline);
            break;
          case "agent_text":
            setAgentText((prev) => prev + typed.data.delta);
            break;
          case "error":
            setError(typed.data.message);
            break;
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }, []);

  return (
    <main className="grid h-screen overflow-hidden grid-cols-1 md:grid-cols-[minmax(320px,30%)_1fr_minmax(320px,28%)]">
      <aside className="border-r border-zinc-800 bg-zinc-900 overflow-y-auto">
        <InputPanel onSubmit={runTour} submitting={submitting} />
      </aside>

      <section className="relative bg-zinc-950 overflow-hidden">
        <MapPanel stops={stops} encodedPolyline={polyline} />
      </section>

      <aside className="border-l border-zinc-800 bg-zinc-900 flex flex-col min-h-0">
        <div className="flex-1 min-h-0 overflow-hidden border-b border-zinc-800">
          <EventsPanel events={events} error={error} />
        </div>
        <div className="h-[40%] min-h-[200px] overflow-hidden">
          <ChatPanel text={agentText} streaming={submitting} />
        </div>
      </aside>
    </main>
  );
}
