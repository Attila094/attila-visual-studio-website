'use client';

import { motionValue } from 'framer-motion';
import { WORK_HASH } from './anchors';

/**
 * Shared state between <HeroImageSequence> and <MainLayout>, which are siblings
 * in the page tree with no common owner. A module-scoped motion value keeps
 * them in sync without threading a provider through the layout — it lives for
 * the lifetime of the tab, exactly like the sequence itself.
 *
 * The five images ARE the tiles once they land, so the selected tile is owned
 * here: the sequence sets it on click, and <MainLayout> reads it to decide
 * which projects gallery to open underneath.
 */
export const selectedTile = motionValue<string | null>(null);

/**
 * The scroll position at which the hero logo finishes docking into the top bar,
 * published by <HeroExperience> because only it knows the measurement.
 *
 * The sequence waits for it before typing its first caption — a line landing
 * letter by letter while the logo is still travelling reads as two animations
 * fighting for the same moment. Zero until measured, which fails open: a page
 * without the hero simply has nothing to wait for.
 */
export const logoDockEnd = motionValue(0);

/**
 * The scroll position the sequence ends on — and, once it has ended, the lowest
 * the page may be scrolled to.
 *
 * The sequence plays once. Everything above the landing is therefore spent: a
 * hero that cannot be re-entered and four screens of runway with nothing left
 * in them, which is the black void you get if the page will still scroll up
 * into it. So the landing becomes the floor, and the page simply stops there.
 *
 * Published here rather than kept inside <HeroImageSequence> because the hero's
 * own docked logo is a "back to the top" link, and with a floor in force the
 * top it should go to is this, not zero. Nought until the landing, which fails
 * open: no floor, no clamping, and a page without the sequence is unaffected.
 */
export const sequenceFloor = motionValue(0);

/**
 * How far the page has been shortened from the top, in px — 0 until the
 * sequence has landed and its spent runway has been taken out of the page.
 *
 * A floor alone (above) left the void there, merely forbidden, and a phone
 * kept trying to scroll into it: on iOS a scroll already under way could not
 * be refused, only pulled back each frame, and the tiles shook. So once the
 * page has come to rest on the landing, the runway is removed and the scroll
 * moved up by the same amount in the same instant — nothing on screen moves,
 * and there is simply no page above the tiles any more.
 *
 * Anything that reads the scroll as a distance from the top of the hero (the
 * logo's dock, the menu's "scrolled" state) adds this back, so it keeps the
 * state it had at the landing. Reset to 0 when the home page unmounts.
 */
export const sequenceShift = motionValue(0);

/** Whether the sequence has played in this tab — module state, so a soft
 *  navigation back to the home page returns to the tiles, collapsed, rather
 *  than reading the restored scroll as a place in the sequence. */
export const sequenceMemory = { played: false };

/**
 * A back or forward step through history, noted so the home page can tell a
 * return to `/#munkak` (keep the scroll the visitor left) from arriving there
 * by a WORK link (go to the tiles). Next moves through history with
 * `popstate`; its own links push.
 */
export const navMemory = { pop: false };
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    navMemory.pop = true;
  });
}

/**
 * Whether the home page is being opened for its work: by a WORK link, or a
 * load of `/#munkak`. Then there is no intro and no sequence — the tiles, at
 * once, under a logo already docked. Read-only, so the hero and the sequence
 * can both ask on their way in; the sequence clears the history note after.
 */
export function arrivingForWork(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hash === WORK_HASH && !navMemory.pop;
}

/** Set on a work arrival, cleared once the page has been put on the tiles. */
export const workArrival = { pending: false };

/**
 * The logo's way home: a fresh load of the top of the page, so the logo draws
 * and the sequence runs from its start. A soft navigation would bring back a
 * page whose sequence has played (and, on the home page itself, change
 * nothing at all).
 */
export function reloadHome(e?: { preventDefault: () => void }) {
  e?.preventDefault();
  window.location.assign('/');
}
