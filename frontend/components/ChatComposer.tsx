"use client";

import { useRef, useState, type KeyboardEvent } from "react";

type ChatComposerProps = {
  onSend: (text: string, photo?: File) => void | Promise<void>;
  disabled: boolean;
  suggestions: string[];
  area?: string | null;
};

export function ChatComposer({
  onSend,
  disabled,
  suggestions,
  area,
}: ChatComposerProps) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleAttach(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhoto(f);
    setPhotoUrl(URL.createObjectURL(f));
    e.target.value = "";
  }

  function clearPhoto() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhoto(null);
    setPhotoUrl(null);
  }

  async function submit() {
    const t = text.trim();
    if (disabled) return;
    if (!t && !photo) return;
    const sendPhoto = photo ?? undefined;
    setText("");
    clearPhoto();
    await onSend(t, sendPhoto);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  }

  return (
    <div className="border-t border-zinc-800 bg-zinc-950/80 backdrop-blur">
      {area && !disabled && (
        <div className="px-4 pt-2.5 pb-0 text-[11px] text-zinc-500">
          The agent will use{" "}
          <span className="text-sky-300">📍 {area}</span> as the default
          location.
        </div>
      )}

      {suggestions.length > 0 && !disabled && !text && (
        <div className="flex flex-wrap gap-1.5 px-4 pt-3">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setText(s)}
              className="text-xs px-2.5 py-1 rounded-full bg-zinc-800/70 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {photoUrl && (
        <div className="px-4 pt-3">
          <div className="relative inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl}
              alt="attached"
              className="h-20 w-20 rounded-md object-cover border border-zinc-700"
            />
            <button
              type="button"
              onClick={clearPhoto}
              className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-700 hover:bg-zinc-600 text-zinc-100 text-xs flex items-center justify-center"
              aria-label="Remove photo"
            >
              ×
            </button>
          </div>
        </div>
      )}

      <div className="flex items-end gap-2 p-3">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
          className="shrink-0 h-9 w-9 rounded-md border border-zinc-700 hover:border-zinc-600 hover:bg-zinc-800 disabled:opacity-40 flex items-center justify-center text-zinc-400"
          aria-label="Attach photo"
          title="Attach a food photo"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 17.93 8.8l-8.58 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
          </svg>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleAttach}
          />
        </button>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={disabled}
          rows={1}
          placeholder={
            disabled
              ? "Thinking…"
              : photo
              ? "Add a note about the photo, or just send…"
              : "Ask for a food tour, or refine the current one…"
          }
          className="flex-1 max-h-32 resize-none rounded-md bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500 disabled:opacity-50"
        />

        <button
          type="button"
          onClick={submit}
          disabled={disabled || (!text.trim() && !photo)}
          className="shrink-0 h-9 px-4 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-600 disabled:cursor-not-allowed text-sm font-medium transition-colors"
        >
          Send
        </button>
      </div>
    </div>
  );
}
