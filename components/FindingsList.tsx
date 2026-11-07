"use client";

import { STATUS_META } from "@/lib/cameras";
import type { LabCamera } from "@/lib/types";

interface FindingsListProps {
  cameras: LabCamera[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export default function FindingsList({ cameras, selectedId, onSelect }: FindingsListProps) {
  if (cameras.length === 0) {
    return (
      <p className="border border-rule bg-panel p-6 text-sm text-ink-muted">
        No entries match these filters.{" "}
        <span className="text-ink">Reset the filters to see the full index.</span>
      </p>
    );
  }

  return (
    <ol className="divide-y divide-rule border border-rule bg-panel">
      {cameras.map((cam) => {
        const selected = cam.id === selectedId;
        const meta = STATUS_META[cam.status];
        return (
          <li key={cam.id}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(cam.id)}
              className={`grid w-full grid-cols-[auto_1fr_auto] items-baseline gap-x-4 border-l-2 px-4 py-2.5 text-left transition-colors sm:grid-cols-[auto_1fr_auto_auto] ${
                selected
                  ? "border-accent bg-paper-deep"
                  : "border-transparent hover:bg-paper-deep/60"
              }`}
            >
              <span className="font-mono text-[11px] tabular-nums text-ink">
                {cam.ip}<span className="text-ink-muted">:{cam.port}</span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold leading-tight">
                  {cam.district}, {cam.city}
                </span>
                <span className="block text-[11px] text-ink-muted">{cam.device}</span>
              </span>
              <span className="hidden font-mono text-[10px] text-ink-muted sm:inline">
                {cam.indexedAt}
              </span>
              <span className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.14em] text-ink">
                <span
                  aria-hidden="true"
                  className={
                    cam.status === "open"
                      ? "mr-1.5 text-open"
                      : cam.status === "weak"
                        ? "mr-1.5 text-weak"
                        : "mr-1.5 text-secured"
                  }
                >
                  {meta.dot}
                </span>
                {meta.label}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
