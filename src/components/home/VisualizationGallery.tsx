'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { vizAnimations, vizPanoramas, vizStills } from '@/content/visualization';
import { morphSpring } from '@/lib/motion';
import { MASONRY_GAP, masonryRowSpan } from '@/lib/masonry';

/** WebGL: it can't render on the server, and three.js has no business in the
 *  page bundle until a panorama is actually opened. */
const PanoramaSphere = dynamic(
  () => import('@/components/PanoramaSphere').then((m) => m.PanoramaSphere),
  { ssr: false },
);

/**
 * What a still tile is actually as wide as.
 *
 * Not a guess: the grid is two columns at every width, inside a shell that
 * stops at 1440 — so a closed tile is half of (the window, less the section's
 * padding and the panel's, less the column gap), and an open one spans the
 * lot. The old `sizes` said 30vw, which would be right for three columns and
 * was wrong by half for two: the browser dutifully fetched a 384px copy for a
 * 571px box and painted it 1.5x too big. That, and not the encoding, is what
 * made these look soft.
 *
 * Padding is px-6 + p-5 from `sm` up (88px in all) and px-4 + p-3 below it
 * (56px), and the gap between the columns is 12. Below `sm` the grid is a
 * single column, so a closed tile is already the full width there, and the
 * panel pulls out over the section's px-4 to meet the screen's edges, which
 * leaves only its own p-3: 24px.
 */
const STILL_SIZES =
  '(min-width: 1440px) 670px, (min-width: 640px) calc(50vw - 50px), calc(100vw - 24px)';
const STILL_SIZES_OPEN =
  '(min-width: 1440px) 1352px, (min-width: 640px) calc(100vw - 88px), calc(100vw - 24px)';

/**
 * Above next/image's default of 75.
 *
 * These are architectural renders — long clean gradients across a sky, fine
 * mullions, foliage — and they are already a lossy WebP before the optimizer
 * sees them. A second pass at 75 on top of the first was visible in exactly
 * those places.
 */
const STILL_QUALITY = 90;

type Filter = 'still' | 'panoramic' | 'animation';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'still', label: 'Still' },
  { id: 'panoramic', label: 'Panoramic' },
  { id: 'animation', label: 'Animation' },
];


/**
 * "01 Építészeti vizualizáció" — three sets behind one filter bar.
 *
 * Still and Panoramic share an interaction: a two-column grid where one tile at
 * a time opens across the full width, and a click anywhere outside it closes it
 * again. For a panorama that open state is also what mounts the drag-to-look
 * sphere, so only ever one WebGL context is alive no matter how many renders
 * are in the set.
 */
export function VisualizationGallery() {
  const [filter, setFilter] = useState<Filter>('still');
  const [open, setOpen] = useState<string | null>(null);

  // Switching sets closes whatever was open — its tile is gone.
  useEffect(() => setOpen(null), [filter]);

  // The row spans are computed from the column's real width, which follows the
  // container. Measured before paint, so the tiles never flash at the wrong
  // height on the way in.
  // A callback ref, not `useRef`: the grid only exists under the Still filter,
  // so the measurement has to be tied to the node arriving rather than to this
  // component mounting.
  const [gridEl, setGridEl] = useState<HTMLDivElement | null>(null);
  const [gridWidth, setGridWidth] = useState(0);
  useLayoutEffect(() => {
    if (!gridEl) return;
    const measure = () => setGridWidth(gridEl.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(gridEl);
    return () => ro.disconnect();
  }, [gridEl]);
  // One column on a phone, two from `sm` up.
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639.98px)');
    const sync = () => setPhone(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const cols = phone ? 1 : 2;
  const colWidth = gridWidth ? (gridWidth - MASONRY_GAP * (cols - 1)) / cols : 0;

  // A click anywhere outside the open tile closes it. Clicking another tile
  // fires this first and its own onClick second, so the grid simply switches.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest?.('[data-viz-open]')) setOpen(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  return (
    // On a phone the panel runs edge to edge: -mx-4 cancels the section's px-4.
    <div className="-mx-4 rounded-3xl bg-[#111111] p-3 ring-1 ring-white/10 sm:mx-0 sm:p-5">
      {/* Filter bar — the three sets, centred. */}
      <div className="relative mb-4 flex flex-wrap items-center justify-center gap-2">
        {/* On a phone the bar takes the panel's width and the three share it
            evenly, so ANIMATION is never cut off at the right edge. */}
        <div className="flex w-full overflow-hidden rounded-full bg-white/10 sm:w-auto">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`flex-1 px-2 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition-colors sm:flex-none sm:px-6 sm:tracking-widest ${
                filter === f.id ? 'bg-white text-black' : 'text-white/60 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {filter === 'still' && (
        <div
          ref={setGridEl}
          // 1px rows and no row gap: the span each tile claims is its own
          // height, so nothing is rounded up into dead space. `items-start`
          // keeps a tile from being stretched to its row, which would override
          // the aspect ratio.
          style={{ gridAutoRows: '1px', columnGap: MASONRY_GAP, rowGap: 0 }}
          className="grid grid-cols-1 items-start sm:grid-cols-2"
        >
          {vizStills.map((still) => {
            const isOpen = open === still.src;
            return (
              <motion.button
                key={still.src}
                type="button"
                layout
                {...(isOpen ? { 'data-viz-open': true } : {})}
                onClick={() => setOpen(isOpen ? null : still.src)}
                transition={morphSpring}
                aria-expanded={isOpen}
                // Its own proportions at either size, so `object-cover` never
                // has anything to crop — opening only widens the render.
                style={{
                  aspectRatio: `${still.width} / ${still.height}`,
                  gridRowEnd: `span ${masonryRowSpan(
                    still.width,
                    still.height,
                    isOpen ? gridWidth : colWidth,
                  )}`,
                  marginBottom: MASONRY_GAP,
                }}
                className={`relative block w-full overflow-hidden bg-white/[0.03] ${
                  isOpen ? 'sm:col-span-2' : ''
                }`}
              >
                <Image
                  src={still.src}
                  alt="Építészeti látványterv"
                  fill
                  sizes={isOpen ? STILL_SIZES_OPEN : STILL_SIZES}
                  quality={STILL_QUALITY}
                  className="object-cover"
                />
              </motion.button>
            );
          })}
        </div>
      )}

      {filter === 'panoramic' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {vizPanoramas.map((pano) => {
            const isOpen = open === pano.src;
            return (
              <motion.div
                key={pano.src}
                layout
                {...(isOpen ? { 'data-viz-open': true } : {})}
                transition={morphSpring}
                className={isOpen ? 'sm:col-span-2' : ''}
              >
                {isOpen ? (
                  // The sphere replaces the flat tile rather than sitting on
                  // top of it: it mounts here and nowhere else, so the context
                  // dies with the tile. Closing is the click outside — the
                  // viewer owns every drag inside its own frame.
                  <PanoramaSphere src={pano.src} poster={pano.poster} className="rounded-lg" />
                ) : (
                  <button
                    type="button"
                    onClick={() => setOpen(pano.src)}
                    aria-label="360°-os panoráma megnyitása"
                    className="relative block aspect-[2/1] w-full overflow-hidden rounded-lg bg-white/[0.03]"
                  >
                    <Image
                      src={pano.poster}
                      alt="360°-os panoráma látványterv"
                      fill
                      sizes="(min-width: 768px) 30vw, (min-width: 640px) 46vw, 100vw"
                      className="object-cover"
                    />
                    <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 text-[0.6rem] uppercase tracking-[0.3em] text-white/70">
                      360°
                    </span>
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>
      )}

      {filter === 'animation' && (
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
          {vizAnimations.map((clip) => (
            <video
              key={clip.src}
              src={clip.src}
              poster={clip.poster}
              controls
              playsInline
              // Only the poster travels until the visitor presses play.
              preload="none"
              aria-label="Építészeti animáció"
              // A landscape clip takes the whole row. Left in a column it is
              // barely half the height of the 3:4 films beside it, and the
              // cell it can't fill reads as a hole in the grid; across both
              // columns it fills its row exactly. Cropping to a common shape
              // was the alternative, and it would cut the top and bottom out
              // of every vertical film.
              className={`block h-auto w-full rounded-lg bg-white/[0.03] ${
                clip.width > clip.height ? 'md:col-span-2' : ''
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
