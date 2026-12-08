import { describe, it, expect } from 'vitest';
import { swipeDirection } from './swipe.js';

describe('swipeDirection', () => {
  it('counts a slow drag past a quarter of the card', () => {
    expect(swipeDirection({ dx: 90, width: 300, ms: 900 })).toBe(1);
    expect(swipeDirection({ dx: -90, width: 300, ms: 900 })).toBe(-1);
  });

  it('counts a short quick flick', () => {
    expect(swipeDirection({ dx: 45, width: 300, ms: 60 })).toBe(1);
  });

  it('ignores a short slow drag, a shaky tap and a scroll', () => {
    expect(swipeDirection({ dx: 45, width: 300, ms: 900 })).toBe(0);
    expect(swipeDirection({ dx: 12, width: 300, ms: 10 })).toBe(0);
    expect(swipeDirection({ dx: 100, dy: 200, width: 300, ms: 100 })).toBe(0);
  });
});
