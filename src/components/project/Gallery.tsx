'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import type { ArchImage } from '@/content/architectureProjects';
import { shouldBypassOptimizer } from '@/lib/image';

/**
 * A section's pictures: a row you drag through, and any one of them full
 * screen when it is clicked.
 *
 * The row holds each picture at its OWN proportions rather than cropping them
 * all to one box. These are renders of rooms — most of them upright, one of
 * them not — and a single ratio would either slice the tops off the tall ones
 * or strand the wide ones in bars. A common HEIGHT is enough to make a row
 * read as a row.
 *
 * Dragging is the same trick the band under the hero uses: the row is an
 * ordinary overflow-x element, so touch and trackpad scroll it natively, and
 * the pointer handlers only add mouse-dragging on top of that. The one thing
 * they have to do beyond moving it is decide, on release, whether the gesture
 * was a drag or a click — otherwise every drag that ends over a picture would
 * also open it.
 */
export function Gallery({ images }: { images: ArchImage[] }) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef({ down: false, startX: 0, startScroll: 0, moved: 0 });
  const [open, setOpen] = useState<number | null>(null);

  if (images.length === 0) return null;

  return (
    <>
      <div
        ref={row}
        onPointerDown={(e) => {
          const el = row.current;
          if (!el) return;
          drag.current = {
            down: true,
            startX: e.clientX,
            startScroll: el.scrollLeft,
            moved: 0,
          };
        }}
        onPointerMove={(e) => {
          const el = row.current;
          const d = drag.current;
          if (!el || !d.down) return;
          const dx = e.clientX - d.startX;
          d.moved = Math.max(d.moved, Math.abs(dx));
          el.scrollLeft = d.startScroll - dx;
        }}
        onPointerUp={() => {
          drag.current.down = false;
        }}
        onPointerLeave={() => {
          drag.current.down = false;
        }}
        className="flex gap-[5px] overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] cursor-grab active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
      >
        {images.map((img, i) => (
          <button
            key={img.src}
            type="button"
            // A pointer that travelled is a drag, not a click. Without this
            // the picture you let go over is the picture that opens.
            onClick={() => {
              if (drag.current.moved < 6) setOpen(i);
            }}
            aria-label={`${img.alt} — megnyitás teljes képernyőn`}
            className="group relative h-[46vh] shrink-0 overflow-hidden bg-white/[0.06] lg:h-[62vh]"
            style={{ aspectRatio: `${img.width} / ${img.height}` }}
          >
            <Image
              src={img.src}
              alt={img.alt}
              fill
              // Tallest box is 62vh; on a tall desktop screen an upright
              // render in it is around 700px across, and a wide one more.
              sizes="(min-width: 1024px) 60vh, 46vh"
              unoptimized={shouldBypassOptimizer(img.src)}
              draggable={false}
              className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
            />
          </button>
        ))}
      </div>

      <AnimatePresence>
        {open !== null && (
          <Lightbox
            images={images}
            index={open}
            onIndex={setOpen}
            onClose={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * One picture, as large as the screen will hold it.
 *
 * `object-contain` rather than cover: this is the view somebody opened in
 * order to see the whole render, so nothing in it may be cut off. It is drawn
 * into a portal on <body> so no transformed or clipping ancestor up the
 * section stack can trap it — a sticky, z-indexed page like this one has
 * several — and while it is up the page behind it is locked, so a wheel over
 * the overlay does not scroll the article underneath.
 */
function Lightbox({
  images,
  index,
  onIndex,
  onClose,
}: {
  images: ArchImage[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const closer = useRef<HTMLButtonElement>(null);

  const step = useCallback(
    (d: number) => onIndex((index + d + images.length) % images.length),
    [index, images.length, onIndex],
  );

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    // Hold the page still underneath, and keep its width: taking the
    // scrollbar away without putting its width back shifts the whole layout
    // sideways the moment this opens.
    const { overflow, paddingRight } = document.body.style;
    const bar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;
    closer.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
    };
  }, [onClose, step]);

  if (!mounted) return null;

  const img = images[index];

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={img.alt}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0 : 0.25 }}
      onClick={onClose}
      className="fixed inset-0 z-[80] grid place-items-center bg-ink/95 p-4 backdrop-blur-sm sm:p-10"
    >
      <button
        ref={closer}
        type="button"
        onClick={onClose}
        aria-label="Bezárás"
        className="absolute right-4 top-4 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-xl text-white/80 transition hover:bg-white/20 hover:text-white sm:right-8 sm:top-8"
      >
        ✕
      </button>

      {images.length > 1 && (
        <>
          <Arrow side="left" onClick={() => step(-1)} />
          <Arrow side="right" onClick={() => step(1)} />
          <p className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 text-xs uppercase tracking-[0.25em] text-white/50">
            {index + 1} / {images.length}
          </p>
        </>
      )}

      {/* The click that moves between pictures must not reach the backdrop,
          which closes on any click of its own. */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative h-full w-full"
      >
        <Image
          key={img.src}
          src={img.src}
          alt={img.alt}
          fill
          sizes="100vw"
          priority
          unoptimized={shouldBypassOptimizer(img.src)}
          className="object-contain"
        />
      </div>
    </motion.div>,
    document.body,
  );
}

function Arrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={side === 'left' ? 'Előző kép' : 'Következő kép'}
      className={`absolute top-1/2 z-10 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-2xl text-white/80 transition hover:bg-white/20 hover:text-white ${
        side === 'left' ? 'left-2 sm:left-6' : 'right-2 sm:right-6'
      }`}
    >
      {side === 'left' ? '←' : '→'}
    </button>
  );
}
