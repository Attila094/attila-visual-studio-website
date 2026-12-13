'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion, type Easing } from 'framer-motion';
import { useHeroReveal } from './home/HeroRevealContext';
import { logoDockEnd, sequenceShift } from '@/lib/heroSequenceState';
import { WORK_HREF } from '@/lib/anchors';
import { layoutVh } from '@/lib/viewport';

/** The bar on wide screens. CONTACT is not in here — it has its own corner
 *  button on the left, so this slot carries INFO instead. WORK opens the home
 *  page at the tile row; the docked logo is what opens it at the hero. */
const LINKS = [
  { href: WORK_HREF, label: 'Work' },
  { href: '/services', label: 'Services' },
  { href: '/info', label: 'Info' },
  { href: '/about', label: 'About' },
];

/** The roll-down list on phones — same four, same order. */
const MOBILE_LINKS = LINKS;

/** Shared pill geometry, so the corner button matches the bar exactly — same
 *  height, same baseline. Sized at 80% of the original. */
const PILL_PAD = 'p-[4px] sm:p-[6px]';
/** …and its type, a tenth up from the 7.2/8px it was set at. */
const PILL_LINK =
  'block rounded-full px-[8px] py-[5.6px] text-[7.92px] uppercase tracking-[0.14em] transition-colors sm:px-[16px] sm:text-[8.8px]';

/**
 * Which page you are on is carried by WEIGHT, not by colour.
 *
 * The pills used to be solid white with two greys doing the work — the darker
 * grey meaning "you are here". On glass over a black page those greys are
 * barely there at all, so both went white and the distinction moved to the one
 * axis that still reads at 7px: the current page is bold, everything else is
 * regular. Held apart from PILL_LINK because the weight now belongs to the
 * STATE rather than to the pill.
 */
const INACTIVE = 'font-normal text-white/70 hover:text-white';
const ACTIVE = 'font-bold text-white';

/**
 * The background every pill wears: one pane of glass. The corner CONTACT
 * button, the phone's MENU pill and the wide bar are the same object at three
 * widths, which is the point — they used to be solid white and are now all
 * glass.
 *
 * Three things stacked, because one property does not make glass. The blur and
 * the saturation bend and enrich whatever is behind it — the pill carries
 * almost no colour of its own. The insets are the lit near edge and the dimmer
 * far edge of something with THICKNESS. And the warp below refracts the
 * backdrop, which is what stops it reading as a frosted sticker.
 *
 * The tint is 0.072 — four tenths off the 0.12 it started at, so the pane is
 * that much more of the page behind it and that much less of itself. Only the
 * FILL is thinned: the edges and the highlight are the glass's shape rather
 * than its substance, and fading those would have flattened it rather than
 * making it clearer.
 */
const PILL_BG = 'absolute inset-0 z-0 rounded-full';
const PILL_BG_STYLE = {
  backgroundColor: 'rgba(255,255,255,0.072)',
  // No gradient. There was a lit wash down the top half — the specular
  // highlight a curved pane would carry — and it read as a painted-on effect
  // rather than as light. The tint is flat now: what shapes the glass is the
  // blur, the saturation and the 1px edges, all of which are doing something
  // to the page behind rather than drawing over it.
  //
  // The rim is the first shadow here rather than a `ring-1 ring-inset` class.
  // It had been written as the class and was never once painted: an inline
  // `boxShadow` replaces the whole property, Tailwind's ring is a box-shadow,
  // and this declaration was quietly dropping it.
  boxShadow:
    'inset 0 0 0 1px rgba(255,255,255,0.3), inset 0 1px 0 rgba(255,255,255,0.5), inset 0 -1px 0 rgba(255,255,255,0.14), 0 10px 30px rgba(0,0,0,0.35)',
} as const;

/**
 * How far the filtered glass sits inside the pill's own edge.
 *
 * This is the fix for the rim, and it is a fix by avoidance. Chromium composites
 * ANY backdrop-filtered element onto its own layer and clips that layer to the
 * border radius with a coarse polygonal approximation rather than an
 * antialiased curve — the corners come back as cut octagons. It is not the
 * refraction below: strip the `url()` filter entirely and the plain blur facets
 * on its own. Nor is it fixable where it happens. A mask-image, an exact-size
 * SVG rounded-rect mask, `clip-path: inset(… round …)`, `translateZ(0)` and a
 * parent with `overflow:hidden` + `isolation` were each tried against a
 * high-contrast backdrop and each still faceted.
 *
 * So the filtered layers are pulled two pixels inside instead, and the pill's
 * visible edge — the tint and the rim above — is drawn by an element carrying
 * no filter at all, which Chromium antialiases normally. The ragged boundary is
 * still there; it simply no longer lands where the eye reads the edge.
 */
const GLASS_INSET = 2;
/**
 * The blur and the saturation, on the inset layer.
 *
 * Held apart from the tint above so the tint's element stays unfiltered — the
 * moment a backdrop-filter goes back onto it, its rim facets again.
 */
const GLASS_BLUR_STYLE = {
  backdropFilter: 'blur(14px) saturate(180%)',
  WebkitBackdropFilter: 'blur(14px) saturate(180%)',
} as const;
/**
 * The refraction, on its own layer on purpose.
 *
 * `backdrop-filter: url()` is not carried everywhere — Safari in particular
 * takes the blur above and not this. Kept apart, a browser that cannot do it
 * simply drops this one layer and still gets the blur, the tint and the edges;
 * put them in one declaration and an unsupported `url()` would invalidate the
 * whole thing and leave a flat transparent box.
 */
const GLASS_WARP_STYLE = {
  backdropFilter: 'url(#pill-glass-warp)',
  WebkitBackdropFilter: 'url(#pill-glass-warp)',
} as const;

/** Fully round: what the pills wear except the phone's menu while it is open. */
const PILL_R_FULL = 9999;

/**
 * The filtered glass: the blur, and the refraction nested inside it.
 *
 * Both sit `GLASS_INSET` inside the pill, for the reason set out there, and
 * both carry their own rounded corners — a backdrop-filtered box clipped by an
 * `overflow: hidden` parent is clipped without antialiasing too, so the parent
 * is given no overflow clip and each layer closes over its own border box.
 *
 * The radius is passed in rather than assumed because the phone's menu opens
 * from a capsule into a card and this has to follow it. A capsule keeps the
 * sentinel radius: `border-radius` already clamps to half the shorter side, so
 * a narrower box is still a capsule without doing the arithmetic.
 */
function GlassPane({ radius }: { radius: number }) {
  const inner = radius >= PILL_R_FULL ? radius : Math.max(0, radius - GLASS_INSET);
  const settle = { duration: 0.28, ease: [0.22, 1, 0.36, 1] } as const;
  return (
    <motion.span
      aria-hidden
      initial={false}
      animate={{ borderRadius: inner }}
      transition={settle}
      className="pointer-events-none absolute"
      // Inline rather than an `inset-[2px]` class, so the inset has one source
      // of truth and cannot drift from the radius arithmetic above it.
      style={{ ...GLASS_BLUR_STYLE, inset: GLASS_INSET }}
    >
      <motion.span
        aria-hidden
        initial={false}
        animate={{ borderRadius: inner }}
        transition={settle}
        className="pointer-events-none absolute inset-0"
        style={GLASS_WARP_STYLE}
      />
    </motion.span>
  );
}

/**
 * Where the phone's chrome sits: the same distance from the window's edge as
 * from its top.
 *
 * 12px on both axes, matching `top-3`, so each pill sits in an even corner. It
 * was briefly pulled in to 25px to line up with the tile column's visible
 * edges; that made the side gap nearly twice the one above it, and a corner
 * button reads as misplaced long before anyone works out what it was aligned
 * to. From `sm` up the original wider offsets come back.
 */
const MENU_X = 'right-3';
const CONTACT_X = 'left-3 sm:left-6';
/**
 * …and the menu pill runs a tenth wider than its content asks for, all of it
 * added on the LEFT so it grows inward, away from the edge it is anchored to.
 * 6.2px is a tenth of the 62px it measures at, plus the 4px it already had.
 */
const MOBILE_MENU_LEAD = 'pl-[10.2px]';

/** Phone menu pill corners: a capsule closed — at the bar's 30px height an
 *  effective 15px radius — and the same 15px opened, so the panel it rolls
 *  down into keeps the pill's corners. */
const PILL_R = 15;

/**
 * Opened, the phone menu covers the screen less the 12px all round the corner
 * buttons keep, over the whole page blurred as the glass blurs, with its items
 * down the left, and its items are set so the longest, SERVICES, spans
 * two thirds of that. Inter bold with the 0.14em tracking sets SERVICES 5.57
 * times as wide as its font size: (100vw - 24px) * 2/3 / 5.57.
 */
const MENU_OPEN_INSET = 24;
const MENU_ITEM_SIZE = 'calc((100vw - 24px) * 0.1197)';

const BALL = 16;
const BALL_COLOR = '#ffffff';
/** Ball centre, in px above the viewport bottom. Must match the `ball` rect in
 *  <HeroImageSequence> so the handoff to the image sequence is invisible. */
const BALL_CENTRE_UP = 56;

/**
 * Unified scroll-cue + navigation.
 *
 * Home, before scroll: a bouncing ball at the bottom-centre; the menu is
 * hidden. On scroll the ball switches off at exactly the size and position
 * <HeroImageSequence> takes over at, so the morph reads as continuous, and the
 * navigation fades in.
 *
 * Wide screens get the full bar. Phones get a single MENU pill that rolls down
 * — there is no room for four items beside the corner button at that width.
 */
export function BallMenu() {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const { revealed } = useHeroReveal();
  const isHome = pathname === '/';

  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  // The closed pill's own width, so opening can animate from it to the page's
  // width and closing back again — a width can't be tweened to or from auto.
  const pillRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState({ w: 0, h: 0 });
  // The screen it opens out to, read as it opens and kept up while it is open.
  const [page, setPage] = useState({ w: 0, h: 0 });
  // Measured once, closed, before any size is set on it — and again when the
  // font lands, which changes it. The closed pill's content never changes.
  useLayoutEffect(() => {
    const el = pillRef.current;
    if (!el) return;
    const measure = () => {
      if (!el.style.width) setPill({ w: el.offsetWidth, h: el.offsetHeight });
    };
    measure();
    void document.fonts?.ready.then(measure);
  }, []);
  useEffect(() => {
    if (!open) return;
    const sync = () =>
      setPage({ w: document.documentElement.clientWidth, h: window.innerHeight });
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [open]);

  const isActive = useCallback(
    (href: string) => {
      // WORK carries a hash, which is not part of the path — compare the route.
      const path = href.split('#')[0] || '/';
      return path === '/' ? pathname === '/' : pathname.startsWith(path);
    },
    [pathname],
  );

  useEffect(() => {
    // Tracks the scroll rather than latching: the image sequence runs backwards
    // on the way up, so the ball has to be there to take the handoff back.
    // Plus whatever the home page has taken out above the tiles: at the top
    // of the shortened page the visitor is still well past the hero.
    const onScroll = () => setScrolled(window.scrollY + sequenceShift.get() > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const offShift = sequenceShift.on('change', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      offShift();
    };
  }, []);

  // Navigating closes the roll-down; so does a tap anywhere outside it.
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest?.('[data-mobile-menu]')) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const asMenu = !isHome || scrolled;

  // ---- The scroll-cue ball --------------------------------------------------
  // Its own fixed element rather than a child of the bar: the bar is hidden on
  // phones, and the ball must not go with it.
  const idleLoop = {
    duration: 1.0,
    repeat: Infinity,
    repeatDelay: 0.06,
    times: [0, 0.5, 1],
    ease: ['easeOut', 'easeIn'] as Easing[],
  };
  const idle = reduce
    ? { y: 0, scaleX: 1, scaleY: 1, opacity: 1 }
    : { y: [0, -30, 0], scaleX: [1.12, 0.9, 1.12], scaleY: [0.88, 1.12, 0.88], opacity: 1 };
  const ballAnimate = asMenu
    ? { y: 0, scaleX: 1, scaleY: 1, opacity: 0 }
    : revealed
      ? idle
      : { y: 0, scaleX: 1, scaleY: 1, opacity: 0 };
  const ballTransition = asMenu
    ? { duration: 0.15, ease: 'easeOut' as const }
    : {
        default: { duration: 0.6, ease: 'easeInOut' as const },
        y: reduce ? { duration: 0.3 } : idleLoop,
        scaleX: reduce ? { duration: 0.3 } : idleLoop,
        scaleY: reduce ? { duration: 0.3 } : idleLoop,
      };

  /**
   * Pressing the ball takes the visitor to where the image sequence begins —
   * the point the logo finishes docking, which is also the moment the first
   * caption is allowed to type itself in. Published by <HeroExperience>; the
   * 70%-of-a-viewport fallback is the same figure it measures, for the frame
   * before it has.
   */
  const toSequence = () => {
    const target = logoDockEnd.get() || layoutVh() * 0.7;
    // Rounded up, so the landing is past the dock rather than a fraction short
    // of it — the sequence gates its first caption on exactly that line.
    window.scrollTo({ top: Math.ceil(target), behavior: reduce ? 'auto' : 'smooth' });
  };

  // Links fade in left-to-right once the bar appears on scroll.
  const itemDelay = (i: number) => (asMenu && isHome && !reduce ? 0.12 + i * 0.07 : 0);
  const barDelay = asMenu && isHome && !reduce ? 0.82 : 0;
  const contactActive = isActive('/contact');

  return (
    <>
      {isHome && (
        <motion.button
          type="button"
          aria-label="Tovább a képsorhoz"
          onClick={toSequence}
          className="fixed left-1/2 z-[70] cursor-pointer rounded-full border-0 p-0"
          initial={false}
          animate={ballAnimate}
          transition={ballTransition}
          style={{
            bottom: BALL_CENTRE_UP - BALL / 2,
            width: BALL,
            height: BALL,
            marginLeft: -BALL / 2,
            backgroundColor: BALL_COLOR,
            transformOrigin: 'center bottom',
            willChange: 'transform',
            // Only while it is the scroll cue; once it has handed over to the
            // image sequence it is invisible and must not swallow clicks.
            pointerEvents: asMenu ? 'none' : 'auto',
          }}
        />
      )}

      {/* CONTACT — same pill, same reveal, mirrored into the top-left corner
          and vertically aligned with the menu (identical top offset). */}
      {/* The glass pill's refraction. Rendered once, referenced by id: a
          turbulence field, softened so it warps in slow swells rather than
          grain, driving a displacement of the backdrop. Zero-sized and hidden,
          since only the filter is wanted, never the element. */}
      <svg aria-hidden width="0" height="0" className="absolute" focusable="false">
        <defs>
          {/* The region runs well outside the pill on purpose. A displacement
              pulls each pixel from somewhere NEARBY, and at the rim that
              somewhere lies outside the element — with the region stopping at
              its edge those samples came back as transparent black and drew a
              broken dark fringe all the way round, which is most of what read
              as "pixelated". Given room to sample beyond itself, the warp has
              real pixels to fetch and the rim stays clean.

              sRGB because the default linear space bands visibly across a
              gradient this shallow; one octave and a modest scale because the
              want is a slow swell in the glass, not grain. */}
          <filter
            id="pill-glass-warp"
            x="-50%"
            y="-50%"
            width="200%"
            height="200%"
            colorInterpolationFilters="sRGB"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.015"
              numOctaves={1}
              seed={7}
              result="noise"
            />
            <feGaussianBlur in="noise" stdDeviation={2} result="swell" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="swell"
              scale={8}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <nav aria-label="Kapcsolat" className={`fixed top-3 z-[75] sm:top-5 ${CONTACT_X}`}>
        <div className="relative">
          <motion.div
            initial={false}
            animate={{ opacity: asMenu ? 1 : 0 }}
            transition={{ duration: 0.3, delay: barDelay }}
            className={PILL_BG}
            style={PILL_BG_STYLE}
          >
            <GlassPane radius={PILL_R_FULL} />
          </motion.div>
          <motion.div
            style={{ pointerEvents: asMenu ? 'auto' : 'none' }}
            initial={false}
            animate={{ opacity: asMenu ? 1 : 0 }}
            transition={{ duration: 0.28, ease: 'easeOut', delay: barDelay }}
            className={`relative z-20 flex items-center ${PILL_PAD}`}
          >
            <Link
              href="/contact"
              data-active={contactActive}
              // Always bold and white, unlike the bar's links. CONTACT is the
              // one thing here that is a call rather than a place, and it is
              // meant to carry the same weight whether or not you are already
              // on its page — so it does not dim to 70% the way an unvisited
              // nav item does.
              className={`${PILL_LINK} ${ACTIVE}`}
            >
              Contact
            </Link>
          </motion.div>
        </div>
      </nav>

      {/* Phones: the page behind the open menu, blurred as the glass blurs
          it. A tap on it closes the menu — it is outside [data-mobile-menu]. */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="menu-veil"
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="fixed inset-0 z-[74] sm:hidden"
            style={GLASS_BLUR_STYLE}
          />
        )}
      </AnimatePresence>

      {/* Phones: one pill that rolls down. */}
      <nav
        aria-label="Fő navigáció"
        data-mobile-menu
        className={`fixed top-3 z-[75] sm:hidden ${MENU_X}`}
      >
        <motion.div
          ref={pillRef}
          className="relative"
          initial={false}
          animate={
            pill.w
              ? open && page.w
                ? { width: page.w - MENU_OPEN_INSET, height: page.h - MENU_OPEN_INSET }
                : { width: pill.w, height: pill.h }
              : undefined
          }
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <motion.div
            initial={false}
            animate={{ opacity: asMenu ? 1 : 0, borderRadius: PILL_R }}
            transition={{
              opacity: { duration: 0.3, delay: barDelay },
              borderRadius: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
            }}
            className={PILL_BG}
            style={PILL_BG_STYLE}
          >
            <GlassPane radius={PILL_R} />
          </motion.div>
          <motion.div
            style={{ pointerEvents: asMenu ? 'auto' : 'none' }}
            initial={false}
            animate={{ opacity: asMenu ? 1 : 0 }}
            transition={{ duration: 0.28, ease: 'easeOut', delay: barDelay }}
            className={`relative z-20 ${PILL_PAD} ${MOBILE_MENU_LEAD}`}
          >
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              // Stays in its corner while the panel opens out to its left.
              className={`${PILL_LINK} ml-auto flex w-fit items-center gap-[6px] whitespace-nowrap ${INACTIVE}`}
            >
              Menu
              <motion.span
                aria-hidden
                animate={{ rotate: open ? 180 : 0 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className="block text-[6px] leading-none"
              >
                ▼
              </motion.span>
            </button>

            <AnimatePresence initial={false}>
              {open && (
                <motion.ul
                  key="items"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden pb-2 text-left"
                >
                  {MOBILE_LINKS.map((link) => {
                    const active = isActive(link.href);
                    return (
                      <li key={link.label}>
                        <Link
                          href={link.href}
                          onClick={() => setOpen(false)}
                          style={{ fontSize: MENU_ITEM_SIZE }}
                          className={`${PILL_LINK} whitespace-nowrap !py-0 leading-[1.03] ${active ? ACTIVE : INACTIVE}`}
                        >
                          {link.label}
                        </Link>
                      </li>
                    );
                  })}
                </motion.ul>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </nav>

      {/* Wide screens: the full bar. */}
      <nav
        aria-label="Fő navigáció"
        className="fixed right-3 top-3 z-[75] hidden sm:block sm:right-6 sm:top-5"
      >
        <div className="relative">
          <motion.div
            initial={false}
            animate={{ opacity: asMenu ? 1 : 0 }}
            transition={{ duration: 0.3, delay: barDelay }}
            className={PILL_BG}
            style={PILL_BG_STYLE}
          >
            <GlassPane radius={PILL_R_FULL} />
          </motion.div>
          <ul
            style={{ pointerEvents: asMenu ? 'auto' : 'none' }}
            className={`relative z-20 flex items-center gap-[1.6px] sm:gap-[2.4px] ${PILL_PAD}`}
          >
            {LINKS.map((link, i) => {
              const active = isActive(link.href);
              return (
                <motion.li
                  key={link.href}
                  data-active={active}
                  initial={false}
                  animate={{ opacity: asMenu ? 1 : 0 }}
                  transition={{ duration: 0.28, ease: 'easeOut', delay: itemDelay(i) }}
                >
                  <Link
                    href={link.href}
                    className={`${PILL_LINK} ${active ? ACTIVE : INACTIVE}`}
                  >
                    {link.label}
                  </Link>
                </motion.li>
              );
            })}
          </ul>
        </div>
      </nav>
    </>
  );
}
