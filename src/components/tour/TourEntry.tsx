'use client';

/**
 * A tour's way in: its cover image on the page, with the spots that open it.
 *
 * The viewer itself (Photo Sphere Viewer, three.js and their CSS) is split
 * into its own chunk and only fetched when a spot is clicked — or hovered,
 * which buys it a head start without costing anyone who just scrolls past.
 */
import { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import type { Tour } from '@/content/tours';

const loadOverlay = () => import('./TourOverlay');
const TourOverlay = dynamic(loadOverlay, { ssr: false });

export function TourEntry({ tour }: { tour: Tour }) {
  const [open, setOpen] = useState<string | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const prefetch = useCallback(() => void loadOverlay(), []);

  const { cover } = tour;
  const entries = tour.entries ?? [];

  return (
    <>
      <div
        className="relative w-full overflow-hidden bg-white"
        style={{ aspectRatio: `${cover.width} / ${cover.height}` }}
      >
        <Image
          src={cover.src}
          alt={cover.alt}
          fill
          sizes="(min-width: 768px) 40vw, 100vw"
          className="object-cover"
        />

        {entries.map((e) => (
          <button
            key={e.scene + e.label}
            type="button"
            onClick={() => setOpen(e.scene)}
            onPointerEnter={prefetch}
            onFocus={prefetch}
            aria-label={`${e.label} — 360°-os bejárás megnyitása`}
            className="tour-entry group absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${e.x}%`, top: `${e.y}%` }}
          >
            <span className="tour-entry__ring" aria-hidden="true" />
            <span
              className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-[10px] uppercase tracking-[0.16em] text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              aria-hidden="true"
            >
              {e.label} · 360°
            </span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => setOpen(tour.startScene)}
          onPointerEnter={prefetch}
          onFocus={prefetch}
          className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-[10px] uppercase tracking-[0.18em] text-white transition hover:bg-ink/80 sm:text-[11px]"
        >
          <span aria-hidden="true">360°</span> Bejárás
        </button>
      </div>

      {open && <TourOverlay tour={tour} startScene={open} onClose={close} />}
    </>
  );
}
