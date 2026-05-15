"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentEvent } from "@/app/tour-page";

type EventsPanelProps = {
  events: AgentEvent[];
  error?: string | null;
};

const EVENT_STYLES: Record<
  AgentEvent["event"],
  { label: string; bar: string; chip: string }
> = {
  tool_call: {
    label: "tool call",
    bar: "bg-sky-500",
    chip: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  tool_result: {
    label: "tool result",
    bar: "bg-emerald-500",
    chip: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  places: {
    label: "places",
    bar: "bg-violet-500",
    chip: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  },
  route: {
    label: "route",
    bar: "bg-indigo-500",
    chip: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  },
  agent_text: {
    label: "agent",
    bar: "bg-zinc-500",
    chip: "bg-zinc-500/15 text-zinc-300 border-zinc-500/30",
  },
  done: {
    label: "done",
    bar: "bg-zinc-700",
    chip: "bg-zinc-700/40 text-zinc-400 border-zinc-700",
  },
  error: {
    label: "error",
    bar: "bg-red-500",
    chip: "bg-red-500/15 text-red-300 border-red-500/30",
  },
};

export function EventsPanel({ events, error }: EventsPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [events.length]);

  return (
    <div className="flex flex-col h-full">
      <header className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
        <h2 className="text-xs uppercase tracking-widest text-zinc-500">
          Live events
        </h2>
        <span className="text-xs text-zinc-600 tabular-nums">
          {events.length}
        </span>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2">
        {error && (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 animate-slide-in">
            <div className="font-semibold mb-1">Error</div>
            <div className="text-red-300/90">{error}</div>
          </div>
        )}

        {events.length === 0 && !error && (
          <div className="text-center text-xs text-zinc-600 py-6">
            Tool calls and results will stream here once you click{" "}
            <span className="text-zinc-400">Build my food tour</span>.
          </div>
        )}

        {events.map((e, i) => (
          <EventCard key={i} event={e} />
        ))}
      </div>
    </div>
  );
}

function EventCard({ event }: { event: AgentEvent }) {
  const [open, setOpen] = useState(false);
  const style = EVENT_STYLES[event.event] ?? EVENT_STYLES.done;

  // Compact summaries
  let primary = "";
  let secondary = "";
  if (event.event === "tool_call") {
    primary = event.data.tool;
    secondary = compactJson(event.data.args);
  } else if (event.event === "tool_result") {
    primary = event.data.tool;
    secondary = compactJson(event.data.result);
  } else if (event.event === "places") {
    primary = `${event.data.places.length} place${event.data.places.length === 1 ? "" : "s"}`;
    secondary = event.data.places.map((p) => p.name).join(" · ");
  } else if (event.event === "route") {
    primary = "polyline";
    secondary = event.data.summary ?? `${event.data.polyline.slice(0, 20)}…`;
  } else if (event.event === "agent_text") {
    primary = "text";
    secondary = event.data.delta.slice(0, 80);
  } else if (event.event === "error") {
    primary = "agent error";
    secondary = event.data.message;
  } else if (event.event === "done") {
    primary = "stream complete";
  }

  const expandable =
    event.event === "tool_call" || event.event === "tool_result";

  return (
    <div className="relative rounded-md bg-zinc-950/50 border border-zinc-800 overflow-hidden animate-slide-in">
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${style.bar}`} />
      <button
        type="button"
        onClick={() => expandable && setOpen((v) => !v)}
        className={`w-full text-left pl-3 pr-3 py-2 ${expandable ? "cursor-pointer hover:bg-zinc-900/50" : "cursor-default"}`}
      >
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] uppercase tracking-widest px-1.5 py-0.5 rounded border ${style.chip}`}
          >
            {style.label}
          </span>
          <span className="text-xs font-medium text-zinc-200 truncate">
            {primary}
          </span>
        </div>
        {secondary && (
          <div className="mt-1 text-xs text-zinc-500 font-mono truncate">
            {secondary}
          </div>
        )}
      </button>
      {open && expandable && (
        <pre className="text-[11px] text-zinc-400 bg-black/40 border-t border-zinc-800 px-3 py-2 overflow-x-auto">
          {JSON.stringify(
            event.event === "tool_call" ? event.data.args : event.data.result,
            null,
            2,
          )}
        </pre>
      )}
    </div>
  );
}

function compactJson(value: unknown): string {
  try {
    const s = JSON.stringify(value);
    return s.length > 80 ? `${s.slice(0, 80)}…` : s;
  } catch {
    return String(value);
  }
}
