"use client";

import { useEffect, useRef } from "react";

type ChatPanelProps = {
  text: string;
  streaming: boolean;
};

export function ChatPanel({ text, streaming }: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [text]);

  return (
    <div className="flex flex-col h-full">
      <header className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
        <h2 className="text-xs uppercase tracking-widest text-zinc-500">
          Tour narrative
        </h2>
        {streaming && (
          <span className="flex gap-1">
            <span className="w-1 h-1 rounded-full bg-zinc-500 animate-pulse [animation-delay:0ms]" />
            <span className="w-1 h-1 rounded-full bg-zinc-500 animate-pulse [animation-delay:200ms]" />
            <span className="w-1 h-1 rounded-full bg-zinc-500 animate-pulse [animation-delay:400ms]" />
          </span>
        )}
      </header>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap"
      >
        {text || (
          <span className="text-xs text-zinc-600">
            The agent&apos;s tour description will appear here as it streams.
          </span>
        )}
      </div>
    </div>
  );
}
