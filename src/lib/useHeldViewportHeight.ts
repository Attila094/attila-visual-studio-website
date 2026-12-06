'use client';

import { useEffect, useState } from 'react';

import { layoutVh, layoutVw } from './viewport';

/**
 * The viewport height, held still while a phone slides its chrome.
 *
 * A mobile browser grows and shrinks its own viewport as you scroll: the bar
 * along the bottom drops away on the way down and comes back on the way up.
 * Anything sized in viewport units follows it. On most pages that is invisible,
 * because their height comes from their content — but the home page IS four
 * viewports of deliberate height, so the document would shorten under a fixed
 * scroll position and the whole page would jump.
 *
 * `svh` alone should hold (it is the *small* viewport — static by definition),
 * but the sequence also measures the height in JavaScript every frame, and both
 * have to agree. So the height is taken once and then held: it only follows a
 * change of width — a rotation, or a desktop window being dragged — or a change
 * of height too large to be a browser bar.
 *
 * The LAYOUT viewport, not `innerHeight`: a pinch zoom shrinks what iOS calls
 * `innerWidth`/`innerHeight` and fires a resize with it, and a width that has
 * "changed" is exactly the case this hook treats as real. The page would then
 * be re-held at the height of the loupe — a third of the runway gone from
 * under a fixed scroll position. The layout viewport does not move when you
 * zoom, so a pinch now arrives here as no change at all. See `./viewport`.
 *
 * Returns 0 until mounted; render a `svh` fallback until then.
 */
export function useHeldViewportHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    let w = layoutVw();
    let h = layoutVh();
    setHeight(h);

    const onResize = () => {
      const nextW = layoutVw();
      const nextH = layoutVh();
      // A fifth of the screen: far more than any browser bar, far less than a
      // rotation or a window drag.
      if (nextW !== w || Math.abs(nextH - h) > h * 0.2) {
        w = nextW;
        h = nextH;
        setHeight(nextH);
      }
    };

    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return height;
}
