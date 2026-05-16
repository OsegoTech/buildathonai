"use client";

import { useEffect, useRef, useState } from "react";

export type ThinkingEvent =
  | { kind: "tool_call"; tool: string; args: Record<string, unknown> }
  | { kind: "tool_result"; tool: string; result: unknown }
  | { kind: "places"; count: number; names: string[] }
  | { kind: "route"; summary?: string };

export type Message =
  | { type: "user"; id: string; text: string; imageUrl?: string }
  | {
      type: "thinking";
      id: string;
      events: ThinkingEvent[];
      collapsed: boolean;
      complete: boolean;
    }
  | { type: "agent"; id: string; text: string; streaming: boolean }
  | { type: "error"; id: string; message: string };

type ChatThreadProps = {
  messages: Message[];
  onToggleThinking: (id: string) => void;
};

export function ChatThread({ messages, onToggleThinking }: ChatThreadProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
      {messages.length === 0 && (
        <div className="text-center text-xs text-zinc-600 py-8">
          Start a conversation — ask for a food tour, drop a dish photo, or pick a suggestion below.
        </div>
      )}
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} onToggle={onToggleThinking} />
      ))}
    </div>
  );
}

function MessageBubble({
  message,
  onToggle,
}: {
  message: Message;
  onToggle: (id: string) => void;
}) {
  if (message.type === "user") {
    return (
      <div className="flex justify-end animate-slide-in">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-indigo-600 text-white px-4 py-2.5 text-sm whitespace-pre-wrap shadow">
          {message.imageUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={message.imageUrl}
              alt="attached"
              className="mb-2 h-32 w-32 rounded-md object-cover"
            />
          )}
          {message.text}
        </div>
      </div>
    );
  }

  if (message.type === "thinking") {
    return (
      <div className="animate-slide-in">
        <button
          type="button"
          onClick={() => onToggle(message.id)}
          className="flex items-center gap-2 text-xs text-zinc-500 hover:text-zinc-300 group"
        >
          <ThinkingIndicator complete={message.complete} />
          <span className="font-medium">
            {message.complete ? "Reasoning" : "Thinking…"}
          </span>
          <span className="text-zinc-600">
            · {message.events.length} step{message.events.length === 1 ? "" : "s"}
          </span>
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className={`transition-transform ${message.collapsed ? "" : "rotate-90"}`}
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
        {!message.collapsed && (
          <div className="mt-2 ml-5 pl-3 border-l border-zinc-800 space-y-1.5">
            {message.events.map((e, i) => (
              <ThinkingRow key={i} event={e} />
            ))}
            {!message.complete && message.events.length === 0 && (
              <div className="text-xs text-zinc-600">Calling tools…</div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (message.type === "agent") {
    return (
      <div className="flex justify-start animate-slide-in">
        <div className="max-w-[90%] text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap">
          <RichText text={message.text} />
          {message.streaming && (
            <span className="inline-block w-1.5 h-4 ml-0.5 align-text-bottom bg-zinc-400 animate-pulse" />
          )}
        </div>
      </div>
    );
  }

  // error
  return (
    <div className="animate-slide-in rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
      <div className="font-semibold mb-1">Error</div>
      <div className="text-red-300/90">{message.message}</div>
    </div>
  );
}

function ThinkingIndicator({ complete }: { complete: boolean }) {
  if (complete) {
    return (
      <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center w-4 h-4">
      <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
    </span>
  );
}

function ThinkingRow({ event }: { event: ThinkingEvent }) {
  if (event.kind === "tool_call") {
    return (
      <div className="text-xs text-zinc-400 font-mono">
        <span className="text-sky-400">🔧 {event.tool}</span>
        <span className="text-zinc-600">
          {" "}
          ({summarizeArgs(event.args)})
        </span>
      </div>
    );
  }
  if (event.kind === "tool_result") {
    return (
      <div className="text-xs text-zinc-500 font-mono">
        <span className="text-emerald-400">✓</span>{" "}
        <span className="text-zinc-500">{event.tool} returned</span>
      </div>
    );
  }
  if (event.kind === "places") {
    return (
      <div className="text-xs text-zinc-400">
        <span className="text-violet-400">📍 selected {event.count} stops:</span>{" "}
        <span className="text-zinc-500">{event.names.join(" · ")}</span>
      </div>
    );
  }
  // route
  return (
    <div className="text-xs text-zinc-400">
      <span className="text-indigo-400">🚶 route ready</span>{" "}
      <span className="text-zinc-500">{event.summary ?? ""}</span>
    </div>
  );
}

function summarizeArgs(args: Record<string, unknown>): string {
  const entries = Object.entries(args).slice(0, 2);
  if (entries.length === 0) return "";
  return entries
    .map(([k, v]) => `${k}=${truncate(String(v), 30)}`)
    .join(", ");
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

// Tiny markdown renderer for **bold** and bullet lines. Avoids pulling a full md lib.
function RichText({ text }: { text: string }) {
  // Split into paragraphs/lines and render minimal markdown
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, i) => (
        <span key={i}>
          {renderInline(line)}
          {i < lines.length - 1 ? "\n" : ""}
        </span>
      ))}
    </>
  );
}

function renderInline(line: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  const regex = /\*\*([^*]+)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(line)) !== null) {
    if (m.index > last) parts.push(line.slice(last, m.index));
    parts.push(
      <strong key={m.index} className="font-semibold text-zinc-100">
        {m[1]}
      </strong>,
    );
    last = regex.lastIndex;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts.length ? parts : line;
}
