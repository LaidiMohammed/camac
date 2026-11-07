"use client";

import { useEffect, useRef } from "react";

interface SearchBarProps {
  query: string;
  onQuery: (value: string) => void;
  onSearchPlace: (value: string) => void;
  placeLabel: string | null;
  placeError: string | null;
  clearPlaceResult: () => void;
}

export default function SearchBar({
  query,
  onQuery,
  onSearchPlace,
  placeLabel,
  placeError,
  clearPlaceResult,
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  /* keyboard shortcut: "/" focuses search */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !/input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? "")) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex flex-col gap-1.5 border-t border-rule pt-3">
      <label htmlFor="camac-search" className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-muted">
        Search
      </label>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const q = query.trim();
          if (q) onSearchPlace(q);
        }}
        className="flex items-stretch overflow-hidden rounded-sm border border-rule-strong/60 bg-panel focus-within:border-ink"
      >
        <input
          id="camac-search"
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            clearPlaceResult();
            onQuery(e.target.value);
          }}
          placeholder="Entry, city, district, device — or a place…"
          autoComplete="off"
          aria-label="Search the index or a place"
          className="min-w-0 flex-1 bg-transparent px-3 py-2 font-mono text-[11px] text-ink outline-none placeholder:text-ink-muted/70"
        />
        <button
          type="submit"
          className="border-l border-rule px-3 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink transition-colors hover:bg-paper-deep"
        >
          Go
        </button>
      </form>
      {placeLabel && (
        <p className="font-mono text-[9px] uppercase tracking-[0.15em] text-secondary">
          Place — {placeLabel}
        </p>
      )}
      {placeError && (
        <p className="font-mono text-[9px] uppercase tracking-[0.15em] text-open">
          {placeError}
        </p>
      )}
      <p className="font-mono text-[8px] leading-snug text-ink-muted/80">
        Matches the index instantly · <kbd className="rounded-sm border border-rule px-1">/</kbd> focuses · GO geocodes the place (Nominatim © OSM)
      </p>
    </div>
  );
}
