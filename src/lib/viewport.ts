/**
 * The viewport, measured the way a zoomed phone still agrees with.
 *
 * A phone has TWO viewports. The layout viewport is the page's own frame —
 * what CSS lays out against, what `100vw` and every media query mean, and what
 * a `getBoundingClientRect` is expressed in. The visual viewport is the part of
 * it you can see at this moment: pinch to zoom and it shrinks inside the layout
 * one, which does not move.
 *
 * `window.innerWidth` / `innerHeight` report the VISUAL viewport on iOS Safari,
 * and a pinch there fires `resize`. So a page that measures itself with them is
 * told, every time somebody zooms in to look at something, that the screen just
 * became 230px wide — and it lays itself out again for a screen that does not
 * exist. The home page is measured in JavaScript from end to end (the runway's
 * height, the big image's box, where the sequence finishes), so it rebuilt
 * itself around the zoom, and zooming back out did not undo it: the sequence
 * had already read the shortened page as scrolled to its end and latched.
 *
 * `document.documentElement.clientWidth/Height` is the layout viewport — for
 * the root element, in standards mode, those return the viewport itself rather
 * than the element's box. A pinch does not change them. A rotation does, and a
 * desktop window drag does, which is the whole of what these measurements were
 * ever responding to.
 */
export function layoutVw(): number {
  return document.documentElement.clientWidth || window.innerWidth;
}

export function layoutVh(): number {
  return document.documentElement.clientHeight || window.innerHeight;
}

/**
 * Is a FINGER-zoom in force at this moment?
 *
 * Measuring the layout viewport keeps a zoom from re-laying the page out, but
 * `window.scrollY` is visual too on iOS: while zoomed it is where the loupe
 * sits, not where the document is. Anything that STEERS the page from the
 * scroll — a progress that advances with it, a floor that pulls it back — has
 * to stand still until the fingers are off, or it drives itself from a number
 * about something else and fights the hand that is panning. The page holds the
 * frame it was on; letting go brings it back in step with where you now are.
 *
 * A pinch on a trackpad is NOT that. There the scroll still means the
 * document, so a zoomed desktop page can go on being driven by it — and must,
 * or anybody who pinches in to look closely gets a page that has stopped
 * working. Hence the pointer test rather than the scale alone.
 *
 * The slack is for the browsers that come to rest a hair off 1.
 */
export function isZoomed(): boolean {
  if ((window.visualViewport?.scale ?? 1) <= 1.01) return false;
  return window.matchMedia('(pointer: coarse)').matches;
}
