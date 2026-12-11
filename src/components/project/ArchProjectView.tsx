'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion, type MotionValue } from 'framer-motion';
import {
  ARCH_SECTIONS,
  ARCH_SECTION_LABELS,
  type ArchNote,
  type ArchProject,
  type ArchSectionId,
  type ArchVideo,
} from '@/content/architectureProjects';
import { FrameSequence, ScrubScene, Staged } from './ScrubScene';
import { Gallery } from './Gallery';
import { TourEntry } from '@/components/tour/TourEntry';
import { getTour } from '@/content/tours';
import { shouldBypassOptimizer } from '@/lib/image';
import { projectLayoutId } from '@/lib/motion';
import { WORK_HREF } from '@/lib/anchors';
import {
  BODY_DELAY,
  COL_1,
  COL_1_2,
  COL_1_3,
  COL_1_4,
  COL_2_4,
  COL_ALL,
  COL_3,
  COL_4,
  COL_5,
  COL_TITLE,
  GRID,
  Rise,
  RiseLine,
  SectionTitle,
} from './projectGrid';

/**
 * The project detail page, as `project site template.jpg` sets it out.
 *
 * Six numbered sections down one five-column grid, each announced in the first
 * column and filled from the second across — the plates step inward section by
 * section (01 prose only, 02 left, 03 centre, 04 left again, 05 centre, 06 wide)
 * which is what gives the page its rhythm as you scroll.
 *
 * Almost every slot in the reference is a placeholder, and so is almost every
 * slot here: these projects have a cover shot each and nothing else yet. Rather
 * than invent imagery or copy, a slot with nothing behind it draws the plate the
 * design asks for and says `hamarosan` — the same word the menu tiles already
 * use for a project whose work is not up yet.
 */
export function ArchProjectView({ project }: { project: ArchProject }) {
  return (
    <article className="bg-ink text-white">
      <Hero project={project} />
      <SectionNav project={project} />
      <ImagesBand project={project} />
      <SectionStack project={project} />
    </article>
  );
}

/* ── The stack ─────────────────────────────────────────────────────────────*/

/** Clear of the fixed chrome — the CONTACT pill's foot sits at 56px. */
const STACK_TOP = 64;
/** A bar is its title and nothing else: one 20px line with 10px either side. */
const BAR_H = 40;
/** Under every bar, over everything else: where the cap above the stack sits.
 *  See <StackCap>. */
const CAP_Z = 34;
/** The beat between one text element and the next within a section, in seconds
 *  where the section arrives on its own, and in scene progress where it is
 *  scrubbed by the scroll. */
const STEP = 0.09;
const AT_STEP = 0.12;

/**
 * What brings a text element in.
 *
 * Most of the page is read at the reader's own pace, so a line arrives when it
 * is scrolled to and stays. Inside a parked scene nothing is "scrolled to" —
 * the whole block is on screen from the first frame — so there the lines are
 * pinned to the scene's own progress instead. Everything that sets text takes
 * one of these and passes the next on to what it contains, which is what keeps
 * a column's order the same under either régime.
 */
type Cue =
  | { kind: 'scroll'; delay: number }
  | { kind: 'scrub'; progress: MotionValue<number>; at: number };

/** The nth text element of an ordinary section. */
const nth = (n: number): Cue => ({ kind: 'scroll', delay: n * STEP });

/** A text element at a given point of a scrubbed scene. */
const sceneCue = (progress: MotionValue<number>, at: number): Cue => ({
  kind: 'scrub',
  progress,
  at,
});

/** The cue n places after this one. */
const after = (cue: Cue, n: number): Cue =>
  cue.kind === 'scroll'
    ? { kind: 'scroll', delay: cue.delay + n * STEP }
    : { kind: 'scrub', progress: cue.progress, at: cue.at + n * AT_STEP };

function Cued({
  cue,
  className,
  children,
}: {
  cue: Cue;
  className?: string;
  children: ReactNode;
}) {
  if (cue.kind === 'scrub') {
    return (
      <Staged progress={cue.progress} at={cue.at} className={className}>
        {children}
      </Staged>
    );
  }
  return (
    <RiseLine delay={cue.delay} className={className}>
      {children}
    </RiseLine>
  );
}

type SectionProps = {
  project: ArchProject;
  /** Its place in the stack — which is what sets the height its bar parks at. */
  index: number;
  /** Everything that follows it on the page, nested inside it. See below. */
  children: ReactNode;
};

/**
 * The six sections, each one wrapping the rest of the page.
 *
 * A sticky element can never leave its own parent, so five sections side by side
 * would each pin their bar and then have it shoved back off the top by the
 * section below — the bars would take turns rather than pile up. Nesting makes
 * every section's box run to the foot of the document, which is what lets its
 * bar hold its place for the whole of the rest of the scroll.
 *
 * Built from the inside out, so the order here is the order down the page.
 */
function SectionStack({ project }: { project: ArchProject }) {
  const parts = [Leiras, Koncepcio, Rajzok, Anyaghasznalat, Latvanyok];
  return (
    <>
      {parts.reduceRight<ReactNode>(
        (rest, Part, i) => (
          <Part key={ARCH_SECTIONS[i]} project={project} index={i}>
            {rest}
          </Part>
        ),
        <Closing />,
      )}
    </>
  );
}

/**
 * A numbered section: a bar that parks, and a body that scrolls away behind it.
 *
 * The bar is the only part that stays. Its own body passes underneath it on the
 * way up, and so does everything in the sections below, because the bar is
 * opaque and sits above them — which is what reads as the section shrinking
 * into its title rather than merely scrolling past.
 *
 * Earlier bars take the higher `z-index`: they never overlap each other (each
 * parks one bar-height lower than the last), but each must stay in front of all
 * the content that comes after it. Everything stays well under the site chrome's
 * own z-70.
 */
function StackSection({
  id,
  n,
  index,
  children,
  rest,
  bare = false,
  label = ARCH_SECTION_LABELS[id],
}: {
  id: ArchSectionId;
  n: number;
  index: number;
  children: ReactNode;
  rest: ReactNode;
  /** The bar's title, where a project names the slot for what it holds. */
  label?: string;
  /** The section lays out its own body — it has a scene to park, and the grid
   *  belongs inside that rather than around it. */
  bare?: boolean;
}) {
  const top = STACK_TOP + index * BAR_H;
  return (
    // `scrollMarginTop` matches the parked height exactly, so a jump from the
    // 01–06 strip lands the section with its bar already in its place in the
    // stack rather than underneath it.
    <section id={id} className="relative" style={{ scrollMarginTop: top }}>
      {index === 0 && <StackCap />}

      <div
        className="sticky bg-ink shadow-[inset_0_-1px_0_rgba(255,255,255,0.08)]"
        style={{ top, height: BAR_H, zIndex: 40 - index }}
      >
        {/* The whole bar is the link, not just the words in it: once six of
            them are stacked they are the page's table of contents, and a
            target one line tall and one column wide is a target nobody hits.
            The tint goes on the link rather than on the bar, so what stays
            opaque stays opaque — a translucent background here would let the
            page show through the one thing that has to hide it. */}
        <a
          href={`#${id}`}
          className={`${GRID} group h-full items-center transition-colors hover:bg-white/[0.05]`}
        >
          <RiseLine className={COL_TITLE}>
            <SectionTitle n={n} label={label} />
          </RiseLine>
        </a>
      </div>

      {bare ? children : <div className={`${GRID} pb-16 pt-6`}>{children}</div>}

      {rest}
    </section>
  );
}

/** A section's title for this project. 04 is "Virtuális túra" where the
 *  project has a 360° tour in it, since that is then all the section holds. */
function sectionLabel(project: ArchProject, id: ArchSectionId) {
  if (id === 'anyaghasznalat' && getTour(project.tour)) return 'Virtuális túra';
  return ARCH_SECTION_LABELS[id];
}

/** Where a section's body parks: the foot of its own bar in the stack. */
const stickUnder = (index: number) => STACK_TOP + (index + 1) * BAR_H;

/**
 * The strip above the stack.
 *
 * The bars park clear of the site's own fixed chrome, which leaves the top 64
 * pixels of the window belonging to nobody: a paragraph on its way out of the
 * page would duck behind the first bar and then come back into view above it,
 * which reads as the stack leaking. This covers that strip in the page's own
 * black for as long as the stack is up.
 *
 * It is nothing in the layout — a zero-height box with its sheet hanging out
 * below it — and sticky at the very top of the FIRST section, which runs to
 * the foot of the document, so once it is up it stays up. Until then it sits
 * exactly over that section's own bar row, which is page-coloured and empty,
 * and is therefore invisible: it is under every bar, so the title it passes
 * over is drawn straight back on top of it.
 */
function StackCap() {
  return (
    <div aria-hidden className="sticky top-0 h-0" style={{ zIndex: CAP_Z }}>
      <div className="bg-ink" style={{ height: STACK_TOP }} />
    </div>
  );
}

/* ── 0 — Hero ──────────────────────────────────────────────────────────────
   Full width inside the grid's own 5px margin, the title ranged left along
   its foot, as the reference has it. */
function Hero({ project }: { project: ArchProject }) {
  return (
    <div className="px-[5px] pt-[5px]">
      {/* The shared element: the menu tile that opened this page carries the
          same `layoutId`, so it grows into the hero rather than cutting to it.
          Only where there is a cover — a tile on a bare plate has no picture to
          hand over. */}
      <motion.div
        layoutId={project.cover ? projectLayoutId(project.slug) : undefined}
        className="relative h-[72vh] w-full overflow-hidden bg-white/[0.06]"
        style={{ willChange: 'transform' }}
      >
        {project.video ? (
          <HeroFilm video={project.video} alt={project.alt} />
        ) : project.cover ? (
          <Image
            src={project.cover.src}
            alt={project.alt}
            fill
            sizes="100vw"
            priority
            unoptimized={shouldBypassOptimizer(project.cover.src)}
            className="object-cover"
          />
        ) : (
          <PlateLabel>Placeholder for image or video</PlateLabel>
        )}

        {/* Only where there is a picture to darken — over a bare plate the
            scrim would just be a second grey. */}
        {(project.cover || project.video) && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20" />
        )}

        {/* Over the title rather than in the top-left corner: the site's own
            CONTACT pill is fixed there, and a back link underneath it is a
            link nobody can press. */}
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
          <Link
            href={WORK_HREF}
            className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-white/70 transition-colors hover:text-white"
          >
            <span aria-hidden>←</span> Vissza
          </Link>
          <h1 className="mt-3 text-2xl font-semibold uppercase tracking-[0.14em] text-white sm:text-4xl lg:text-5xl">
            {project.title}
          </h1>
        </div>
      </motion.div>
    </div>
  );
}

/**
 * The hero's film.
 *
 * It plays by itself, so it is muted — which is not a style choice: a browser
 * will not start a film with sound on its own, and asking it to only gets the
 * poster left up. Muted, looping and inline, which is the whole of what makes
 * an autoplaying background film work on a phone as well as a desktop.
 *
 * `autoPlay` is not in the markup. It is started from an effect instead, so
 * the server and the first client render agree on the attributes and nothing
 * has to be reconciled on hydration — and so that a reader who has asked for
 * less motion is not overruled. For them it does not start: the poster stays
 * up and the film gets its own controls, which is a film offered rather than
 * a film imposed.
 */
function HeroFilm({ video, alt }: { video: ArchVideo; alt: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    // A browser that refuses anyway leaves the poster up, which is a perfectly
    // good hero — so there is nothing to handle but the unhandled rejection.
    void el.play().catch(() => {});
  }, [reduce]);

  return (
    <video
      ref={ref}
      src={video.src}
      poster={video.poster}
      width={video.width}
      height={video.height}
      muted
      loop
      playsInline
      controls={reduce === true}
      // Enough to size and show the poster; the bytes follow when it plays,
      // so a reader who never sets it going never pays for the film.
      preload="metadata"
      aria-label={alt}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/* ── The 01–06 jump strip ───────────────────────────────────────────────────
   Six evenly spread links straight under the hero. A real nav, not a caption
   row: each one takes you to its section, which is the only way a page this
   long is navigable at all. */
function SectionNav({ project }: { project: ArchProject }) {
  return (
    <nav aria-label="Szakaszok" className="px-[5px] pt-[5px]">
      <ul className="grid grid-cols-3 gap-[5px] sm:grid-cols-6">
        {ARCH_SECTIONS.map((id, i) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="flex items-baseline gap-2 bg-white/[0.06] px-3 py-2 text-[10px] uppercase tracking-[0.18em] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <span className="tabular-nums text-white/40">{String(i + 1).padStart(2, '0')}</span>
              <span className="truncate">{sectionLabel(project, id)}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ── The images band ───────────────────────────────────────────────────────────
   "IMAGES — horizontally scrollable and dragable": a row you throw sideways
   with the wheel or drag with the pointer, running off the right-hand edge of
   the page, so that it is plain there is more of it than the window holds.

   Until a project has its stills the row holds plates at the two shapes the
   finished band will — upright and across — rather than one long empty bar.
   A band of the right height, with the right number of things in it and the
   right amount of it hanging off the edge, is the only kind of placeholder
   that says anything about what it is standing in for. */

/**
 * The shapes the placeholder row runs through, in order.
 *
 * Deliberately not a repeating pair: upright, across, upright reads as a
 * pattern, and a set of photographs never is one.
 */
const BAND_SHAPES = ['4 / 3', '3 / 4', '4 / 3', '4 / 3', '3 / 4', '4 / 3', '3 / 4', '3 / 4'];

/** One height for the band at any width, whatever is in it: the plates and the
 *  real stills are the same row, and only their widths differ. */
const BAND_H = 'h-44 sm:h-56 lg:h-64';

function ImagesBand({ project }: { project: ArchProject }) {
  const images = project.strip ?? [];
  return (
    <div className="px-[5px] py-[5px]">
      <DragRow>
        {images.length > 0
          ? images.map((img) => (
              // The box takes the render's own proportions, so an upright shot
              // of a room stands upright in the row and nothing is cropped to
              // make the band tidy. It is also the shape the row holds open
              // while the file is still coming, which is why the dimensions
              // travel with the picture.
              <div
                key={img.src}
                className={`relative ${BAND_H} shrink-0 overflow-hidden bg-white/[0.06]`}
                style={{ aspectRatio: `${img.width} / ${img.height}` }}
              >
                <Image
                  src={img.src}
                  alt={img.alt}
                  fill
                  // The band is 256px tall at its tallest, so the widest of
                  // these sets about 345 — a long way under the render it is
                  // cut from, which is the whole point of going through the
                  // optimiser rather than shipping the source.
                  sizes="(min-width: 1024px) 345px, (min-width: 640px) 300px, 240px"
                  unoptimized={shouldBypassOptimizer(img.src)}
                  draggable={false}
                  className="pointer-events-none object-cover"
                />
              </div>
            ))
          : BAND_SHAPES.map((shape, i) => (
              <div
                key={i}
                aria-hidden
                className={`${BAND_H} shrink-0 bg-white/[0.06]`}
                style={{ aspectRatio: shape }}
              />
            ))}
      </DragRow>
    </div>
  );
}

/* ── 01 Leírás ─────────────────────────────────────────────────────────────
   The meta table across the fourth and fifth columns; the description under it
   in the fourth alone, as the reference sets it. */
function Leiras({ project, index, children }: SectionProps) {
  return (
    <StackSection id="leiras" n={1} index={index} rest={children}>
      <div className="md:col-span-2 md:col-start-4">
        <MetaTable project={project} cue={nth(1)} />
      </div>
      <div className={COL_4}>
        <Body text={project.description} cue={nth(4)} />
      </div>
    </StackSection>
  );
}

/* ── 02 Koncepció ───────────────────────────────────────────────────────────
   The map holds the left three columns; "Település" sits out in the fifth,
   where the project names one, and the concept note in the fourth.

   The fourth column is left empty on purpose: the row is the map and the town
   beside it, and a second heading in between was only ever a placeholder with
   nothing behind it.

   Where the project has a line animation for this section, the whole row parks
   under the stack and the scroll draws it: the country comes out in outline,
   the note arrives beside it as it does, and the pin drops on the town last.
   Where it has not, the row is the plate the design calls for and the note
   arrives as it is scrolled to, as everywhere else. */
function Koncepcio({ project, index, children }: SectionProps) {
  const scenes = project.sequences?.koncepcio ?? [];
  const notes = project.notes?.koncepcio;

  if (scenes.length === 0) {
    return (
      <StackSection id="koncepcio" n={2} index={index} rest={children}>
        <Rise delay={BODY_DELAY} className={COL_1_3}>
          <Plate ratio="aspect-[16/10]">Placeholder for scrollable animation</Plate>
        </Rise>
        <div className={COL_5}>
          <Notes note={notes?.[0]} fallbackHeading="Település" cue={nth(1)} />
        </div>
      </StackSection>
    );
  }

  const stick = stickUnder(index);

  return (
    <StackSection id="koncepcio" n={2} index={index} rest={children} bare>
      {/* One scene per animation, one after another: each parks at the same
          place under the bars, plays out, and is carried up out of the way as
          the next one rises into it. Each takes the note written for it, and
          they alternate sides: the first drawing sits left with its note out
          in the fifth column, the next is the mirror of that. Two scenes
          parked at the same height with their columns the same way round
          would read as one scene whose picture changed. */}
      {scenes.map((sequence, i) => {
        const note = notes?.[i];
        const mirrored = i % 2 === 1;
        // Centred in what the bars leave of the window, rather than hung from
        // the top of it: true of a drawing with nothing beside it, and true of
        // a mirrored one, whose note is a short paragraph out at the left edge
        // rather than a column the drawing is set against. The first scene
        // keeps its own placement — the map and its village are read as one
        // block, and that block starts at the top.
        const centred = !note || mirrored;
        // A note the animation brings with it, which arrives at a point
        // inside the scene rather than at the start of it. It takes the
        // column the standing note does not, so the drawing keeps the middle
        // with one of them either side.
        const reveal = sequence.reveal;
        const beside = Boolean(note || reveal);
        return (
          <ScrubScene key={sequence.dir} stick={stick} scrub={sequence.scrub}>
            {(progress) => (
              <div
                className={`${GRID} ${centred ? 'content-center' : 'pb-16 pt-6'}`}
                // The height is the leftover under the bars exactly, and the
                // canvas's own ceiling is lower still, so it always fits
                // inside. Without it there is nothing for `content-center` to
                // centre the drawing within.
                style={centred ? { minHeight: `calc(100vh - ${stick}px)` } : undefined}
              >
                {/* Middle three columns when the drawing is centred and has a
                    note beside it: that span is the page's own centre, so the
                    drawing sits in the middle of the window with the note out
                    in the first column rather than being pushed to the right
                    of it. */}
                <div className={!beside ? COL_ALL : mirrored ? COL_2_4 : COL_1_3}>
                  <FrameSequence sequence={sequence} progress={progress} />
                </div>
                {/* A note only takes a column when there is something written
                    for that scene. Rád's map is a country with a pin in it
                    and wants its village beside it; Ujpest's drawing is the
                    flat itself, and an empty heading next to it was a column
                    of nothing.

                    Its row has to be named when it is to the LEFT of the
                    drawing: the grid's cursor only ever moves forward, so a
                    first column asked for after columns three to five have
                    been taken lands on a second row instead of beside
                    them. */}
                {note && (
                  <div className={mirrored ? `${COL_1} md:row-start-1` : COL_5}>
                    <Notes
                      note={note}
                      fallbackHeading="Település"
                      cue={sceneCue(progress, 0.32)}
                    />
                  </div>
                )}
                {reveal && (
                  <div className={`${mirrored ? COL_5 : COL_1} md:row-start-1`}>
                    <Notes
                      note={reveal}
                      fallbackHeading="Település"
                      cue={sceneCue(progress, reveal.at)}
                    />
                  </div>
                )}
              </div>
            )}
          </ScrubScene>
        );
      })}
    </StackSection>
  );
}

/* ── 03 Rajzok ──────────────────────────────────────────────────────────────
   The sheets down the middle three columns, and a note either side of them
   only where one has been written. The drawings are the section; a column of
   "hamarosan" on each side of them was two labels standing guard over
   nothing, and it left the sheets looking pushed off to one side of a page
   they are in fact in the middle of.

   Where the project has an animation for this section it goes FIRST, parked
   under the stack with the scroll playing it, and the sheets follow once it
   has been played out and carried away. The axonometry takes the house
   apart; the plans and sections are that same house cut flat, and they read
   as the drawings behind the thing the reader has just watched come apart
   rather than as a second, unrelated set. It takes the same three middle
   columns the sheets do, so the two share one edge down the page. */
function Rajzok({ project, index, children }: SectionProps) {
  const left = project.notes?.rajzok?.[0];
  const right = project.notes?.rajzok?.[1];
  const scenes = project.sequences?.rajzok ?? [];
  const stick = stickUnder(index);

  return (
    // `bare`: the section lays out a scene and then a grid, so the grid goes
    // inside it rather than around the lot — a sticky scene wrapped in the
    // section's own grid row could never park.
    <StackSection id="rajzok" n={3} index={index} rest={children} bare>
      {scenes.map((sequence) => (
        <ScrubScene key={sequence.dir} stick={stick} scrub={sequence.scrub}>
          {(progress) => (
            <div
              className={`${GRID} content-center`}
              // What the bars leave of the window, exactly — the drawing is
              // centred in the room it has rather than hung from the top of
              // it, and the canvas's own ceiling is lower still, so it
              // always fits inside.
              style={{ minHeight: `calc(100vh - ${stick}px)` }}
            >
              <div className={COL_2_4}>
                <FrameSequence sequence={sequence} progress={progress} />
              </div>
            </div>
          )}
        </ScrubScene>
      ))}

      <div className={`${GRID} pb-16 pt-6`}>
        {left && (
          <div className={COL_1}>
            <Notes note={left} fallbackHeading="Rajzok" cue={nth(1)} />
          </div>
        )}
        <Rise delay={BODY_DELAY} className={`${COL_2_4} space-y-[5px]`}>
          {project.media?.rajzok?.length ? (
            // One sheet at a time: plans and sections are read against each
            // other, not scanned along a shelf. Each group is a slider of its
            // own, stacked down the column.
            //
            // `blend`, because these are drawings keyed on nothing: white line
            // work, and in the sections a black poché that is there to be read
            // as the page rather than as a block sitting on it.
            project.media.rajzok.map((group, i) => (
              <Gallery key={group[0]?.src ?? i} images={group} one blend />
            ))
          ) : (
            <Plate ratio="aspect-[16/9]">Placeholder for image or video</Plate>
          )}
        </Rise>
        {right && (
          <div className={COL_5}>
            <Notes note={right} fallbackHeading="Rajzok" cue={nth(3)} />
          </div>
        )}
      </div>
    </StackSection>
  );
}

/* ── 04 Anyaghasználat ──────────────────────────────────────────────────────
   Back to the left: the plate on columns one and two with a justified
   paragraph under it, and a note in each of the third and fourth. */
function Anyaghasznalat({ project, index, children }: SectionProps) {
  const tour = getTour(project.tour);

  // With a tour, the slot is the tour: the plate takes the middle three
  // columns on its own, with the description under it and no note columns.
  if (tour) {
    return (
      <StackSection
        id="anyaghasznalat"
        n={4}
        index={index}
        rest={children}
        label={sectionLabel(project, 'anyaghasznalat')}
      >
        <div className={COL_2_4}>
          <Rise delay={BODY_DELAY}>
            <TourEntry tour={tour} />
          </Rise>
          <div className="mt-4 text-justify">
            <Body text={project.description} cue={nth(1)} />
          </div>
        </div>
      </StackSection>
    );
  }

  return (
    <StackSection id="anyaghasznalat" n={4} index={index} rest={children}>
      <div className={COL_1_2}>
        <Rise delay={BODY_DELAY}>
          <Plate ratio="aspect-[4/3]">Placeholder for scrollable animation</Plate>
        </Rise>
        <div className="mt-4 text-justify">
          <Body text={project.description} cue={nth(1)} />
        </div>
      </div>
      <div className={COL_3}>
        <Notes
          note={project.notes?.anyaghasznalat?.[0]}
          fallbackHeading="Anyaghasználat"
          cue={nth(2)}
        />
      </div>
      <div className={COL_4}>
        <Notes note={project.notes?.anyaghasznalat?.[1]} fallbackHeading="Anyaghasználat" cue={nth(4)} />
      </div>
    </StackSection>
  );
}

/* ── 05 Látványok ───────────────────────────────────────────────────────────
   The widest plate on the page — four columns — with the closing paragraph
   ranged under its left edge. */
function Latvanyok({ project, index, children }: SectionProps) {
  return (
    <StackSection id="latvanyok" n={5} index={index} rest={children}>
      <div className={COL_1_4}>
        <Rise delay={BODY_DELAY} className="space-y-[5px]">
          {project.media?.latvanyok?.length ? (
            project.media.latvanyok.map((group, i) => (
              <Gallery key={group[0]?.src ?? i} images={group} />
            ))
          ) : (
            <Plate ratio="aspect-[2/1]">Placeholder for image or video</Plate>
          )}
        </Rise>
        <div className="mt-4 max-w-xl text-justify">
          <Body text={project.description} cue={nth(1)} />
        </div>
      </div>
    </StackSection>
  );
}

/* ── The closing block ─────────────────────────────────────────────────────
   The foot of the page, and the one block with no bar of its own: it is where
   the stack is read from, not another thing to add to it. */
function Closing() {
  return (
    <section className={`${GRID} border-t border-white/10 py-14`}>
      <RiseLine className={COL_TITLE}>
        <p className="text-sm uppercase tracking-wide text-white/50">Kapcsolat</p>
      </RiseLine>
      <RiseLine delay={STEP} className="md:col-span-2 md:col-start-4">
        <Link
          href="/contact"
          className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-ink transition-transform duration-300 hover:-translate-y-0.5"
        >
          Hasonló projektet tervezel? Beszéljünk <span aria-hidden>↗</span>
        </Link>
      </RiseLine>
    </section>
  );
}

/* ── Shared pieces ─────────────────────────────────────────────────────────*/

/** A grey plate where the design calls for media that does not exist yet. */
function Plate({ children, ratio }: { children: ReactNode; ratio: string }) {
  return (
    <div className={`relative w-full ${ratio} bg-white/[0.08]`}>
      <PlateLabel>{children}</PlateLabel>
    </div>
  );
}

function PlateLabel({ children }: { children: ReactNode }) {
  return (
    <span className="absolute inset-0 grid place-items-center px-4 text-center">
      <span className="text-[11px] uppercase tracking-[0.2em] text-white/45 sm:text-sm">
        {children}
      </span>
    </span>
  );
}

/**
 * A plate with prev/next under its right edge, as the reference draws it.
 *
 * The arrows are rendered only where there is more than one image to step
 * between — controls over a single picture, or over a placeholder, are a
 * promise the page cannot keep.
 */
/**
 * One of a section's note columns: a heading and the paragraph under it — or
 * the plain admission that the paragraph is not written yet.
 *
 * The heading is the template's, because the slot is the template's: "Település"
 * is the fifth column of 02 wherever you are on the site. A project may still
 * override it where its own note is about something else.
 *
 * Heading and body are separate lines in the queue — the heading arrives, then
 * what it introduces, which is the order they are read in.
 */
function Notes({
  note,
  fallbackHeading,
  cue,
}: {
  note?: ArchNote;
  fallbackHeading: string;
  cue: Cue;
}) {
  return (
    <div>
      <Cued cue={cue}>
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
          {note?.heading ?? fallbackHeading}
        </h3>
      </Cued>
      <div className="mt-2">
        <Body text={note?.body} cue={after(cue, 1)} />
      </div>
    </div>
  );
}

/** Body copy — or, with nothing to set, the same `hamarosan` the menu tiles
 *  use, rather than filler that reads like a description. */
/**
 * A note's prose, as one paragraph or as several.
 *
 * Several arrive one after another rather than together: a note that runs to
 * two paragraphs is two thoughts, and the page's whole manner is that each
 * thought is brought in on its own beat. They share the note's cue and step
 * off it, so whatever follows — a meta table, usually — still arrives after
 * the last of them.
 */
function Body({ text, cue }: { text?: string | string[]; cue: Cue }) {
  const paragraphs = typeof text === 'string' ? [text] : text;
  if (!paragraphs?.length) {
    return (
      <Cued cue={cue}>
        <p className="text-sm uppercase tracking-[0.2em] text-white/25">hamarosan</p>
      </Cued>
    );
  }
  return (
    <>
      {paragraphs.map((paragraph, i) => (
        <Cued key={i} cue={after(cue, i)} className={i > 0 ? 'mt-3' : undefined}>
          <p className="text-sm leading-relaxed text-white/70">{paragraph}</p>
        </Cued>
      ))}
    </>
  );
}

/** helyszín / tervező / év. An unknown value prints an em dash: a blank row
 *  reads as a bug, and a plausible guess would be worse than either. */
function MetaTable({ project, cue }: { project: ArchProject; cue: Cue }) {
  const rows: [string, string | undefined, boolean][] = [
    ['helyszín', project.location, true],
    ['tervező', project.designer, true],
    ['év', project.year, false],
  ];
  return (
    <dl className="text-sm">
      {rows.map(([k, v, upper], i) => (
        <Cued
          key={k}
          cue={after(cue, i)}
          className="flex items-center justify-between border-b border-white/15 py-2"
        >
          <dt className="text-white/50">{k}</dt>
          <dd
            className={`tabular-nums ${upper ? 'uppercase tracking-wide' : ''} ${
              v ? 'text-white' : 'text-white/30'
            }`}
          >
            {v ?? '—'}
          </dd>
        </Cued>
      ))}
    </dl>
  );
}

/**
 * The images band's scroller: vertical wheel becomes horizontal scroll, and a
 * pointer drag scrolls too. Lifted from the menu's own tile row so the two
 * behave identically — a visitor who has dragged one has learned both.
 *
 * The grab cursor used to be behind an `(hover:hover) and (pointer:fine)`
 * query written without the spaces CSS needs, so the rule was thrown away and
 * no scroller on the site has shown a grab cursor. It is unguarded now: a
 * `cursor` declaration is inert on a device with no pointer to draw.
 */
function DragRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, startX: 0, startScroll: 0 });

  return (
    <motion.div
      ref={ref}
      onPointerDown={(e) => {
        const el = ref.current;
        if (!el) return;
        drag.current = { active: true, startX: e.clientX, startScroll: el.scrollLeft };
      }}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el || !drag.current.active) return;
        el.scrollLeft = drag.current.startScroll - (e.clientX - drag.current.startX);
      }}
      onPointerUp={() => {
        drag.current.active = false;
      }}
      onPointerLeave={() => {
        drag.current.active = false;
      }}
      className="flex gap-[5px] overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] cursor-grab active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </motion.div>
  );
}
