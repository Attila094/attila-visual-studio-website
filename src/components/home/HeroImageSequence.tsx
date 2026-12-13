'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Bebas_Neue } from 'next/font/google';
import { motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion';
import { heroSequenceImages, type HeroSequenceImage } from '@/content/heroSequence';
import { mainTiles } from '@/content/mainTiles';
import {
  captionColor,
  captionGroups,
  captionLines,
  linesBefore,
} from '@/content/sequenceCaptions';
import {
  arrivingForWork,
  logoDockEnd,
  navMemory,
  selectedTile,
  sequenceFloor,
  sequenceMemory,
  sequenceShift,
  workArrival,
} from '@/lib/heroSequenceState';
import { WORK_ANCHOR } from '@/lib/anchors';
import { useHeldViewportHeight } from '@/lib/useHeldViewportHeight';
import { isZoomed, layoutVh, layoutVw } from '@/lib/viewport';
import {
  captionArrivals,
  captionSpans,
  clipWindow,
  PHASES,
  SWAP_AT,
} from '@/lib/sequenceTiming';
import { SequenceCaptions } from './SequenceCaptions';

const bebas = Bebas_Neue({ subsets: ['latin', 'latin-ext'], weight: '400' });
/** Bebas ships a single weight, so the captions' bold has to be inline:
 *  next/font's own class carries `font-weight: 400` at the same specificity and
 *  beats a `font-bold` utility. The probe carries it too — synthetic bold
 *  strokes the glyphs outward, so measuring the regular face would size the
 *  type off a line narrower than the one actually drawn. */
const CAPTION_WEIGHT = 700;

/* ================================================================
   Scroll-driven hero image sequence.

   The bouncing ball becomes a rounded image that grows to fill the stage —
   centred on the page. As each image reaches full size its caption is revealed
   across the page, and STAYS, receding as the scroll moves on and the next one
   lands beneath it, so the titles build into a list. When the fifth image
   starts to shrink, all five fly to the exact rects laid out by <MainTiles> —
   brightening back to full on the way — and on arrival they BECOME the tiles:
   each settles to 95%, takes its title, and turns into a button that opens its
   projects gallery. The caption stack dissolves over that same flight, since
   the tiles carry those titles now.

   Where a finished image goes depends on the screen. On a wide one it shrinks
   to 15% and parks in a row to the left of the big image, tops flush. On a
   phone there is no gutter to park in, so it keeps its full width instead and
   loses only its height, becoming a 5:1 strip in a pile under the logo — which
   is the shape the tiles themselves take there, so the pile is a preview of
   what the sequence resolves into.

   NOTHING HERE IS ON A CLOCK. Progress is MAPPED from the scroll position, not
   integrated from deltas and not played out over time, so the sequence scrubs
   cleanly in both directions: scrolling up runs it backwards, scrolling down
   picks it up from exactly where it left off, and the page is never pinned or
   driven. Every position, every opacity and every flip is a pure function of
   that one number. The single exception is a caption's reveal, a one-shot
   animation that plays the first time its line is reached; it is latched in
   <SequenceCaptions> so scrolling back and forth cannot replay it.
   ================================================================ */

/** Ball size in px — must match BallMenu's BALL so the handoff is invisible. */
const BALL = 16;
/** Gap under the logo, and clearance above the viewport bottom. */
const LOGO_GAP = 28;
const BOTTOM_MARGIN = 40;
/** Side clearance, and the gap between the big image and its thumbnail. */
const SIDE_MARGIN = 24;
const THUMB_GAP = 16;
/** Slot aspect (w / h) — 3:4 portrait, same as a MainTile. */
const ASPECT = 3 / 4;
/** Scale of an incoming image while it waits beside the big one. */
const THUMB = 0.18;
/** Size a finished image shrinks to and parks at, as a fraction of full size. */
const PARKED = 0.15;
/** Gap between two parked images — and between the newest one and the big
 *  image it sits beside, so the row reads as one evenly spaced strip. */
const ROW_ITEM_GAP = 10;
/** Corner radius (px) at each stage. Kept in px so corners stay circular. */
const RADIUS = 34;
const PARKED_RADIUS = 8;
const TILE_RADIUS = 16; // matches MainTiles' rounded-2xl
/** Below this width the phone layout applies. Matches Tailwind's `sm`. */
export const MOBILE_MAX = 640;
/** On a phone the corners come in to 40% of their radius — 34px of rounding
 *  reads as a squircle at that scale. */
const MOBILE_RADIUS_SCALE = 0.4;
/** On a phone the pile's strips sit this far apart, and the big image keeps
 *  this much clearance from the screen edge. */
const MOBILE_ROW_GAP = ROW_ITEM_GAP / 2;
const MOBILE_SIDE_MARGIN = 12;
/** Where the fixed chrome ends — the nav pills and the docked logo both finish
 *  at 55px. A phone's sequence lands with the tile column's top edge here. */
const HEADER_H = 56;
/**
 * A phone caption's type size, as a share of the big image's width.
 *
 * Raised from 2.5 when the captions became Bebas. It is meant to sit clear of
 * the screen ceiling below and let that one decide — but Bebas is condensed, so
 * the same line asks for a good deal less width than it did in Montserrat, the
 * ceiling rose above this figure, and this became the binding one instead. The
 * longest line went from filling 96% of a phone to 81%.
 */
const CAPTION_SIZE = 0.065 * 3.5;
/**
 * …under a ceiling: no line may take more than this much of the screen's
 * width. The ceiling is what actually decides the size on a phone — the size
 * above is deliberately set clear of it — so this number IS the type size, and
 * the longest line is what the whole set is measured from, so they all share
 * one size rather than each finding its own and reading as a jumble.
 *
 * 96% leaves the longest line about seven pixels of air at each edge on a 375px
 * screen, which is as close to the edges as type can go and still look placed
 * rather than trapped.
 */
const CAPTION_SCREEN_FILL = 0.96;
/** The longest caption there is: what the ceiling above is measured against. */
const LONGEST_CAPTION = captionLines.reduce((a, b) => (b.length > a.length ? b : a));
/** The size the hidden probe is set at; the measurement is divided back out of
 *  it, so only its precision matters. */
const CAPTION_PROBE_PX = 100;
/** …and the line box that size sets, as a multiple of it. */
const CAPTION_LINE = 1.15;
/**
 * Scroll runway, in viewport heights.
 *
 * This is what decides how much scrolling the whole sequence gets: the tiles
 * sit below it, and the sequence ends where they are. So it is the other half
 * of any change to the timeline's proportions — the timeline says how the
 * scroll is DIVIDED, this says how much there is to divide.
 *
 * 3.9 rather than 3 because the caption reveals were doubled. Doubling them in
 * `sequenceTiming` alone would have been a doubling on paper only: with the
 * runway fixed, a longer reveal is a bigger share of the same scroll, and the
 * grow, the swaps and the film would all have sped up by 18% to pay for it.
 * Growing the runway by the same ratio the timeline's total did (130/106)
 * leaves every one of those beats exactly the length it was, in pixels, and
 * gives the reveals a true 2x.
 *
 * 4.38 for the same reason again, when FOTOGRÁFIA and GRAFIKA were given
 * double reveals of their own: the total went 130 → 146, and 3.9 × 146/130 is
 * this. `end` is not quite proportional to the runway — the hero above it is a
 * fixed viewport either way — so this was checked by measuring rather than
 * trusted: every untouched line still takes the same 270px it did.
 */
export const RUNWAY_VH = 4.38;
/** Progress at which the first image takes over from the bouncing ball. */
const BALL_HANDOFF = 0.005;

/** Whether this is the first time the sequence has mounted in this document —
 *  which is to say, whether the page was just loaded rather than navigated back
 *  to. See the scroll-to-top effect below. */
let firstMount = true;

/**
 * How much of the scroll a phone's landing may fall short by and still count as
 * arrived.
 *
 * The sequence finishes on an exact scroll position, and the glide below aims
 * at it — but a smooth scroll settles where the browser's own animation leaves
 * it, which is routinely a fraction of a pixel short. Without this the five
 * pictures sit in their tiles, lit and titled, with pointer events still
 * switched off: the reported "sometimes the tiles don't open". Small enough
 * that the flight is 99.7% done inside it, so nothing visibly snaps.
 */
const LANDING_SLACK = 8;

/** How far a thumb must travel before its direction is taken as meant. */
const TOUCH_SLOP = 4;


/** Once landed, each image settles from 100% to 95% of its tile. */
const FINAL_SCALE = 0.95;

/**
 * What a phone's landed tile looks like: the photograph held back to a little
 * over a third and taken just off focus, so the five read as a soft ground for
 * their titles rather than five competing pictures.
 *
 * Only the PICTURE is softened. The title sits outside it and stays crisp at
 * full strength, which is the whole point of putting it behind glass.
 */
const MOBILE_TILE_OPACITY = 0.4;
const MOBILE_TILE_BLUR_PX = 3;
/**
 * …and how much the softened picture is scaled up underneath. A blur samples
 * past the element's own edge, where there is nothing, so an unscaled one fades
 * out at all four sides and the tile loses its corners. 5% of the shortest tile
 * a phone produces is comfortably more than the radius above, which is all the
 * overscan has to beat — any more than that is crop thrown away for nothing.
 */
const MOBILE_TILE_OVERSCAN = 1.1;
/** Selection, once the images are tiles: picked grows 5%, the rest shrink 5%. */
const SELECTED_SCALE = 1.05;
const UNSELECTED_SCALE = 0.95;

const N = heroSequenceImages.length; // 5

/** Phase boundaries — shared with the captions, which arrive on them. */
const P = PHASES;
/** Where each image gives way — see `@/lib/sequenceTiming`, which lays the
 *  whole timeline out from how long each beat needs. */
const SWAP = SWAP_AT;
/** The fifth image's shrink is the flight to the tiles, so the last swap is
 *  where every image sets off for its place in the row. */
const FINAL_START = SWAP[N - 1];
/**
 * Where the phone's self-scroll re-arms: the moment the last image reaches full
 * size, one beat before it gives way. The glide fires on the way DOWN past
 * FINAL_START and can only be loaded again by coming back up past this, so it
 * happens once per pass — never twice on one scroll, and never at all on a
 * reload or a WORK link that arrives already past it.
 */
const AUTOSCROLL_REARM = P[N];
/**
 * Where a two-faced slot turns over: the moment its group's second caption
 * arrives, so the picture changes with the word. Read from progress rather than
 * signalled by the captions, now that both are functions of the same scroll.
 * `null` for a slot with only one line and nothing to turn to.
 */
const FLIP_AT: (number | null)[] = captionGroups.map((group, i) =>
  group.length > 1 ? captionArrivals[linesBefore(i) + 1] : null,
);
/** What a finished image dims to once it has shrunk — it is a marker of where
 *  the sequence has been, not something to look at. Full again by the time it
 *  lands on its tile. */
const PARKED_OPACITY = 0.1;
/** …and what its caption dims to, once it has travelled down with it. Set
 *  higher than the picture's: a word at a tenth is unreadable where a
 *  photograph at a tenth is merely faint. */
const PARKED_TEXT_OPACITY = 0.2;
/** How long a two-faced slot takes to turn over. */
const FLIP_MS = 900;

/**
 * The clip's frame rate, and the grid every seek is snapped to.
 *
 * A property of the FILE, which no media API will tell us — the encode is
 * 15fps, all-short-GOP, so this has to be kept in step with it by hand. Snapping
 * to the grid is what stops the work: a scroll fires many times per frame of
 * film, and every request that lands on a time the clip has no separate picture
 * for is a decode asked for and thrown away.
 */
const CLIP_FPS = 15;
/**
 * How long a seek is given before another may be issued over the top of it.
 *
 * `seeked` is not guaranteed to arrive — a phone that drops the decoder, a
 * seek coalesced away — and without this the clip would freeze on whatever
 * frame the lost seek was carrying, for good.
 */
const SEEK_WATCHDOG_MS = 400;

/**
 * A silent clip standing in for a still, scrubbed by the scroll.
 *
 * It never plays. Seeking to a position the scroll chooses means the picture
 * runs forwards as you go down and backwards as you come back up, which is what
 * everything else on this stage does, and `play()` and seeking at the same time
 * only fight each other.
 *
 * Two things make that smooth, and both of them are easy to get wrong:
 *
 * ONE SEEK AT A TIME. A scroll fires far faster than a decoder can answer, so
 * asking on every change builds a queue of seeks to frames nobody will ever see
 * and the picture falls behind the page by however long the queue is. Instead
 * the newest request is remembered and only ONE is ever in flight; when it
 * lands, the clip goes straight to wherever the scroll has got to by then. The
 * picture can be a frame late but never a queue late.
 *
 * AND THE FILE HAS TO BE SEEKABLE. This is most of it, and no amount of code
 * here substitutes: seeking to a time means decoding forward from the keyframe
 * before it, so a clip with one keyframe at the front costs up to 191 frames of
 * decoding to show ONE — which is jank on a desktop and, on a phone's decoder,
 * a picture that simply never arrives. The clip is encoded with a keyframe every
 * three frames, so a seek now costs three at worst.
 */
function SlotVideo({
  src,
  poster,
  alt,
  scrub,
}: {
  src: string;
  poster?: string;
  alt: string;
  /** How far through the clip the scroll has come, 0→1, or null while the slot
   *  is not showing it. */
  scrub: MotionValue<number> | null;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !scrub) return;
    el.pause();

    // A phone will not paint a frame from a video it has never played, however
    // much of it has been fetched — which is why the clip was simply absent
    // there while working on a desktop. One muted, inline play immediately
    // undone is enough to bring the decoder up; it needs no gesture precisely
    // because it is muted and inline. Rejection is fine and expected on any
    // browser that disagrees: the clip is silent and nothing depends on it
    // having run.
    let gone = false;
    const started = el.play();
    if (started && typeof started.then === 'function') {
      started.then(() => { if (!gone) el.pause(); }).catch(() => {});
    }

    /** Where the scroll wants the clip, snapped to the frame grid. */
    let target = -1;
    /** …and what the element was last actually asked for. */
    let asked = -1;
    /** When the seek in flight was issued; 0 when idle. */
    let issued = 0;

    const pump = () => {
      if (target < 0 || asked === target) return;
      if (issued && performance.now() - issued < SEEK_WATCHDOG_MS) return;
      asked = target;
      issued = performance.now();
      // Plainly, not `fastSeek`: that lands on the nearest keyframe, which
      // would quantise the picture to 41 stops across the whole clip. Exact
      // seeking is what the short GOP bought, and it costs three frames.
      el.currentTime = asked;
    };

    const request = (t: number) => {
      const d = el.duration;
      if (!Number.isFinite(d) || d <= 0) return;
      const next =
        Math.round(Math.min(0.999, Math.max(0, t)) * d * CLIP_FPS) / CLIP_FPS;
      if (next === target) return;
      target = next;
      pump();
    };

    const onSeeked = () => {
      issued = 0;
      pump();
    };
    // The duration is unknown until metadata lands, so the first request is
    // dropped; ask again once there is something to measure against.
    const onReady = () => {
      target = -1;
      asked = -1;
      request(scrub.get());
    };

    request(scrub.get());
    const stop = scrub.on('change', request);
    el.addEventListener('seeked', onSeeked);
    el.addEventListener('loadedmetadata', onReady);
    el.addEventListener('loadeddata', onReady);
    return () => {
      gone = true;
      stop();
      el.removeEventListener('seeked', onSeeked);
      el.removeEventListener('loadedmetadata', onReady);
      el.removeEventListener('loadeddata', onReady);
    };
  }, [scrub]);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      playsInline
      preload="auto"
      disableRemotePlayback
      aria-label={alt}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/** One face of a slot: a still, or a silent clip scrubbed in its place. */
function SlotFace({
  src,
  poster,
  alt,
  scrub = null,
}: {
  src: string;
  poster?: string;
  alt: string;
  /** Only meaningful for a clip: where the scroll has reached within it. */
  scrub?: MotionValue<number> | null;
}) {
  if (/\.mp4$/i.test(src)) {
    return <SlotVideo src={src} poster={poster} alt={alt} scrub={scrub} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="eager"
      decoding="async"
      draggable={false}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/** Smoothstep — takes the linear scroll edge off every interpolation. */
const ease = (v: number) => v * v * (3 - 2 * v);
/** Whether the visitor has asked for less movement. The one scroll this page
 *  performs on its own still has to happen — it is what makes the tiles
 *  reachable — but it arrives instead of travelling. */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
/** Progress `p` mapped to 0→1 across the window [a, b], clamped. */
const seg = (p: number, a: number, b: number) =>
  Math.min(1, Math.max(0, (p - a) / (b - a)));

interface Rect {
  top: number;
  left: number;
  w: number;
  h: number;
  r: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpRect = (a: Rect, b: Rect, t: number): Rect => ({
  top: lerp(a.top, b.top, t),
  left: lerp(a.left, b.left, t),
  w: lerp(a.w, b.w, t),
  h: lerp(a.h, b.h, t),
  r: lerp(a.r, b.r, t),
});

interface Geometry {
  ball: Rect;
  slot: Rect;
  thumb: Rect;
  tiles: Rect[];
  /** Size, rounding and spacing of a parked image — a small 3:4 thumbnail in
   *  the row on a wide screen, a full-width 5:1 strip in the pile on a phone. */
  parked: { w: number; h: number; r: number; gap: number };
  /** True on a phone: finished images lie down in a pile instead of parking in
   *  a row beside the big image. */
  piled: boolean;
  /** Top of the first strip in that pile; it grows downwards from here. */
  pileTop: number;
  /** Type size for the phone captions. Fixed at the size the caption had over the
   *  big image: it MOVES with its picture, it does not shrink with it. */
  captionSize: number;
  /** The height everything here was measured against — held, so a phone sliding
   *  its chrome cannot shift a caption that is centred against it. */
  vh: number;
}

const emptyRect = (): Rect => ({ top: 0, left: 0, w: 0, h: 0, r: 0 });

/**
 * Where image `i` sits in the parked row once `kc` images have parked.
 *
 * The row is anchored to the big image's LEFT EDGE and grows leftward: the
 * newest arrival always lands in the slot beside it, top edges level, its
 * top-right corner against the big image's top-left — and everything already
 * parked has shuffled one slot further left. `kc` is fractional while an image
 * is on its way down, which is what makes that shuffle animate.
 */
function parkedRect(i: number, kc: number, g: Geometry): Rect {
  const { w, h, r, gap } = g.parked;
  if (g.piled) {
    // The pile does not shuffle: image i always owns row i, so the strips read
    // top to bottom in the order the tiles will, and each one lands in a place
    // that was empty and waiting rather than shoving its neighbours along.
    // `kc` is therefore unused here — nothing depends on how many have arrived.
    // A hairline between rows and nothing else: the five together are meant to
    // fill the screen, so there is no room to reserve for the captions and
    // they ride over the strip above instead.
    return { top: g.pileTop + i * (h + gap), left: g.slot.left, w, h, r };
  }
  const fromRight = kc - 1 - i;
  const right = g.slot.left - gap - fromRight * (w + gap);
  return { top: g.slot.top, left: right - w, w, h, r };
}

/** How many images have parked at progress `p` — fractional exactly while one
 *  is shrinking, so the row shuffles in step with it. */
function parkedCount(p: number): number {
  for (let j = 0; j < N - 1; j += 1) {
    if (p < P[j + 2]) return j + ease(seg(p, SWAP[j], P[j + 2]));
  }
  return N - 1;
}

/**
 * The rect an image occupies at progress `p`:
 *   waiting → slot → the row beside the big image → its tile
 * The last image skips the row: its shrink IS the final flight.
 */
function rectFor(i: number, p: number, g: Geometry): Rect {
  // Growing takes over exactly where the image before it gave way, so the two
  // movements are one exchange rather than a dissolve with a gap in it.
  const growStart = i === 0 ? P[0] : SWAP[i - 1];
  const growEnd = P[i + 1];
  const shrinkStart = SWAP[i];
  const shrinkEnd = P[i + 2];
  const isLast = i === N - 1;

  const waiting = i === 0 ? g.ball : g.thumb;
  const tile = g.tiles[i] ?? g.slot;

  if (p <= growStart) return waiting;
  if (p < growEnd) return lerpRect(waiting, g.slot, ease(seg(p, growStart, growEnd)));
  if (p < shrinkStart) return g.slot;

  if (isLast) return lerpRect(g.slot, tile, ease(seg(p, shrinkStart, shrinkEnd)));
  // Shrinks into the slot beside the big image (kc = i + 1 → rightmost)…
  if (p < shrinkEnd) {
    return lerpRect(g.slot, parkedRect(i, i + 1, g), ease(seg(p, shrinkStart, shrinkEnd)));
  }
  // …then slides one slot left each time a later image joins the row.
  if (p < FINAL_START) return parkedRect(i, parkedCount(p), g);
  return lerpRect(parkedRect(i, N - 1, g), tile, ease(seg(p, FINAL_START, 1)));
}

/**
 * A phone's caption: the lines belonging to ONE image, standing above it.
 *
 * On a wide screen the captions are a single stack set across the big image
 * (<SequenceCaptions>), because there is room for seven lines at once. A phone
 * has no such room, so each caption instead belongs to its picture and travels
 * with it — full strength above the big image in the middle of the page, then
 * down to the pile with it, dimmed, still standing over it.
 *
 * Positioned from the same `rectFor` the image itself uses, so the two cannot
 * come apart: the caption is bottom-anchored to the image's top edge, which
 * means a pair grows upwards and a single line sits just above the picture
 * either way.
 */
function PiledCaption({
  index,
  progress,
  geoTick,
  geo,
  captionPx,
}: {
  index: number;
  progress: MotionValue<number>;
  geoTick: MotionValue<number>;
  geo: React.MutableRefObject<Geometry>;
  /** The caption type size in px, published by the geometry loop. */
  captionPx: number;
}) {
  const lines = captionGroups[index] ?? [];
  const base = linesBefore(index);

  /** How far the picture has gone from full size to parked: 0 while it is up,
   *  1 once it has lain down. The caption dims across the same window, so word
   *  and picture settle together. */
  const travel = (p: number) => ease(seg(p, SWAP[index], P[index + 2]));

  /**
   * The caption has two homes and travels between them as its picture lies
   * down.
   *
   * While the picture is EXPANDED it stands UNDER it — centred across the
   * screen, and centred again in the band between the picture's bottom edge and
   * the foot of the window, so it reads as a caption set beneath the photograph
   * rather than crowding it. Once the picture has PARKED the caption sits on
   * it, centred in the strip, which is the only place left for it once the five
   * strips share the screen with nothing between them.
   */
  const left = useTransform([progress, geoTick], ([p]: number[]) =>
    lerp(0, rectFor(index, p, geo.current).left, travel(p)),
  );
  const width = useTransform([progress, geoTick], ([p]: number[]) =>
    lerp(layoutVw(), rectFor(index, p, geo.current).w, travel(p)),
  );
  const top = useTransform([progress, geoTick], ([p]: number[]) => {
    const g = geo.current;
    const blockH = lines.length * g.captionSize * CAPTION_LINE;
    const rect = rectFor(index, p, g);
    const foot = rect.top + rect.h;
    const inGap = foot + Math.max(0, g.vh - foot - blockH) / 2;
    const onStrip = rect.top + (rect.h - blockH) / 2;
    return lerp(inGap, onStrip, travel(p));
  });
  /**
   * Full strength while the picture is up, settling back as it shrinks away —
   * and then gone entirely over the flight to the tiles.
   *
   * The second part is not a refinement. A caption that only settles to a fifth
   * STAYS at a fifth, and the strip it is sitting on becomes a tile: all five
   * words ended up laid over the finished tile row, faintly, on top of the
   * titles those tiles carry. So the whole set leaves across exactly the stretch
   * the last picture takes to fly home, and by the moment the tiles are the
   * tiles there is nothing of the sequence left on top of them.
   */
  const opacity = useTransform(
    progress,
    (p) => lerp(1, PARKED_TEXT_OPACITY, travel(p)) * (1 - seg(p, FINAL_START, 1)),
  );

  return (
    <motion.div
      aria-hidden
      style={{ top, left, width, opacity }}
      className="pointer-events-none absolute flex flex-col items-center"
    >
      {lines.map((line, j) => (
        <PiledCaptionLine
          key={line}
          text={line}
          row={base + j}
          progress={progress}
          fontSize={captionPx}
        />
      ))}
    </motion.div>
  );
}

/** One of those lines, uncovered by the scroll rather than by a clock. */
function PiledCaptionLine({
  text,
  row,
  progress,
  fontSize,
}: {
  text: string;
  row: number;
  progress: MotionValue<number>;
  /** px. A number, not a motion value — see <HeroImageSequence>'s `captionPx`. */
  fontSize: number;
}) {
  const clipPath = useTransform(progress, (p) => {
    // Its OWN span, not a shared one: the word over the film is uncovered
    // across the film's whole length, every other line across one reveal.
    const t = seg(p, captionArrivals[row], captionArrivals[row] + captionSpans[row]);
    return `inset(0 ${(1 - t) * 100}% 0 0)`;
  });
  return (
    <motion.p
      style={{
        fontSize,
        clipPath,
        fontWeight: CAPTION_WEIGHT,
        color: captionColor(text),
        lineHeight: CAPTION_LINE,
      }}
      className={`${bebas.className} m-0 whitespace-nowrap text-center uppercase tracking-[0.02em]`}
    >
      {text}
    </motion.p>
  );
}

export function HeroImageSequence() {
  const progress = useMotionValue(0);
  const geoTick = useMotionValue(0);
  const geo = useRef<Geometry>({
    ball: emptyRect(),
    slot: emptyRect(),
    thumb: emptyRect(),
    tiles: [],
    parked: { w: 0, h: 0, r: PARKED_RADIUS, gap: ROW_ITEM_GAP },
    piled: false,
    pileTop: 0,
    captionSize: 0,
    vh: 0,
  });

  // The big image's live rect, published so the caption stack can be set across
  // it and sized to it without re-rendering React.
  const bigTop = useMotionValue(0);
  const bigLeft = useMotionValue(0);
  const bigW = useMotionValue(0);
  const bigH = useMotionValue(0);
  /**
   * The phone caption's type size, in px — a plain number, deliberately.
   *
   * It was a motion value, and that silently did not work: only its first value
   * ever reached the DOM. Every other value on this stage is a `useTransform`
   * created in the component that renders it, and those update fine — the
   * clip-path on the very same paragraph is redrawn every frame. A motion value
   * handed DOWN as a prop and written from the scroll loop is not registered
   * the same way, so the type stayed pinned at whatever the first geometry pass
   * produced: 33.3px, measured before the logo had docked and while the stage
   * was still a third of its final height, instead of 37.9px.
   *
   * State costs a render, which is why it is thresholded — but it settles
   * before the first caption is due and then never moves again.
   */
  const [captionPx, setCaptionPx] = useState(0);

  // How wide the longest caption actually sets, in ems of its own size.
  // Measured, not estimated: a per-character constant is a guess about metrics
  // only the browser knows, and getting it wrong here either runs the type off
  // the screen or leaves it needlessly small. Re-read once the webfont has
  // loaded, since the first measurement is of the fallback face.
  const capEm = useRef(LONGEST_CAPTION.length * 0.68);
  const capProbe = useRef<HTMLSpanElement>(null);
  /** Bumped when the probe reads differently, to ask the geometry for a pass. */
  const [fontTick, setFontTick] = useState(0);
  useLayoutEffect(() => {
    const el = capProbe.current;
    if (!el) return;
    const w = el.getBoundingClientRect().width;
    if (w > 0) capEm.current = w / CAPTION_PROBE_PX;
    // …and once more when the webfont has settled, to cover a page nobody has
    // scrolled yet. The geometry re-reads the probe on every pass (see below),
    // but a pass only happens on a scroll or a resize, and a font arriving is
    // neither — so this asks for one.
    document.fonts?.ready.then(() => setFontTick((t) => t + 1)).catch(() => {});
  }, []);
  // True the moment the fifth image reaches its tile — from here the five are
  // the tiles, and clickable.
  const [landed, setLanded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedId(selectedTile.get());
    return selectedTile.on('change', (v) => setSelectedId(v as string | null));
  }, []);

  /**
   * A reload starts at the logo, with the sequence unplayed.
   *
   * It has to be made to. The sequence runs once and the landing is then a
   * floor, so a browser restoring the scroll to where it left off would drop
   * the visitor straight onto the tiles, latch the sequence on the first frame,
   * and leave the hero on the far side of a floor they cannot cross — the
   * sequence would never be seen again on that URL.
   *
   * Only on a fresh document. `firstMount` is module state, so a soft
   * navigation back to the home page keeps whatever scroll Next restores and
   * does not drag the visitor through the whole sequence a second time just to
   * reach the tiles they came back to.
   */
  useEffect(() => {
    // Manual for as long as this page is mounted, and handed back on the way
    // out: it is a property of the session's history, not of this component,
    // and leaving it switched off would quietly stop every OTHER page of the
    // site restoring its scroll on reload too.
    const had = 'scrollRestoration' in history ? history.scrollRestoration : null;
    if (had !== null) history.scrollRestoration = 'manual';

    // The jump to the top is only for a document that has just loaded. A soft
    // navigation back to the home page keeps whatever scroll Next restores,
    // rather than dragging the visitor through the whole sequence again to
    // reach the tiles they came back to.
    //
    // Arriving for the work (a WORK link, or a load of `/#munkak`) is the
    // other way in: no sequence at all. Marked as played, it lands on its
    // first frame with the runway already gone, and the page is then put on
    // the tiles (see `workArrival` in `update`). A step back through history
    // to that URL is neither — it keeps the scroll it left.
    const work = arrivingForWork();
    navMemory.pop = false;
    if (work) {
      sequenceMemory.played = true;
      workArrival.pending = true;
    }
    if (firstMount) {
      firstMount = false;
      if (!work) window.scrollTo(0, 0);
    }

    return () => {
      if (had !== null) history.scrollRestoration = had;
    };
  }, []);

  // Last frame's answers, kept only so React is told when one of them actually
  // changes — the scroll itself is read every frame and drives the motion
  // values directly, without a render.
  const run = useRef({
    eff: 0,
    landed: false,
    piled: false,
    autoScroll: false,
    blur: 0,
    /**
     * The sequence runs once.
     *
     * Up to the landing the scroll drives it both ways, so a visitor can back
     * up a little and watch a beat again. The moment the fifth picture is home
     * and the five ARE the tiles, this is set and never cleared: progress
     * stays at 1 for the life of the page, and scrolling back up past the tile
     * row leaves the tiles standing instead of taking them apart again.
     *
     * It replaced a brake. The landing used to be held for a third of a second
     * when it was reached from below, to stop a fling tearing back through the
     * sequence before you had registered the tiles were there. With nothing
     * left to run backwards into, a hold on the way up would only be a wall.
     */
    done: false,
    /** The scroll the sequence ended on; 0 until it has, and again once the
     *  runway above it has been removed (see `sequenceShift`). */
    floor: 0,
    /** The spent runway has been taken out of the page. */
    collapsed: false,
    /** How much was taken out, once it has been. */
    shift: 0,
    /** Last published caption type size, so a render is asked for only when it
     *  has actually moved. */
    cap: 0,
  });
  // Which caption arrangement is in force — one stack across the big image, or
  // one caption per picture travelling with it. Mirrors the same measurement
  // the geometry makes, so the two can never disagree about it.
  const [piled, setPiled] = useState(false);
  // How far a phone's landed tile is blurred, in px. Zero everywhere else,
  // which is also what says "don't soften these at all". React state rather
  // than a motion value because it changes on a resize and at no other time,
  // and because it is a plain CSS transition rather than a scrubbed one.
  const [tileBlur, setTileBlur] = useState(0);

  // The height everything here is measured against, held still while a phone
  // slides its chrome. Mirrored into a ref so the rAF loop below reads the
  // current value without having to re-subscribe its listeners.
  const heldVh = useHeldViewportHeight();
  const heldVhRef = useRef(heldVh);
  /** The runway; given a negative margin once it is spent (`collapseRunway`). */
  const runwayRef = useRef<HTMLDivElement>(null);
  // Leaving the home page: other pages have no runway to make up for, and a
  // real top of the page again (rubber band, pull-to-refresh). Mounted again
  // over a runway already taken out (React runs effects twice in development),
  // the shift is put back: the collapse itself does not run a second time.
  useEffect(() => {
    const s = run.current;
    if (s.collapsed) {
      sequenceShift.set(s.shift);
      document.documentElement.style.overscrollBehaviorY = 'none';
    }
    return () => {
      sequenceShift.set(0);
      document.documentElement.style.overscrollBehaviorY = '';
    };
  }, []);
  heldVhRef.current = heldVh;

  useEffect(() => {
    let raf = 0;

    const update = () => {
      raf = 0;
      // Pinched in, the page is being LOOKED at, not scrolled: on iOS the
      // scroll position reported while zoomed is where the loupe sits inside
      // the page, so a pass here would advance the sequence from a number
      // that has nothing to do with the document — and, worse, could read it
      // as finished and latch the landing for good. Everything holds exactly
      // as it was until the fingers come off, and the resize that ends the
      // zoom brings the next pass.
      if (isZoomed()) return;
      // The LAYOUT viewport. `innerWidth` is the visual one on iOS, so a pinch
      // used to rebuild this whole geometry for a screen 230px wide.
      const vw = layoutVw();
      // Held, not read fresh: every pixel the phone's bar takes would otherwise
      // re-lay-out the sequence mid-scroll — the big image resizing and the
      // parked row shuffling under your thumb.
      const vh = heldVhRef.current || layoutVh();

      // --- Geometry --------------------------------------------------------
      const logo = document.querySelector<HTMLElement>('[data-hero-logo]');
      const logoBottom = logo ? logo.getBoundingClientRect().bottom : vh * 0.58;

      const topMin = Math.max(16, logoBottom + LOGO_GAP);
      const band = Math.max(120, vh - BOTTOM_MARGIN - topMin);

      let slotH = band;
      let slotW = slotH * ASPECT;

      // The big image is centred on the page, so both gutters are the same
      // (vw - slotW)/2 — and two things have to live in them. Right: the
      // incoming thumbnail. Left: the parked row, which at its widest holds
      // N-1 images (the fifth never parks, it flies straight to its tile) plus
      // the gaps between them and the one against the big image.
      // Both limits are solved for slotW in closed form.
      const maxWThumb = (vw / 2 - SIDE_MARGIN - THUMB_GAP) / (0.5 + THUMB);
      const rowGaps = (N - 1) * ROW_ITEM_GAP;
      const maxWRow =
        (vw - 2 * SIDE_MARGIN - 2 * rowGaps) / (1 + 2 * (N - 1) * PARKED);
      const maxW = Math.max(120, Math.min(maxWThumb, maxWRow));
      if (slotW > maxW) {
        slotW = maxW;
        slotH = slotW / ASPECT;
      }

      const mobile = vw < MOBILE_MAX;
      let parkedW = slotW * PARKED;
      let parkedGap = ROW_ITEM_GAP;
      let radius = RADIUS;
      if (mobile) {
        radius = RADIUS * MOBILE_RADIUS_SCALE;
        parkedGap = MOBILE_ROW_GAP;
        // As large as the screen allows: the width, or the band if the 3:4 of
        // it would be taller. No room is set aside for the pile any more — the
        // big image grows in the MIDDLE of the page and the pile forms at the
        // top, so the two are laid out independently.
        slotW = Math.max(120, Math.min(vw - 2 * MOBILE_SIDE_MARGIN, band * ASPECT));
        slotH = slotW / ASPECT;
        // Full width, and only the height given up.
        parkedW = slotW;
      }
      // Phone captions, sized against the longest line there is — re-read from
      // the probe HERE, every pass, rather than measured once and trusted.
      //
      // Once was wrong. The first measurement is of the fallback face, which is
      // materially wider than the real one — and wider still now the captions
      // are Bebas, which is condensed — and neither a `document.fonts.ready`
      // nor a ResizeObserver on the probe reliably brought the second
      // measurement back, so the type spent the life of the page small. This
      // cannot go stale: it is one rect read on an element that is already
      // ours, on a pass that was happening anyway.
      const probeW = capProbe.current?.getBoundingClientRect().width ?? 0;
      if (probeW > 0) capEm.current = probeW / CAPTION_PROBE_PX;
      const captionSize = mobile
        ? Math.min(slotW * CAPTION_SIZE, (vw * CAPTION_SCREEN_FILL) / capEm.current)
        : 0;
      if (Math.abs(captionSize - run.current.cap) > 0.5) {
        run.current.cap = captionSize;
        setCaptionPx(captionSize);
      }

      // A phone's five strips share the whole band between them — the pile
      // fills the screen from under the header to where the footer starts,
      // with only a hairline between one strip and the next. Their height is
      // therefore whatever is left over divided five ways, not a ratio of
      // their width: the screen decides it, not the picture.
      // Nothing is reserved above the strips any more: a caption ends up ON
      // its own picture rather than over the one above, so the five share the
      // whole band between them with only a hairline in between.
      const parkedH = mobile
        ? Math.max(24, (band - (N - 1) * parkedGap) / N)
        : parkedW / ASPECT;

      // Centred in what is left below the logo — on a phone that is the middle
      // of the page, which is where the image grows to and shrinks back from.
      // On a wide screen it does the same job of stopping a width clamp from
      // leaving the image hanging off the top of a tall band of dead space.
      const top = topMin + Math.max(0, (band - slotH) / 2);
      const slot: Rect = { top, left: (vw - slotW) / 2, w: slotW, h: slotH, r: radius };
      bigTop.set(slot.top);
      bigLeft.set(slot.left);
      bigW.set(slot.w);
      bigH.set(slot.h);

      const tw = slotW * THUMB;
      const th = slotH * THUMB;
      const thumb: Rect = {
        top: top + slotH - th,
        left: slot.left + slotW + THUMB_GAP,
        w: tw,
        h: th,
        r: radius * THUMB,
      };

      // The parked row needs no precomputation — it is derived from `slot`,
      // which it hangs off the left edge of (see parkedRect).
      const tileEls = document.querySelectorAll<HTMLElement>('[data-main-tile]');
      const tiles: Rect[] = Array.from(tileEls).map((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, left: r.left, w: r.width, h: r.height, r: TILE_RADIUS };
      });

      geo.current = {
        ball: { top: vh - 56 - BALL / 2, left: vw / 2 - BALL / 2, w: BALL, h: BALL, r: BALL / 2 },
        slot,
        thumb,
        tiles,
        parked: {
          w: parkedW,
          h: parkedH,
          r: mobile ? PARKED_RADIUS * MOBILE_RADIUS_SCALE : PARKED_RADIUS,
          gap: parkedGap,
        },
        piled: mobile,
        pileTop: topMin,
        captionSize,
        vh,
      };

      // --- Progress, with holds -------------------------------------------
      // The sequence must finish while the tiles are on screen, so progress
      // ends where they are — which also leaves the page a couple of hundred
      // pixels of scroll to spare, so the landing can never be stranded just
      // short of the bottom.
      let end = RUNWAY_VH * vh;
      if (tiles.length) {
        const tileDocTop = window.scrollY + tiles[0].top;
        end = Math.max(vh * 0.5, tileDocTop - vh * 0.5);

        if (mobile) {
          // A phone's five tiles are one column a whole screen tall, so half a
          // screen of clearance put the landing halfway down them: the bottom
          // two arrived below the fold — lit, titled, clickable and invisible.
          // The landing is the column FRAMED instead, its top edge just under
          // the fixed chrome, so all five are on the screen at the moment the
          // sequence ends.
          end = Math.max(vh * 0.5, tileDocTop - HEADER_H);
        } else {
          // Where <MainLayout> gives the tile row a screen-tall band to sit in
          // the middle of, the landing is simply that band filling the screen:
          // stop on its top edge and the arrangement it lays out — header,
          // equal air, tiles, equal air, footer — is what the sequence resolves
          // into.
          //
          // Only when the band is CLOSED. A band with a gallery open is a whole
          // screen tall too, and for a reason that has nothing to do with
          // centring — so measuring the height alone moved the finish line the
          // instant a tile was tapped, which un-landed the tiles and closed the
          // gallery again a few frames later.
          const bandEl = document.getElementById(WORK_ANCHOR);
          const bandRect =
            bandEl?.dataset.tileBand === 'closed' ? bandEl.getBoundingClientRect() : null;
          if (bandRect && bandRect.height >= vh - 1) {
            end = Math.max(vh * 0.5, window.scrollY + bandRect.top);
          }
        }
      }

      const s = run.current;
      if (mobile !== s.piled) {
        s.piled = mobile;
        setPiled(mobile);
      }
      const blur = mobile && tiles.length ? MOBILE_TILE_BLUR_PX : 0;
      if (blur !== s.blur) {
        s.blur = blur;
        setTileBlur(blur);
      }

      // Progress IS the scroll position, and nothing else. Because it is a pure
      // function of `y`, scrolling up walks the images backwards and scrolling
      // down resumes from precisely the same frame — no accumulated error
      // either way, no state to get out of step, and no moment at which the
      // page is doing something the hand on the wheel did not ask for.
      const y = window.scrollY;

      // --- Progress, latched at the landing --------------------------------
      // Before the tiles are home the scroll drives this both ways, which is
      // what lets a visitor back up a little and watch a beat again. After, it
      // does not: `done` is set once and never cleared, so scrolling back up
      // leaves the tiles standing instead of running the whole sequence in
      // reverse. See `done` on the run ref.
      // Back on a page whose sequence has already played (a soft navigation
      // back to it): straight to the tiles, with the runway removed at once.
      // The scroll the browser restores was taken on the collapsed page, so
      // it is left exactly as it is.
      if (!s.done && sequenceMemory.played && tiles.length) {
        s.done = true;
        s.eff = 1;
        s.floor = end;
        collapseRunway(false);
        // Come for the work: the tiles are the top of the shortened page.
        // Again a frame later, after Next has scrolled to the anchor it was
        // given — which it may do either side of this.
        if (workArrival.pending) {
          workArrival.pending = false;
          window.scrollTo(0, 0);
          requestAnimationFrame(() => window.scrollTo(0, 0));
        }
      }
      if (!s.done) {
        s.eff = Math.min(1, Math.max(0, y / end));
        // …with the last few pixels of it called finished. See LANDING_SLACK: a
        // smooth scroll stops where the browser leaves it, and a landing a
        // fraction of a pixel short is a landing with nothing clickable on it.
        if (end - y <= LANDING_SLACK) s.eff = 1;
        if (s.eff >= 1) {
          s.done = true;
          // Everything above the landing is spent from here — a hero that
          // cannot be re-entered and four screens of empty runway. The landing
          // becomes the bottom of the page's travel; see the clamp in
          // `onScroll`.
          s.floor = end;
          sequenceFloor.set(end);
          sequenceMemory.played = true;
          // The floor holds the page until it has come to rest; then the
          // runway is removed altogether (see `collapseRunway`).
          armFloorGuards();
          scheduleCollapse();
        }
      }

      progress.set(s.eff);
      geoTick.set(geoTick.get() + 1);

      // --- The phone's last beat scrolls itself ----------------------------
      // The tile column fills the screen on a phone, and the sequence's own
      // pile sits higher up the page than the column does — so at the moment
      // the last picture starts to shrink, the visitor is watching five images
      // set off for a place they cannot see. From here the page finishes the
      // journey itself.
      //
      // It is not a jump past anything. Progress IS the scroll, so this glide
      // plays the last beat out exactly as a thumb would: the pictures fly, the
      // titles come up, and it stops on the frame the sequence ends on. A hand
      // on the screen interrupts it, as it interrupts any smooth scroll.
      //
      // `!s.done`, and not merely `mobile`: with progress latched at 1 the
      // glide's own test — past the last swap, and short of the landing — is
      // true at EVERY scroll position above the tiles. A visitor scrolling back
      // up was pulled straight back down onto the landing by it. Once the
      // sequence has played there is nothing left for it to finish.
      if (mobile && !s.done) {
        if (s.eff < AUTOSCROLL_REARM) s.autoScroll = true;
        else if (s.autoScroll && s.eff >= FINAL_START && y < end - LANDING_SLACK) {
          s.autoScroll = false;
          window.scrollTo({ top: end, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
        }
      } else {
        s.autoScroll = false;
      }

      // The images become tiles once the fifth is actually home, and stay
      // tiles: with progress latched there is no way back off the end.
      const home = s.eff >= 1;
      if (home !== s.landed) {
        s.landed = home;
        setLanded(home);
        // Nothing else happens here. A phone used to be scrolled to bring the
        // tile grid into view at this moment, from back when the tiles stacked
        // three rows deep and landed half off-screen. They fill the screen on
        // their own now, so that scroll had nothing left to correct — it just
        // carried the page past the landing and let it snap back, which read as
        // the whole page lurching down and the tiles jumping into place.
      }

    };

    const onScroll = () => {
      // Held on the landing, in the scroll event itself rather than in the
      // frame below it: correcting a frame later lets the void paint once
      // before it is taken away, which reads as a flinch. Setting the scroll
      // here fires another scroll event, which finds itself already at the
      // floor and falls through — so there is no loop.
      //
      // This is the backstop now, for the scrolls nobody is holding: an anchor
      // jump, a keyboard, a restored position. A thumb or a trackpad is turned
      // away at the gesture instead, before any of this — see below.
      const s = run.current;
      // …but only while this page is still the page. React tears a removed
      // tree's passive effects down AFTER the incoming route has scrolled
      // itself to the top, so this listener outlives the home page by a beat —
      // long enough to catch the router's scroll-to-top and haul the new page
      // straight back down to a floor that means nothing on it. That is what
      // used to land a project page near its own foot instead of at the top.
      // Asking whether our own DOM is still in the document settles it without
      // betting on the order React runs its teardowns in.
      if (!capProbe.current?.isConnected) return;
      // The floor means the document's scroll, and while the page is pinched
      // in that is not what `scrollY` is: panning around a zoomed page would
      // be hauled back by a clamp aimed at a position the reader is not at.
      if (isZoomed()) return;
      // Every scroll pushes the removal of the runway back: it waits for the
      // page to be still.
      if (s.done && !s.collapsed) scheduleCollapse();
      if (s.done && s.floor > 0 && window.scrollY < s.floor) {
        // A touch scroll that got past the gesture guard — one already under
        // way when it reached the floor, or the momentum of a flick from lower
        // down — is still running on the compositor, and would carry the page
        // up again every frame for this to pull back down: the shake. Stop
        // the scroll itself, not just its position, then put the page back
        // once.
        if (touching || Date.now() - lastTouchEnd < 1500) freezeScroll();
        window.scrollTo(0, s.floor);
        return;
      }
      if (!raf) raf = requestAnimationFrame(update);
    };

    /**
     * The floor, held at the gesture instead of at the scroll.
     *
     * The clamp above is the backstop, and on a wheel click or an anchor jump
     * it is all that is needed: those move the page once and it is put back
     * once. A thumb is not like that. A flick hands the scroll to the
     * compositor, which keeps running it frame after frame on its own thread
     * while `scroll` events arrive on ours late and in arrears — so the clamp
     * spent a whole fling yanking the page down a frame after the fling had
     * pulled it up, and the tiles shook for as long as the momentum lasted.
     * Worse on a phone, where pulling down also slides the browser's own
     * chrome in and the snap-back fought that too.
     *
     * So the pull is refused before a scroll exists to correct. A touchmove
     * that would take the page above the floor is cancelled outright: no
     * scroll, therefore no momentum, therefore nothing to fight. The page
     * simply does not move, which is what the floor meant all along.
     *
     * The direction is decided once per gesture, on the first movement worth
     * reading, and only for a drag that is more vertical than horizontal — a
     * sideways drag belongs to whatever row is under the thumb, and a gesture
     * let through stays let through, so reversing out of a wall never leaves
     * the page stuck against it.
     */
    let guarded = false;
    let startY = 0;
    let startX = 0;
    let lastY = 0;
    let touching = false;
    let lastTouchEnd = 0;
    /** null until this gesture's direction is known; then: are we holding it? */
    let holding: boolean | null = null;

    const atFloor = () => {
      const s = run.current;
      return s.done && s.floor > 0 && window.scrollY <= s.floor + 1;
    };

    /**
     * Stop a touch scroll dead. A scroll the page cannot cancel any more (it
     * started before the floor was reached) or the momentum of a flick both
     * run on the compositor; `scrollTo` only moves the page back under them,
     * one frame late, every frame. Taking the root's ability to scroll away
     * ends that scroll in every mobile browser. It comes back when the finger
     * lifts — a gesture can't be resumed anyway — and a fling, which has no
     * finger, gets it back a few frames later, after its momentum is gone.
     */
    let frozen = false;
    let thawTimer = 0;
    const root = document.documentElement;
    const thaw = () => {
      window.clearTimeout(thawTimer);
      if (!frozen) return;
      frozen = false;
      root.style.overflow = '';
    };
    const freezeScroll = () => {
      if (!frozen) {
        frozen = true;
        root.style.overflow = 'hidden';
      }
      window.clearTimeout(thawTimer);
      if (!touching) thawTimer = window.setTimeout(thaw, 120);
    };

    /**
     * Take the spent runway out of the page.
     *
     * Everything above the landing — the hero and four screens of runway — is
     * pulled up out of reach by a negative margin on the runway, and the page
     * is scrolled up by exactly as much in the same task, before anything is
     * painted: nothing on screen moves, but the top of the page is now just
     * above the tiles. There is nothing left to scroll into, so nothing to
     * refuse and nothing to shake; the floor and its guards stand down.
     *
     * Only once the page is at rest — no finger down, no scroll for a moment,
     * no pinch-zoom — because a scroll still running (a flick's momentum on
     * iOS above all) would carry on from where it was, not from where the page
     * was moved to. `adjustScroll` is false when coming back to the page,
     * where the restored scroll already belongs to the collapsed page.
     */
    let collapseTimer = 0;
    const collapseRunway = (adjustScroll: boolean) => {
      const s = run.current;
      const runway = runwayRef.current;
      if (s.collapsed || !runway || s.floor <= 0) return;
      const shift = s.floor;
      s.collapsed = true;
      s.shift = shift;
      runway.style.marginTop = `${-shift}px`;
      if (adjustScroll) window.scrollTo(0, Math.max(0, window.scrollY - shift));
      s.floor = 0;
      sequenceFloor.set(0);
      sequenceShift.set(shift);
      // The top of the page is a real top now: no rubber band to pull the
      // tiles down into, and no pull-to-refresh to replay the sequence.
      root.style.overscrollBehaviorY = 'none';
      disarmFloorGuards();
    };
    const scheduleCollapse = () => {
      window.clearTimeout(collapseTimer);
      collapseTimer = window.setTimeout(() => {
        if (touching || isZoomed()) {
          scheduleCollapse();
          return;
        }
        collapseRunway(true);
      }, 200);
    };

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      touching = true;
      startY = t.clientY;
      startX = t.clientX;
      lastY = t.clientY;
      holding = null;
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length) return;
      touching = false;
      lastTouchEnd = Date.now();
      if (frozen) thawTimer = window.setTimeout(thaw, 120);
      if (run.current.done && !run.current.collapsed) scheduleCollapse();
    };

    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      const stepDown = t ? t.clientY - lastY : 0;
      if (t) lastY = t.clientY;
      // Two fingers are a pinch, not a pull: reading the first of them as a
      // drag upwards would cancel the zoom itself, since this handler's whole
      // job is to refuse the gesture. A zoom already underway is let alone for
      // the same reason.
      if (e.touches.length > 1 || isZoomed()) {
        holding = false;
        return;
      }
      if (!t) return;
      // A finger moving the content down while the page sits on the floor is
      // refused at every step, not only once its direction has been settled:
      // the few pixels it took to settle it used to be enough for the browser
      // to start the scroll, and a scroll under way can no longer be
      // cancelled. Likewise a gesture that began elsewhere and turns back
      // into the floor. (Once the browser has the scroll, `cancelable` is
      // false and the clamp in `onScroll` stops it instead.)
      if (stepDown > 0 && atFloor() && e.cancelable) {
        e.preventDefault();
        return;
      }
      if (holding === false) return;
      const dy = t.clientY - startY;
      if (holding === null) {
        const dx = t.clientX - startX;
        if (Math.abs(dy) < TOUCH_SLOP) return;
        // Pulling the content DOWN is asking to go UP the page.
        holding = dy > 0 && Math.abs(dy) > Math.abs(dx) && atFloor();
        if (!holding) return;
      }
      // Still at the floor? A gesture that began there can be carried on past
      // it by a `scrollTo` elsewhere; let go rather than freeze the page.
      if (!atFloor()) {
        holding = false;
        return;
      }
      if (e.cancelable) e.preventDefault();
    };

    // The same for a trackpad, which flings exactly as a thumb does and shook
    // in exactly the same way. A mouse wheel turns this into the wall it
    // already was, one click at a time.
    const onWheel = (e: WheelEvent) => {
      // ctrl+wheel is the desktop pinch — that gesture is the browser's zoom,
      // never ours to refuse.
      if (e.ctrlKey || isZoomed()) return;
      if (e.deltaY < 0 && atFloor()) e.preventDefault();
    };

    /**
     * Only from the landing on, and never before.
     *
     * A non-passive `touchmove` or `wheel` listener tells the browser the main
     * thread may cancel the scroll, so it can no longer run that scroll on the
     * compositor alone — the whole page scrolls through our thread for as long
     * as one is attached. The sequence is the one stretch where that would be
     * felt, and the floor does not exist yet while it plays. So they go on at
     * the moment the floor appears, and the sequence itself is scrolled with
     * nothing of ours in the way.
     */
    const armFloorGuards = () => {
      if (guarded) return;
      guarded = true;
      window.addEventListener('touchstart', onTouchStart, { passive: true });
      window.addEventListener('touchend', onTouchEnd, { passive: true });
      window.addEventListener('touchcancel', onTouchEnd, { passive: true });
      // Not passive: cancelling the gesture is the whole point.
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('wheel', onWheel, { passive: false });
    };
    const disarmFloorGuards = () => {
      if (!guarded) return;
      guarded = false;
      touching = false;
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('wheel', onWheel);
      thaw();
    };
    // Landed but not yet collapsed (the effect re-ran in between): hold the
    // floor again until the page is still.
    if (run.current.done && !run.current.collapsed) {
      armFloorGuards();
      scheduleCollapse();
    }

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', update);
    // The end of a zoom, named outright. iOS does fire a window resize when a
    // pinch lets go, but Android does not — nothing there changes except the
    // visual viewport — and a page that held still for the zoom has to be
    // told when it is over.
    window.visualViewport?.addEventListener('resize', onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', onScroll);
      window.clearTimeout(collapseTimer);
      disarmFloorGuards();
    };
  }, [progress, geoTick, bigTop, bigLeft, bigW, bigH, fontTick]);

  return (
    <>
      {/* Scroll runway — gives the sequence its length, and three quarters of
          the page's height with it. Pinned to the held viewport in px once
          mounted, so a phone sliding its chrome cannot change how long the page
          is; `svh` covers the first paint, before there is a measurement. */}
      <div
        ref={runwayRef}
        aria-hidden
        className="relative"
        style={{ height: heldVh ? `${RUNWAY_VH * heldVh}px` : `${RUNWAY_VH * 100}svh` }}
      />

      {/* Off-screen, at a known size, in the same face and tracking as the
          captions: what their size is solved against. */}
      <span
        ref={capProbe}
        aria-hidden
        style={{
          position: 'fixed',
          left: -99999,
          top: 0,
          fontSize: CAPTION_PROBE_PX,
          fontWeight: CAPTION_WEIGHT,
        }}
        className={`${bebas.className} whitespace-nowrap uppercase tracking-[0.02em]`}
      >
        {LONGEST_CAPTION}
      </span>

      {/* Fixed stage. pointer-events-none so it never blocks the page — each
          image opts back in for itself once it has landed and become a tile. */}
      <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
        {heroSequenceImages.map((img, i) => (
          <SequenceImage
            key={img.label}
            image={img}
            tile={mainTiles[i]}
            index={i}
            progress={progress}
            geoTick={geoTick}
            geo={geo}
            landed={landed}
            selectedId={selectedId}
            softenPx={tileBlur}
          />
        ))}

        {/* A phone's captions ride with their pictures, so they live on the
            same stage the pictures do — above them in paint order, since they
            are declared after. */}
        {piled &&
          heroSequenceImages.map((img, i) => (
            <PiledCaption
              key={`caption-${img.label}`}
              index={i}
              progress={progress}
              geoTick={geoTick}
              geo={geo}
              captionPx={captionPx}
            />
          ))}
      </div>

      {/* …and a wide screen's are one stack across the big image, where there
          is room to hold all seven lines at once. */}
      {!piled && (
        <SequenceCaptions
          progress={progress}
          slotTop={bigTop}
          slotLeft={bigLeft}
          slotW={bigW}
          slotH={bigH}
        />
      )}
    </>
  );
}

function SequenceImage({
  image,
  tile,
  index,
  progress,
  geoTick,
  geo,
  landed,
  selectedId,
  softenPx,
}: {
  image: HeroSequenceImage;
  /** The tile this image becomes when it lands — its title and gallery. */
  tile: { id: string; title: string };
  index: number;
  progress: MotionValue<number>;
  geoTick: MotionValue<number>;
  geo: React.MutableRefObject<Geometry>;
  /** True once the flight is home — the image settles to 90% and is a tile. */
  landed: boolean;
  selectedId: string | null;
  /** How far to blur the landed picture, in px. 0 on a wide screen, where the
   *  tiles are photographs rather than a ground for their titles. */
  softenPx: number;
}) {
  // Every transform reads the ROOT motion values directly — chaining a derived
  // motion value into the array form of useTransform silently freezes it.
  // `geoTick` is included so a resize re-runs these without a scroll.
  const top = useTransform([progress, geoTick], ([p]: number[]) => rectFor(index, p, geo.current).top);
  const left = useTransform([progress, geoTick], ([p]: number[]) => rectFor(index, p, geo.current).left);
  const width = useTransform([progress, geoTick], ([p]: number[]) => rectFor(index, p, geo.current).w);
  const height = useTransform([progress, geoTick], ([p]: number[]) => rectFor(index, p, geo.current).h);
  const borderRadius = useTransform(
    [progress, geoTick],
    ([p]: number[]) => `${rectFor(index, p, geo.current).r}px`,
  );

  // The first image waits for the ball to switch off; later ones appear just
  // before their grow window so they are already parked beside the big one.
  // Nothing fades out at the end — the image simply becomes its tile.
  //
  // Once it has shrunk it also dims: a finished image is a marker of where the
  // sequence has been. It brightens back to full over the flight to its tile,
  // where it has to read as a photograph again. The last image never parks —
  // its shrink IS that flight — so it never dims.
  const appearAt = index === 0 ? BALL_HANDOFF : P[index] - 0.05;
  const opacity = useTransform(progress, (p) => {
    const shown = Math.min(1, Math.max(0, (p - appearAt) / 0.014));
    if (index === N - 1) return shown;
    const dimmed = lerp(1, PARKED_OPACITY, ease(seg(p, SWAP[index], P[index + 2])));
    return shown * lerp(dimmed, 1, ease(seg(p, FINAL_START, 1)));
  });

  // A clip runs only while its slot is at full size: from the frame the growth
  // finishes — which is also where the sequence pauses, so it plays under its
  // own caption — until the slot has shrunk away again. By then the pair has
  // turned over to its second face and the clip is behind it, playing to
  // nobody. State rather than a transform because it drives an imperative
  // play/pause, and it only changes twice in the whole sequence.
  // A clip runs on the scroll like everything else. Its window is the stretch
  // in which it is actually the face you can see: from the frame the slot
  // reaches full size — which is also the frame its caption starts writing
  // itself — to the frame the slot turns over, after which the clip is behind
  // a photograph. The whole clip is spent across that stretch.
  const hasClip = /\.mp4$/i.test(image.src);
  const window_ = clipWindow(index);
  const clipScrub = useTransform(progress, (p) =>
    window_ ? seg(p, window_[0], window_[1]) : 0,
  );

  // A slot with two faces turns over where its group's second caption arrives,
  // so the picture changes with the word. Read from the scroll rather than
  // signalled by the captions — both are now functions of the same number, and
  // one of them asking the other would only be a way for them to disagree.
  // Not sticky: scroll back and it turns face-up again, exactly as the caption
  // that cued it goes away again.
  const flipAt = FLIP_AT[index];
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    if (flipAt == null) return;
    const check = (p: number) => setFlipped(p >= flipAt);
    check(progress.get());
    return progress.on('change', check);
  }, [flipAt, progress]);

  const isSelected = landed && selectedId === tile.id;
  const isOther = landed && selectedId !== null && !isSelected;
  // The settle to 90% and the selection response are the same transform, so
  // they multiply rather than fight each other.
  const scale = landed
    ? FINAL_SCALE * (isSelected ? SELECTED_SCALE : isOther ? UNSELECTED_SCALE : 1)
    : 1;
  /** Only once it IS a tile, and only where tiles are a ground for their
   *  titles. Mid-flight it is still a photograph and stays one. */
  const softened = landed && softenPx > 0;

  return (
    <motion.div
      className="absolute overflow-hidden bg-black"
      // `scale` is a transform, so it settles the image about its own centre
      // without touching the rect the flight animation is driving.
      initial={false}
      animate={{ scale }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      style={{
        top,
        left,
        width,
        height,
        borderRadius,
        opacity,
        zIndex: isSelected ? 2 : 1,
        pointerEvents: landed ? 'auto' : 'none',
        willChange: 'top, left, width, height',
      }}
    >
      <button
        type="button"
        // Marks this as a tile for <MainLayout>'s click-outside handler.
        data-sequence-tile
        aria-hidden={!landed}
        tabIndex={landed ? 0 : -1}
        aria-pressed={isSelected}
        onClick={() => selectedTile.set(isSelected ? null : tile.id)}
        className="relative block h-full w-full cursor-pointer text-left outline-none"
      >
        {/* The picture, and only the picture. Its own wrapper so a phone can
            hold it back and put it behind glass once it is a tile, without the
            scrim, the title or the selection ring going soft with it. Scaled up
            underneath so the blur's faded edge falls outside the crop rather
            than eating the tile's corners. */}
        <span
          className="absolute inset-0 block transition-[opacity,filter] duration-500"
          style={
            softened
              ? {
                  opacity: MOBILE_TILE_OPACITY,
                  filter: `blur(${softenPx}px)`,
                  transform: `scale(${MOBILE_TILE_OVERSCAN})`,
                }
              : undefined
          }
        >
          {/* A slot with a second face turns over to reveal it. The two are the
              faces of one card: `preserve-3d` on the turning element and
              `backface-hidden` on each, so exactly one is ever showing and the
              edge sweeps through as it goes. A slot without a back is the same
              markup with nothing behind it, and never turns. */}
          <span
            className="absolute inset-0 block [perspective:1400px]"
            style={{ transformStyle: 'preserve-3d' }}
          >
            <motion.span
              className="absolute inset-0 block"
              initial={false}
              animate={{ rotateY: flipped ? 180 : 0 }}
              transition={{ duration: FLIP_MS / 1000, ease: [0.65, 0, 0.35, 1] }}
              style={{ transformStyle: 'preserve-3d' }}
            >
              <span className="absolute inset-0 block [backface-visibility:hidden]">
                <SlotFace
                  src={image.src}
                  poster={image.poster}
                  alt={image.alt}
                  scrub={hasClip ? clipScrub : null}
                />
              </span>
              {image.back && (
                <span
                  className="absolute inset-0 block [backface-visibility:hidden]"
                  style={{ transform: 'rotateY(180deg)' }}
                >
                  <SlotFace src={image.back} alt={image.backAlt ?? image.alt} />
                </span>
              )}
            </motion.span>
          </span>
        </span>
        {/* Scrim + title: the tile's furniture, faded in only once it IS a
            tile, so the flight itself stays a clean photograph.

            Not where the picture is already softened, though. The scrim is
            there to hold a photograph back far enough for a title to sit on it,
            which is precisely what the blur and the 40% do — laying both on
            leaves a tile that is 8% photograph and 92% black, and the picture
            may as well not be there. One or the other, never both. */}
        {!softened && (
          <span
            aria-hidden
            className={`absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/25 transition-opacity duration-500 ${
              landed ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}
        {isSelected && (
          <span aria-hidden className="absolute inset-0 ring-2 ring-inset ring-white/40" />
        )}
        {/* On a phone the title is centred in its strip, both ways — the strips
            are wide and shallow there, and a line hung in a corner of one reads
            as a caption rather than as the tile's name. From `sm` up the tiles
            are portraits again and it goes back to the bottom left. */}
        <span
          className={`absolute inset-0 flex flex-col items-center justify-center p-4 text-center transition-opacity duration-500 sm:items-stretch sm:justify-end sm:text-left ${
            landed ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <h3
            className={`${bebas.className} hyphens-auto break-words text-[2.4375rem] uppercase leading-[0.86] text-white/70 sm:text-[2.925rem]`}
          >
            {tile.title}
          </h3>
        </span>
      </button>
    </motion.div>
  );
}
