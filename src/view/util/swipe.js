/**
 * Whether a released drag on a card was a swipe, and which way.
 *
 * Two ways to count: far enough, or fast enough. A short quick flick is how
 * most adults swipe, and measuring distance alone made those spring back.
 */

/** How far, as a share of the card's width, a slow drag has to go. */
export const SWIPE_SHARE = 0.25;
/** A flick: at least this fast, in pixels per millisecond. */
const FLICK_SPEED = 0.5;
/** And at least this long, so a shaky tap is never a flick. */
const FLICK_MIN_PX = 30;

/** 1 for right ("got it"), -1 for left ("again"), 0 for neither. */
export function swipeDirection({ dx, dy = 0, width, ms }) {
  const distance = Math.abs(dx);
  // A mostly vertical drag is a scroll, not a rating.
  if (Math.abs(dy) > distance) return 0;
  const farEnough = distance > SWIPE_SHARE * width;
  const flicked = distance >= FLICK_MIN_PX && ms > 0 && distance / ms >= FLICK_SPEED;
  if (!farEnough && !flicked) return 0;
  return dx > 0 ? 1 : -1;
}
