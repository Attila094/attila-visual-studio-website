'use client';

/**
 * The full-screen 360° tour. Loaded with `next/dynamic` from <TourEntry> only
 * once somebody opens a tour, so Photo Sphere Viewer and its CSS never reach a
 * page that is merely being read.
 *
 * Built on the core viewer and its Markers plugin rather than the Virtual Tour
 * plugin: a room's variants are not separate places but one place rendered
 * several ways, and switching them must leave the camera exactly where it is.
 * `setPanorama` without a position does precisely that, and driving rooms by
 * hand keeps every hotspot a real <button> that can take keyboard focus.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Viewer } from '@photo-sphere-viewer/core';
import { MarkersPlugin, type MarkerConfig } from '@photo-sphere-viewer/markers-plugin';
import '@photo-sphere-viewer/core/index.css';
import '@photo-sphere-viewer/markers-plugin/index.css';
import { sceneImages, type Tour, type TourHotspot, type TourScene } from '@/content/tours';

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => Math.round(((r * 180) / Math.PI) * 10) / 10;
const DEFAULT_ZOOM = 25;
const IS_DEV = process.env.NODE_ENV === 'development';

/** Remembers each room's chosen variant for the rest of the visit — leaving
 *  through an arrow and coming back finds the room as it was left. */
function storageKey(tour: Tour) {
  return `tour:${tour.id}:variants`;
}
function loadVariants(tour: Tour): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey(tour)) ?? '{}');
  } catch {
    return {};
  }
}

const ARROW_SVG =
  '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M15 28.5 24 19.5l9 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SQUARE_SVG =
  '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="17" y="17" width="14" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="21" y="21" width="6" height="6" fill="currentColor"/></svg>';

/** A hotspot is a plain DOM button: the markers plugin positions it, the
 *  browser makes it focusable, and `psv--capture-event` keeps its click from
 *  being read by the viewer as the start of a drag. */
function hotspotElement(kind: TourHotspot['type'], label: string, onActivate: () => void) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `tour-hs tour-hs--${kind} psv--capture-event`;
  el.setAttribute('aria-label', label);
  el.innerHTML = `<span class="tour-hs__icon">${kind === 'navigate' ? ARROW_SVG : SQUARE_SVG}</span><span class="tour-hs__label" aria-hidden="true"></span>`;
  (el.querySelector('.tour-hs__label') as HTMLElement).textContent = label;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    onActivate();
  });
  return el;
}

export default function TourOverlay({
  tour,
  startScene,
  onClose,
}: {
  tour: Tour;
  startScene: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const viewerEl = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const viewerRef = useRef<Viewer | null>(null);
  const markersRef = useRef<MarkersPlugin | null>(null);
  const busy = useRef(false);
  const variantsRef = useRef<Record<string, number>>({});
  /** The variant squares currently on screen, to light the one that is on. */
  const squaresRef = useRef<{ el: HTMLElement; variant?: string }[]>([]);

  const [mounted, setMounted] = useState(false);
  const [sceneId, setSceneId] = useState(startScene);
  const [variantIdx, setVariantIdx] = useState(0);
  const [progress, setProgress] = useState<number | null>(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hint, setHint] = useState(true);
  const [error, setError] = useState(false);
  const [pickMode, setPickMode] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const pickModeRef = useRef(false);
  pickModeRef.current = pickMode;

  const reduce =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const sceneOf = useCallback(
    (id: string) => tour.scenes.find((s) => s.id === id) ?? tour.scenes[0],
    [tour],
  );
  const scene = sceneOf(sceneId);

  const imageOf = useCallback(
    (s: TourScene) => {
      const list = sceneImages(s);
      const i = Math.min(variantsRef.current[s.id] ?? 0, list.length - 1);
      return list[i].image;
    },
    [],
  );

  /** Lights the square whose variant is showing. */
  const paintSquares = useCallback((s: TourScene) => {
    const current = s.variants?.[variantsRef.current[s.id] ?? 0]?.id;
    for (const { el, variant } of squaresRef.current) {
      const on = !!variant && variant === current;
      el.classList.toggle('tour-hs--on', on);
      if (variant) el.setAttribute('aria-pressed', String(on));
    }
  }, []);

  // ── Variants ────────────────────────────────────────────────────────────
  const switchVariant = useCallback(
    async (s: TourScene, idx: number) => {
      const viewer = viewerRef.current;
      const list = s.variants;
      if (!viewer || !list || busy.current) return;
      const next = ((idx % list.length) + list.length) % list.length;
      if (next === (variantsRef.current[s.id] ?? 0)) return;
      busy.current = true;
      try {
        // No position and no zoom: the camera stays exactly where it is, and
        // only the render under it fades over.
        await viewer.setPanorama(list[next].image, {
          transition: reduce ? false : { speed: 450, rotation: false, effect: 'fade' },
          showLoader: false,
        });
        variantsRef.current = { ...variantsRef.current, [s.id]: next };
        sessionStorage.setItem(storageKey(tour), JSON.stringify(variantsRef.current));
        setVariantIdx(next);
        paintSquares(s);
      } finally {
        busy.current = false;
        setProgress(null);
      }
    },
    [paintSquares, reduce, tour],
  );

  // ── Markers ─────────────────────────────────────────────────────────────
  // Declared through a ref so the arrows can call `go` without the marker
  // builder and the navigation depending on each other.
  const goRef = useRef<(to: string, from?: TourHotspot) => void>(() => {});

  const markersFor = useCallback(
    (s: TourScene): MarkerConfig[] => {
      squaresRef.current = [];
      return s.hotspots.map((h, i) => {
        let label: string;
        let el: HTMLElement;
        if (h.type === 'navigate') {
          label = h.label ?? sceneOf(h.to).title;
          el = hotspotElement('navigate', label, () => goRef.current(h.to, h));
        } else {
          const target = h.variant ? s.variants?.find((v) => v.id === h.variant) : undefined;
          label = h.label
            ? `${h.label}${target ? `: ${target.label.split(': ').pop()}` : ''}`
            : target?.label ?? 'Következő anyagváltozat';
          el = hotspotElement('variant', label, () => {
            const list = s.variants ?? [];
            const cur = variantsRef.current[s.id] ?? 0;
            const targetIdx = h.variant ? list.findIndex((v) => v.id === h.variant) : -1;
            // A square on its own surface toggles that variant on and off;
            // a square without one steps through the list.
            void switchVariant(s, targetIdx < 0 ? cur + 1 : cur === targetIdx ? 0 : targetIdx);
          });
          squaresRef.current.push({ el, variant: h.variant });
        }
        return {
          id: `${s.id}-${i}`,
          element: el,
          position: { yaw: rad(h.yaw), pitch: rad(h.pitch) },
          size: { width: 56, height: 56 },
          anchor: 'center center',
        } as MarkerConfig;
      });
    },
    [sceneOf, switchVariant],
  );

  /** Fetch the rest of this room's variants, then the rooms its arrows lead
   *  to, into the viewer's cache — so a square or an arrow never waits. */
  const preloadAround = useCallback(
    (s: TourScene) => {
      const viewer = viewerRef.current;
      if (!viewer) return;
      const urls = [
        ...sceneImages(s).map((v) => v.image),
        ...s.hotspots.flatMap((h) => (h.type === 'navigate' ? [imageOf(sceneOf(h.to))] : [])),
      ];
      // One at a time, so the next room does not hold up this room's variants.
      void urls.reduce<Promise<unknown>>(
        (p, url) => p.then(() => viewer.textureLoader.preloadPanorama(url).catch(() => {})),
        Promise.resolve(),
      );
    },
    [imageOf, sceneOf],
  );

  // ── Rooms ───────────────────────────────────────────────────────────────
  const go = useCallback(
    async (to: string, from?: TourHotspot) => {
      const viewer = viewerRef.current;
      const markers = markersRef.current;
      if (!viewer || !markers || busy.current) return;
      busy.current = true;
      setMenuOpen(false);
      const target = sceneOf(to);
      try {
        markers.clearMarkers();
        // Lean in towards the arrow before the next room fades up — the
        // "zoom-fade" that reads as walking through rather than cutting.
        if (from && !reduce) {
          await viewer.animate({
            yaw: rad(from.yaw),
            pitch: rad(from.pitch),
            zoom: Math.min(100, viewer.getZoomLevel() + 30),
            speed: 650,
          });
        }
        await viewer.setPanorama(imageOf(target), {
          position: { yaw: rad(target.view.yaw), pitch: rad(target.view.pitch) },
          zoom: target.view.zoom ?? DEFAULT_ZOOM,
          transition: reduce ? false : { speed: 800, rotation: false, effect: 'fade' },
          showLoader: false,
        });
        markers.setMarkers(markersFor(target));
        setSceneId(target.id);
        setVariantIdx(variantsRef.current[target.id] ?? 0);
        paintSquares(target);
        preloadAround(target);
      } finally {
        busy.current = false;
        setProgress(null);
      }
    },
    [imageOf, markersFor, paintSquares, preloadAround, reduce, sceneOf],
  );
  goRef.current = (to, from) => void go(to, from);

  // ── The viewer itself ───────────────────────────────────────────────────
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted || !viewerEl.current) return;
    variantsRef.current = loadVariants(tour);
    const first = sceneOf(startScene);
    setVariantIdx(variantsRef.current[first.id] ?? 0);

    const viewer = new Viewer({
      container: viewerEl.current,
      panorama: imageOf(first),
      defaultYaw: rad(first.view.yaw),
      defaultPitch: rad(first.view.pitch),
      defaultZoomLvl: first.view.zoom ?? DEFAULT_ZOOM,
      minFov: 30,
      maxFov: 100,
      navbar: false,
      loadingTxt: '',
      keyboard: 'always',
      mousewheelCtrlKey: false,
      touchmoveTwoFingers: false,
      canvasBackground: '#0a0a0a',
      plugins: [[MarkersPlugin, { markers: [] }]],
    });
    viewerRef.current = viewer;
    const markers = viewer.getPlugin(MarkersPlugin) as MarkersPlugin;
    markersRef.current = markers;

    viewer.addEventListener('load-progress', (e) => setProgress(e.progress < 100 ? e.progress : null));
    viewer.addEventListener('panorama-loaded', () => setProgress(null));
    viewer.addEventListener('panorama-error', () => setError(true));
    viewer.addEventListener(
      'ready',
      () => {
        markers.setMarkers(markersFor(first));
        paintSquares(first);
        setProgress(null);
        preloadAround(first);
      },
      { once: true },
    );
    // The hint goes the first time anybody actually looks around.
    viewer.addEventListener('position-updated', () => setHint(false), { once: true });
    viewer.addEventListener('click', (e) => {
      if (!IS_DEV || !pickModeRef.current) return;
      const text = `yaw: ${deg(e.data.yaw)}, pitch: ${deg(e.data.pitch)}`;
      // eslint-disable-next-line no-console
      console.log(`[tour] ${text}`);
      void navigator.clipboard?.writeText(text).catch(() => {});
      setPicked(text);
    });

    return () => {
      viewer.destroy();
      viewerRef.current = null;
      markersRef.current = null;
    };
    // The viewer is built once per opening; scene changes go through `go`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // ── Dialog behaviour: Esc, focus trap, page held still ──────────────────
  useEffect(() => {
    if (!mounted) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (menuOpenRef.current) setMenuOpen(false);
        else onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (!focusables.length) return;
      const firstEl = focusables[0];
      const lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === firstEl || !dialogRef.current.contains(document.activeElement))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && (document.activeElement === lastEl || !dialogRef.current.contains(document.activeElement))) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    window.addEventListener('keydown', onKey);

    const { overflow, paddingRight } = document.body.style;
    const bar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (bar > 0) document.body.style.paddingRight = `${bar}px`;

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
      opener?.focus?.({ preventScroll: true });
    };
  }, [mounted]);

  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  if (!mounted) return null;

  const variants = scene.variants;
  const current = variants?.[variantIdx];

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${tour.title} — 360°-os bejárás`}
      className="tour-overlay fixed inset-0 z-[90] h-[100dvh] w-screen bg-ink text-white"
    >
      <div ref={viewerEl} className="tour-viewer absolute inset-0" />

      {/* Top bar: where you are, and the way out. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[95] flex items-start justify-between gap-4 bg-gradient-to-b from-black/60 to-transparent p-4 sm:p-6">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.25em] text-white/55">{tour.title}</p>
          <h2 className="mt-1 truncate text-sm uppercase tracking-[0.18em] text-white sm:text-base" aria-live="polite">
            {scene.title}
          </h2>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          {IS_DEV && (
            <button
              type="button"
              onClick={() => {
                setPickMode((v) => !v);
                setPicked(null);
              }}
              aria-pressed={pickMode}
              className={`h-11 rounded-full px-4 text-[10px] uppercase tracking-[0.18em] transition ${
                pickMode ? 'bg-white text-ink' : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              Koordináták
            </button>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Bejárás bezárása"
            className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-xl text-white/80 backdrop-blur-md transition hover:bg-white/20 hover:text-white"
          >
            ✕
          </button>
        </div>
      </div>

      {IS_DEV && pickMode && (
        <p className="absolute left-1/2 top-24 z-[95] -translate-x-1/2 rounded-full bg-white px-4 py-2 font-mono text-xs text-ink">
          {picked ? `${picked} — kimásolva` : 'Kattints egy pontra a yaw/pitch kiírásához'}
        </p>
      )}

      {/* Loading: a hairline that fills, over the room's own thumbnail. */}
      {progress !== null && !error && (
        <div className="pointer-events-none absolute inset-0 z-[93] grid place-items-center" role="status" aria-live="polite">
          {progress === 0 && sceneImages(scene)[variantIdx]?.thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={sceneImages(scene)[variantIdx].thumb}
              alt=""
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl"
            />
          )}
          <div className="relative w-40 text-center">
            <p className="text-[10px] uppercase tracking-[0.25em] text-white/70">
              Betöltés {Math.round(progress)}%
            </p>
            <div className="mt-3 h-px w-full bg-white/20">
              <div className="h-px bg-white transition-[width] duration-200" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>
      )}

      {error && (
        <p className="absolute inset-0 z-[93] grid place-items-center text-xs uppercase tracking-[0.2em] text-white/60">
          A panoráma nem tölthető be.
        </p>
      )}

      {/* Bottom: the variant label and its menu, and a first-time hint. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[95] flex flex-col items-center gap-3 bg-gradient-to-t from-black/60 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6">
        {hint && progress === null && (
          <p className="text-[10px] uppercase tracking-[0.25em] text-white/60">
            Húzd a körbenézéshez
          </p>
        )}
        {variants && current && (
          <div className="pointer-events-auto relative">
            {menuOpen && (
              <ul
                id="tour-variant-menu"
                className="absolute bottom-full left-1/2 mb-3 flex max-w-[92vw] -translate-x-1/2 gap-2 overflow-x-auto rounded-2xl bg-black/50 p-2 backdrop-blur-md"
              >
                {variants.map((v, i) => (
                  <li key={v.id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        void switchVariant(scene, i);
                      }}
                      aria-pressed={i === variantIdx}
                      className={`group block w-28 rounded-xl p-1 text-left transition sm:w-36 ${
                        i === variantIdx ? 'bg-white/20' : 'hover:bg-white/10'
                      }`}
                    >
                      {v.thumb && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={v.thumb} alt="" className="aspect-[2/1] w-full rounded-lg object-cover" />
                      )}
                      <span className="mt-1.5 block truncate px-1 text-[10px] uppercase tracking-[0.14em] text-white/85">
                        {v.label}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center rounded-full bg-white/10 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => void switchVariant(scene, variantIdx - 1)}
                aria-label="Előző anyagváltozat"
                className="grid h-9 w-9 place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-controls="tour-variant-menu"
                className="min-w-[11rem] rounded-full px-3 py-2 text-[10px] uppercase tracking-[0.18em] text-white transition hover:bg-white/15 sm:text-[11px]"
              >
                <span aria-live="polite">{current.label}</span>{' '}
                <span className="text-white/50">
                  {variantIdx + 1}/{variants.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void switchVariant(scene, variantIdx + 1)}
                aria-label="Következő anyagváltozat"
                className="grid h-9 w-9 place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                ›
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
