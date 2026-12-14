'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Anton, Montserrat, Poppins } from 'next/font/google';
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion';
import { services, type Service, type ServiceItem } from '@/content/services';
import { PanTrack } from '@/components/PanTrack';
import { morphSpring } from '@/lib/motion';

/** WebGL: it can't render on the server, and its three.js payload has no
 *  business in the page bundle when only one card in seventeen opens it. */
const PanoramaSphere = dynamic(
  () => import('@/components/PanoramaSphere').then((m) => m.PanoramaSphere),
  { ssr: false },
);

/** The heavy condensed grotesque of the `servicepage.jpg` reference. */
const anton = Anton({ subsets: ['latin', 'latin-ext'], weight: '400' });
/** The geometric sans the panel's description is set in. */
const geo = Poppins({ subsets: ['latin', 'latin-ext'], weight: '300' });
/** Card captions — lower case, quiet, under the artwork. */
const montserrat = Montserrat({ subsets: ['latin', 'latin-ext'], weight: ['400', '500', '700'] });

/**
 * The phone's heading stack, under the fixed top bar. Rows have fixed heights,
 * so where the stack would end for any set of docked rows is plain arithmetic.
 * The scroll handler predicts it instead of measuring the stack it is about
 * to change, which would feed back into itself and flicker at the edges.
 */
const STACK_TOP = 64;
const STACK_TITLE_H = 34;
const STACK_SUB_H = 22;
const STACK_PAD = 8;

/** What the stack shows: the categories docked so far, and how many of the
 *  last one's items have docked under it. `null` once the catalogue is past. */
type Stack = { cats: number; subs: number } | null;

/** Card fill, sampled straight out of the reference. */
const CARD = '#333333';
/** Panel fill and its image placeholders, from `servicepageopen.jpg`. The panel
 *  sits over the page at 35% so the (blurred) catalogue still reads behind it. */
const PANEL = 'rgba(35,35,35,0.35)';
const PANEL_IMG = '#4f4f4f';
const PANEL_BLUR = 15;

/** Columns for the panel's image band, by how many images the service has.
 *  Spelled out rather than built from a template so Tailwind's scanner sees
 *  every class it has to generate. */
const PANEL_IMG_COLS: Record<number, string> = {
  1: 'md:grid-cols-1',
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-3',
};

/**
 * A tap on a phone. The tile flips on to the next of the service's images and
 * a line rises into the space above its name, one every FACET_STEP_MS, the
 * lines stacking down from the top of the tile. Each flip is two halves: the
 * picture turns edge-on, is swapped, and turns back.
 */
const FACET_STEP_MS = 1500;
/** One shared empty list, so a service with no images is a stable dependency. */
const NO_IMAGES: readonly string[] = [];
const FLIP_HALF_S = 0.22;
const FACET_RISE_S = 1;
/** A facet line's type size and its pitch, as shares of the screen's width.
 *  At 3.7vw the longest of Kültéri's lines, "madártávlat / aerial shot", fits
 *  beside the tile at 3.87 — but a service is free to write longer ones, and
 *  those are measured and fitted rather than clipped. See `lane`. */
const FACET_TYPE_VW = 3.7;
const FACET_LINE_VW = 5.5;
/** The share of the row the tile takes on a phone, and the gap a facet line
 *  keeps from whatever is to its left. Both are in the markup below; they are
 *  named here because the lane has to be measured before it is drawn. */
const TILE_SHARE = 0.44;
const FACET_INSET = 12;

function cardLayoutId(serviceId: string, label: string) {
  return `service-card-${serviceId}-${label}`;
}

/**
 * One catalogue card. Stills lift and brighten on hover; a card backed by a
 * clip plays it instead, and a panorama orbits — in each of those the motion in
 * the tile *is* the hover response, so it doesn't also zoom.
 */
function ServiceCard({
  service,
  item,
  number,
  dockRef,
  phone,
  active,
  onOpen,
}: {
  service: Service;
  item: ServiceItem;
  /** Its place in its own category, as the phone layout prints it: "01". */
  number: string;
  dockRef: (el: HTMLSpanElement | null) => void;
  phone: boolean;
  /** Phone only: tapped, and running through its facets. */
  active: boolean;
  onOpen: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);

  // ── The phone's tap: flips and rising lines ──────────────────────────────
  const facets = item.facets ?? [];
  const flips = item.panelImages ?? NO_IMAGES;
  const steps = facets.length || flips.length;
  const [step, setStep] = useState(-1);
  useEffect(() => {
    if (!active || !steps) {
      setStep(-1);
      return;
    }
    // Fetched now, so no flip turns back round onto an empty tile.
    flips.forEach((src) => {
      const img = new Image();
      img.src = src;
    });
    setStep(0);
    const ids = Array.from({ length: steps - 1 }, (_, i) =>
      window.setTimeout(() => setStep(i + 1), (i + 1) * FACET_STEP_MS),
    );
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [active, steps, flips]);

  // The picture the tile should be showing, and the one it is: they differ
  // only for the length of a flip.
  const target = step >= 0 && flips.length ? flips[step % flips.length] : null;
  const [shown, setShown] = useState<string | null>(null);
  const shownRef = useRef<string | null>(null);
  const turn = useMotionValue(0);
  useEffect(() => {
    if (target === shownRef.current) return;
    let live = true;
    const first = animate(turn, 90, { duration: FLIP_HALF_S, ease: 'easeIn' });
    let second: ReturnType<typeof animate> | null = null;
    void first.then(() => {
      if (!live) return;
      shownRef.current = target;
      setShown(target);
      turn.set(-90);
      second = animate(turn, 0, { duration: FLIP_HALF_S, ease: 'easeOut' });
    });
    return () => {
      live = false;
      first.stop();
      second?.stop();
    };
  }, [target, turn]);

  // The lane the lines rise through: from the top of the tile down to the
  // top of the name, whose box is what they come up from behind.
  const rowRef = useRef<HTMLButtonElement>(null);
  const colRef = useRef<HTMLSpanElement>(null);
  const rulerRef = useRef<HTMLSpanElement>(null);
  const [lane, setLane] = useState({ bottom: 0, height: 0, line: 0, wide: false, scale: 1 });
  useEffect(() => {
    const row = rowRef.current;
    const col = colRef.current;
    if (!row || !col || !facets.length) return;
    const measure = () => {
      // How wide the longest line wants to be, at the type's own size,
      // measured off the ruler rather than guessed from a character count —
      // these are two languages in one line and the type is not monospaced.
      const ruler = rulerRef.current;
      const need = ruler
        ? Math.max(0, ...Array.from(ruler.children, (c) => (c as HTMLElement).scrollWidth))
        : 0;
      // Beside the tile is where the lines belong, and where they stay as
      // long as the longest one goes in that strip. Where it does not — a
      // service whose facets are phrases rather than single words — they take
      // the whole row instead and shrink to fit it, and the tile dims under
      // them for as long as they are up. Clipping them at the row's edge
      // would hide the end of a line, and shrinking them into the strip would
      // put six-pixel type on a phone.
      const beside = row.offsetWidth * (1 - TILE_SHARE) - FACET_INSET;
      const full = row.offsetWidth - FACET_INSET;
      const wide = need > beside;
      const scale = wide ? Math.min(1, full / Math.max(need, 1)) : 1;
      setLane({
        bottom: col.offsetHeight,
        height: row.offsetHeight - col.offsetHeight,
        line: (window.innerWidth * FACET_LINE_VW * scale) / 100,
        wide,
        scale,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    ro.observe(col);
    return () => ro.disconnect();
  }, [facets.length]);

  const play = useCallback(() => {
    const el = video.current;
    if (!el) return;
    // Autoplay policy is satisfied — the element is muted — but the promise
    // still rejects if the pointer leaves before the first frame decodes.
    void el.play().catch(() => {});
  }, []);

  const stop = useCallback(() => {
    const el = video.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
  }, []);

  return (
    <motion.button
      ref={rowRef}
      type="button"
      layoutId={phone ? undefined : cardLayoutId(service.id, item.label)}
      // Taps inside a running card are its own toggle, not a tap outside.
      {...(active ? { 'data-service-panel': true } : {})}
      aria-pressed={phone && steps ? active : undefined}
      onClick={onOpen}
      onHoverStart={item.video ? play : undefined}
      onHoverEnd={item.video ? stop : undefined}
      onFocus={item.video ? play : undefined}
      onBlur={item.video ? stop : undefined}
      whileHover={item.video || item.pan ? undefined : { scale: 1.03 }}
      whileTap={{ scale: 0.98 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      style={{ willChange: 'transform' }}
      // On a phone the row is the `services layout.jpg` reference: the tile
      // takes the left 44%, and its number and name lie across its foot.
      className="group relative block w-full text-left"
    >
      <motion.span
        style={{ backgroundColor: CARD, rotateY: turn, transformPerspective: 900 }}
        className={`relative block aspect-[1/1.43] w-[44%] overflow-hidden rounded-xl transition-[filter] duration-300 group-hover:brightness-110 sm:w-full ${
          lane.wide && step >= 0 ? 'brightness-[0.3]' : ''
        }`}
      >
        {item.pan ? (
          <PanTrack src={item.pan} />
        ) : (
          item.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.image}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )
        )}
        {item.video && (
          <video
            ref={video}
            src={item.video}
            poster={item.image}
            muted
            loop
            playsInline
            // Nothing is fetched until the pointer arrives, so seventeen cards
            // still cost one page's worth of stills.
            preload="none"
            aria-hidden
            tabIndex={-1}
            className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          />
        )}
        {shown && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shown}
            alt=""
            decoding="async"
            className="absolute inset-0 z-[1] h-full w-full object-cover"
          />
        )}
      </motion.span>
      <span
        className={`${montserrat.className} mt-2 hidden break-words text-xs lowercase leading-snug text-white/85 sm:block sm:text-sm`}
      >
        {item.label}
      </span>

      {/* Phone only: the big number in the tile's bottom-right corner, the
          name and its English line beside the tile, all on the tile's foot.
          `data-dock` is what the heading stack watches to take the row in. */}
      <span
        ref={dockRef}
        data-dock
        className={`${montserrat.className} pointer-events-none absolute inset-x-0 bottom-0 flex items-end sm:hidden`}
      >
        <span className="w-[44%] shrink-0 pb-[2.5%] pr-[2.5%] text-right text-[13.5vw] font-bold leading-[0.8] tracking-[-0.02em] text-[#bdbdbd]">
          {number}
        </span>
        <span ref={colRef} className="min-w-0 flex-1 pb-[0.3vw] pl-3">
          <span
            data-service-name
            className="block whitespace-nowrap text-[6vw] font-medium uppercase leading-[1.05] text-white"
          >
            {item.name ?? item.label}
          </span>
          {item.en && (
            <span className="mt-[0.4vw] block text-[4.2vw] lowercase leading-tight text-white/25">
              {item.en}
            </span>
          )}
        </span>
      </span>

      {/* Phone only: the facet lines. Each starts just under the lane's
          bottom edge — behind the name — and rises to its own line, the first
          to the top of the tile and each after it under the last. */}
      {facets.length > 0 && (
        <>
          {/* Off the page and never read: the same lines at their own size,
              which is the only honest way to ask how wide they want to be.
              Zero height and clipped, so it is a measurement and not a row. */}
          <span
            ref={rulerRef}
            aria-hidden
            className={`${montserrat.className} pointer-events-none invisible absolute left-0 top-0 block h-0 overflow-hidden text-[3.7vw] lowercase sm:hidden`}
          >
            {facets.map((f) => (
              <span key={f.hu} className="block whitespace-nowrap">
                {f.hu} / {f.en}
              </span>
            ))}
          </span>
          <span
            aria-hidden={!active}
            style={{
              bottom: lane.bottom,
              fontSize: `${FACET_TYPE_VW * lane.scale}vw`,
              lineHeight: `${FACET_LINE_VW * lane.scale}vw`,
            }}
            className={`${montserrat.className} pointer-events-none absolute right-0 top-0 overflow-hidden sm:hidden ${
              lane.wide ? 'left-0' : 'left-[44%]'
            }`}
          >
            <AnimatePresence>
              {facets.slice(0, step + 1).map((f, i) => (
                <motion.span
                  key={f.hu}
                  initial={{ y: lane.height - i * lane.line }}
                  animate={{ y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.3 } }}
                  transition={{ duration: FACET_RISE_S, ease: [0.22, 1, 0.36, 1] }}
                  style={{ top: `${i * FACET_LINE_VW * lane.scale}vw` }}
                  className="absolute left-3 right-0 whitespace-nowrap lowercase"
                >
                  <span className="text-white/85">{f.hu}</span>
                  <span className="text-white/35"> / {f.en}</span>
                </motion.span>
              ))}
            </AnimatePresence>
          </span>
        </>
      )}
    </motion.button>
  );
}

/**
 * The opened panel: title and copy on the left, the artwork on the right, a
 * CONTACT button bottom-right.
 *
 * It fills its category's tile block exactly — the first tile's top-left to the
 * last tile's bottom-right — and stays there, so scrolling carries it along
 * with the row it belongs to rather than pinning it to the screen.
 *
 * That box is a fixed size, which the artwork has to live inside two different
 * ways. Once the band sits beside the copy (`md` up) the images are stretched
 * to the row's height instead of their own aspect, so two of them always fit.
 * Stacked under it on a phone they keep their aspect, and there the band drops
 * an image rather than hand the visitor a scrollbar inside an already small
 * panel.
 */
function ServicePanel({
  service,
  item,
  layoutId,
}: {
  service: Service;
  item: ServiceItem;
  layoutId: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // A service with no artwork yet falls back to the reference's two plates.
  const all: (string | null)[] = item.panelImages?.length ? [...item.panelImages] : [null, null];

  // `null` is "showing everything, not yet judged". The test has to run against
  // the FULL stack: dropping an image frees the very space it looks for, so
  // re-judging the reduced layout would flip the two states back and forth.
  const [fit, setFit] = useState<number | null>(null);
  const [probe, setProbe] = useState(0);

  // The box follows the tile grid, which follows the viewport.
  useEffect(() => {
    const onResize = () => setProbe((p) => p + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useLayoutEffect(() => setFit(null), [item.label, probe]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (fit !== null || !el) return;
    // Layout heights, not visual ones — the panel is still mid-morph on the
    // first frame, and a transform moves neither of these.
    const overflows = el.scrollHeight > el.clientHeight + 1;
    setFit(overflows ? Math.max(1, all.length - 1) : all.length);
  }, [fit, all.length]);

  const slots = all.slice(0, fit ?? all.length);

  return (
    <motion.div
      ref={ref}
      data-service-panel
      layoutId={layoutId}
      transition={morphSpring}
      style={{
        background: PANEL,
        backdropFilter: `blur(${PANEL_BLUR}px)`,
        WebkitBackdropFilter: `blur(${PANEL_BLUR}px)`,
        willChange: 'transform',
      }}
      // Exactly its category's tile block, at every width. The column layout
      // is `md` and up only: below it the panel is a plain block, so the copy
      // and the images can outgrow the box and the fit test can see it.
      // `rounded-xl` is the card's own radius: the panel grows out of a tile,
      // so a corner that changed shape mid-morph would give the trick away.
      className="pointer-events-auto h-full max-h-full w-full overflow-y-auto rounded-xl p-5 md:flex md:flex-col md:p-7"
    >
      {/* Copy on the left, the artwork on the right. The image band is always
          the same width — 3.8fr against the text's 1fr, which is what the
          reference's two 1.9fr slots came to — so a service with one image or
          three still lines up with the rest. It takes all the height the
          CONTACT row leaves it, and `min-h-0` is what lets it give that height
          back to the images rather than growing the panel. */}
      <div className="grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-[1fr_3.8fr]">
        <div>
          <h3
            className={`${anton.className} text-xl uppercase leading-none tracking-[0.01em] text-white sm:text-2xl`}
          >
            {item.title ?? item.label}
          </h3>
          <p className={`${geo.className} mt-5 text-sm leading-relaxed text-white/55`}>
            {item.blurb ?? service.blurb}
          </p>
        </div>

        {item.panorama ? (
          // A 360 render takes the whole band as one drag-to-look viewer. It
          // mounts with the panel and unmounts with it, so the WebGL context
          // is short-lived. Beside the copy it takes the row's height like the
          // stills do — at 2:1 it would stand half again as tall as the tiles
          // it covers — and the wider frame simply widens the horizontal view.
          <PanoramaSphere
            src={item.panorama}
            poster={item.panoramaPoster}
            className="md:aspect-auto md:h-full md:min-h-0"
          />
        ) : (
          <div className={`grid gap-4 md:min-h-0 ${PANEL_IMG_COLS[slots.length]}`}>
            {slots.map((src, i) => (
              <span
                key={src ?? i}
                aria-hidden={!src}
                // Without artwork the slot keeps the grey plate of the
                // reference.
                style={src ? undefined : { backgroundColor: PANEL_IMG }}
                // Its own aspect while the images stack under the copy; from
                // `md` the row's height decides instead, and `object-cover`
                // takes the crop — otherwise two images at 14/11 are taller
                // than the tile row they are covering.
                className="relative block aspect-[14/11] overflow-hidden rounded-xl md:aspect-auto md:h-full md:min-h-0"
              >
                {src && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex justify-end">
        <Link
          href="/contact"
          // Glass rather than a white slab: it takes its colour from whatever
          // it is sitting over. The blur and the saturation bend that backdrop,
          // the inset highlight is the lit top edge of a thick pane, the inset
          // shadow is its far edge, and the drop shadow lifts it off the panel.
          style={{
            backdropFilter: 'blur(14px) saturate(180%)',
            WebkitBackdropFilter: 'blur(14px) saturate(180%)',
            boxShadow:
              'inset 0 1px 0 rgba(255,255,255,0.45), inset 0 -1px 0 rgba(255,255,255,0.12), 0 10px 30px rgba(0,0,0,0.35)',
          }}
          // 22% of the panel, as in the reference, so it lines up under the
          // right-hand image at any width. `rounded-3xl` is twice the card's
          // 12px corner.
          className={`${anton.className} min-w-[22%] rounded-3xl bg-white/15 px-10 py-1.5 text-center text-2xl uppercase leading-tight tracking-[0.01em] text-white ring-1 ring-inset ring-white/30 transition-colors duration-300 hover:bg-white/25 sm:text-3xl`}
        >
          Contact
        </Link>
      </div>
    </motion.div>
  );
}

export function ServicesInteractive() {
  // Which card is open, as a (category, item) pair.
  const [open, setOpen] = useState<{ serviceId: string; label: string } | null>(null);
  // The open item. Its category is the row the panel renders inside, so only
  // the item itself has to be looked up here.
  const item =
    services
      .find((s) => s.id === open?.serviceId)
      ?.items.find((i) => i.label === open?.label) ?? null;

  // A click anywhere outside the panel closes it. Clicking another card fires
  // this first and its own onClick second, so the panel simply switches.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest?.('[data-service-panel]')) setOpen(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  // Below `sm`, where each service is a row of its own.
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639.98px)');
    const sync = () => setPhone(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Each category title on a phone runs from margin to margin: measured at
  // its current size and scaled by the room it has, so a renamed category
  // still fits. Bigger screens keep the stylesheet's size.
  useEffect(() => {
    const fit = () => {
      catRefs.current.forEach((h) => {
        if (!h) return;
        h.style.fontSize = '';
        if (!phone) return;
        const room = h.clientWidth;
        const range = document.createRange();
        range.selectNodeContents(h);
        const text = range.getBoundingClientRect().width;
        if (!text || !room) return;
        h.style.fontSize = `${(parseFloat(getComputedStyle(h).fontSize) * room) / text}px`;
      });
      // A row's name stays on one line beside its tile: one that would run
      // past the screen's edge is set smaller, just enough to fit, and the
      // rest keep the full size.
      listRef.current?.querySelectorAll<HTMLElement>('[data-service-name]').forEach((n) => {
        n.style.fontSize = '';
        if (!phone) return;
        const col = n.parentElement;
        // The column's content box: its left padding is the gap to the tile.
        const room = col ? col.clientWidth - parseFloat(getComputedStyle(col).paddingLeft) : 0;
        const text = n.scrollWidth;
        if (!room || text <= room) return;
        n.style.fontSize = `${(parseFloat(getComputedStyle(n).fontSize) * room) / text}px`;
      });
    };
    fit();
    // Anton may land after the first measure; it changes the width.
    void document.fonts?.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [phone]);

  // ── The phone's heading stack ────────────────────────────────────────────
  const listRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const catRefs = useRef<(HTMLElement | null)[]>([]);
  const dockRefs = useRef<(HTMLElement | null)[][]>(services.map(() => []));
  const [stack, setStack] = useState<Stack>(null);

  useEffect(() => {
    const phone = window.matchMedia('(max-width: 639.98px)');
    let raf = 0;
    let shown: Stack = null;

    const commit = (next: Stack) => {
      if (next?.cats === shown?.cats && next?.subs === shown?.subs) return;
      shown = next;
      setStack(next);
    };

    const update = () => {
      raf = 0;
      const all = [...catRefs.current, ...dockRefs.current.flat()];
      if (!phone.matches) {
        all.forEach((el) => el && (el.style.visibility = ''));
        commit(null);
        return;
      }

      // Walk the catalogue top to bottom. Each heading or row docks once it
      // has slid up to the line where the stack, as it stands with everything
      // before it docked, ends. A new category clears the rows of the last.
      let cats = 0;
      let subs = 0;
      const line = () => STACK_TOP + STACK_PAD + cats * STACK_TITLE_H + subs * STACK_SUB_H;
      services.forEach((s, ci) => {
        const h = catRefs.current[ci];
        const inCat = !!h && h.getBoundingClientRect().top < line();
        if (inCat) {
          cats = ci + 1;
          subs = 0;
        }
        if (h) h.style.visibility = inCat ? 'hidden' : '';
        s.items.forEach((_, ii) => {
          const d = dockRefs.current[ci][ii];
          if (!d) return;
          const docked = inCat && d.getBoundingClientRect().top < line();
          if (docked) subs = ii + 1;
          d.style.visibility = docked ? 'hidden' : '';
        });
      });

      // Past the catalogue's end the stack goes with it, as a sticky header
      // leaves with its section, rather than hang over the footer.
      const end = listRef.current?.getBoundingClientRect().bottom ?? Infinity;
      const push = Math.min(0, end - (line() + STACK_PAD));
      if (stackRef.current) stackRef.current.style.transform = `translateY(${push}px)`;
      commit(cats ? { cats, subs } : null);
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    phone.addEventListener('change', schedule);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      phone.removeEventListener('change', schedule);
    };
  }, []);

  const current = stack ? services[stack.cats - 1] : null;

  return (
    <div>
      {/* Phone only. It covers the screen down to its last row, so whatever
          has scrolled up under the top bar is gone rather than showing through
          between the buttons. */}
      <div
        ref={stackRef}
        aria-hidden
        style={{ paddingTop: STACK_TOP + STACK_PAD, paddingBottom: STACK_PAD }}
        className={`fixed inset-x-0 top-0 z-50 bg-black px-5 sm:hidden ${stack ? '' : 'invisible'}`}
      >
        {services.slice(0, stack?.cats ?? 0).map((s) => (
          <p
            key={s.id}
            style={{ height: STACK_TITLE_H }}
            className={`${anton.className} truncate text-[26px] uppercase leading-[34px] tracking-[0.01em] text-white`}
          >
            {s.title}
          </p>
        ))}
        {current?.items.slice(0, stack?.subs ?? 0).map((it, i) => (
          <p
            key={it.label}
            style={{ height: STACK_SUB_H }}
            className={`${montserrat.className} flex items-center gap-2 text-[13px] uppercase leading-[22px] text-white`}
          >
            <span className="shrink-0 font-bold text-[#bdbdbd]">{String(i + 1).padStart(2, '0')}</span>
            <span className="shrink-0 font-medium">{it.name ?? it.label}</span>
            {it.en && (
              <>
                {/* As tall as the text beside it. */}
                <span aria-hidden className="h-[1.05em] w-px shrink-0 bg-white/40" />
                <span className="min-w-0 truncate lowercase text-white/35">{it.en}</span>
              </>
            )}
          </p>
        ))}
      </div>

      {/* The catalogue — four categories, each a row of cards. It stays in place
          and visible while a panel is open; the panel lies over it. */}
      <div ref={listRef} className="space-y-12 sm:space-y-14">
        {services.map((s, ci) => (
          // The id is the footer's link target; the margin keeps the heading
          // clear of the fixed top bar when one lands here.
          <section key={s.id} id={s.id} className="scroll-mt-24">
            <h2
              ref={(el) => {
                catRefs.current[ci] = el;
              }}
              // Phone: on one line, sized by the effect below to run exactly
              // from margin to margin. The fallback fits the longest title.
              className={`${anton.className} mb-3 whitespace-nowrap text-[calc((100vw-40px)/8.4)] uppercase leading-none tracking-[0.01em] text-white sm:mb-2.5 sm:whitespace-normal sm:text-3xl`}
            >
              {s.title}
            </h2>

            {/* The panel belongs to this row, so it lives here rather than at
                the root: it opens over its own category's tiles and nothing
                else, and being absolute it travels with them as the page
                scrolls instead of hanging in front of the viewport. */}
            <div className="relative">
              {/* Five across, as laid out in the reference; short rows simply
                  stop early rather than stretching to fill the width. */}
              {/* One row per service on a phone, after `services layout.jpg`. */}
              <ul className="grid grid-cols-1 gap-y-3 sm:grid-cols-3 sm:gap-x-3 sm:gap-y-6 md:grid-cols-5 md:gap-x-4">
                {s.items.map((it, ii) => (
                  <li key={it.label} className="relative">
                    {/* Keyed on the mode: Framer registers a layoutId when the
                        element mounts, so moving it from the row to the tile
                        needs a fresh mount, or the panel keeps growing out of
                        the whole row. */}
                    <ServiceCard
                      key={phone ? 'phone' : 'wide'}
                      service={s}
                      item={it}
                      number={String(ii + 1).padStart(2, '0')}
                      dockRef={(el) => {
                        dockRefs.current[ci][ii] = el;
                      }}
                      phone={phone}
                      active={phone && open?.serviceId === s.id && open.label === it.label}
                      // On a phone a tap runs the card in place, and a second
                      // tap stops it; wider screens open the panel.
                      onOpen={() =>
                        setOpen((o) =>
                          phone && o?.serviceId === s.id && o.label === it.label
                            ? null
                            : { serviceId: s.id, label: it.label },
                        )
                      }
                    />

                  </li>
                ))}
              </ul>

              {/* Click-through, so the page under it stays interactive; only
                  the panel itself takes pointer events. One <AnimatePresence>
                  per category, each always mounted — gating the presence itself
                  would unmount the panel outright and skip the morph back. */}
              <div className="pointer-events-none absolute inset-0 z-[60]">
                <AnimatePresence>
                  {!phone && open?.serviceId === s.id && item && (
                    <ServicePanel
                      key="panel"
                      service={s}
                      item={item}
                      layoutId={cardLayoutId(open.serviceId, open.label)}
                    />
                  )}
                </AnimatePresence>
              </div>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
