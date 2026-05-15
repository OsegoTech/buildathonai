"use client";

import { useRef, useState } from "react";
import { identifyDishFromFile, type TourRequest } from "@/lib/api";

type Preset = {
  label: string;
  dish: string;
  location: string;
  budget: number;
};

const PRESETS: Preset[] = [
  {
    label: "Nyama choma · Westlands",
    dish: "Nyama choma",
    location: "Westlands, Nairobi",
    budget: 2500,
  },
  {
    label: "Pizza · Kilimani",
    dish: "Margherita pizza",
    location: "Kilimani, Nairobi",
    budget: 3000,
  },
  {
    label: "Coffee crawl · Karen",
    dish: "Specialty coffee",
    location: "Karen, Nairobi",
    budget: 1500,
  },
  {
    label: "Street food · CBD",
    dish: "Kenyan street food",
    location: "Nairobi CBD",
    budget: 1000,
  },
];

type PhotoState =
  | { kind: "idle" }
  | { kind: "identifying" }
  | { kind: "error"; message: string };

type InputPanelProps = {
  onSubmit: (req: TourRequest) => void | Promise<void>;
  submitting: boolean;
};

export function InputPanel({ onSubmit, submitting }: InputPanelProps) {
  const [dish, setDish] = useState("");
  const [location, setLocation] = useState("Westlands, Nairobi");
  const [budget, setBudget] = useState("2500");
  const [photo, setPhoto] = useState<PhotoState>({ kind: "idle" });
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setPhoto({ kind: "identifying" });
    try {
      const d = await identifyDishFromFile(file);
      setDish(d);
      setPhoto({ kind: "idle" });
    } catch (e) {
      setPhoto({
        kind: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) void handleFile(f);
  }

  function applyPreset(p: Preset) {
    setDish(p.dish);
    setLocation(p.location);
    setBudget(String(p.budget));
  }

  function canSubmit() {
    return dish.trim().length > 0 && location.trim().length > 0 && !submitting;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit()) return;
    const budgetNum = Number.parseInt(budget, 10);
    onSubmit({
      dish: dish.trim(),
      location: location.trim(),
      budget: Number.isFinite(budgetNum) && budgetNum > 0 ? budgetNum : undefined,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full p-5 gap-5">
      <header>
        <h1 className="text-lg font-semibold tracking-tight">Food Tour Agent</h1>
        <p className="text-xs text-zinc-500 mt-0.5">
          ADK · Gemma 4 31B · Google Maps MCP
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <label className="block">
          <span className="text-xs uppercase tracking-widest text-zinc-500">
            Dish
          </span>
          <input
            type="text"
            value={dish}
            onChange={(e) => setDish(e.target.value)}
            placeholder="e.g. Nyama choma"
            className="mt-1.5 w-full rounded-md bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
          />
        </label>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`rounded-md border-2 border-dashed px-3 py-4 text-center text-xs cursor-pointer transition-colors ${
            dragOver
              ? "border-indigo-500 bg-indigo-500/5"
              : "border-zinc-700 hover:border-zinc-600"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={onFileChange}
          />
          {photo.kind === "identifying" ? (
            <span className="text-zinc-400">Identifying dish…</span>
          ) : photo.kind === "error" ? (
            <span className="text-red-400">
              Photo identification failed. {photo.message}
            </span>
          ) : (
            <span className="text-zinc-500">
              Drop a food photo here or click — we&apos;ll auto-fill the dish.
            </span>
          )}
        </div>

        <label className="block">
          <span className="text-xs uppercase tracking-widest text-zinc-500">
            Location
          </span>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Westlands, Nairobi"
            className="mt-1.5 w-full rounded-md bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
          />
        </label>

        <label className="block">
          <span className="text-xs uppercase tracking-widest text-zinc-500">
            Budget per person (KES, optional)
          </span>
          <input
            type="number"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="2500"
            className="mt-1.5 w-full rounded-md bg-zinc-800 border border-zinc-700 px-3 py-2 text-sm placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
          />
        </label>
      </div>

      <button
        type="submit"
        disabled={!canSubmit()}
        className="w-full rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-600 disabled:cursor-not-allowed px-4 py-2.5 text-sm font-medium transition-colors"
      >
        {submitting ? "Building your tour…" : "Build my food tour"}
      </button>

      <div className="mt-1">
        <div className="text-xs uppercase tracking-widest text-zinc-500 mb-2">
          Preset prompts
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              disabled={submitting}
              className="text-left text-xs px-3 py-2 rounded-md bg-zinc-800/50 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 transition-colors text-zinc-300 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {p.label}
              <span className="text-zinc-600 ml-1">· KES {p.budget}</span>
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}
