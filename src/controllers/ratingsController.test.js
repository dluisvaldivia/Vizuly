import { describe, it, expect } from 'vitest';
import { rateWord, summarizeRatings } from './ratingsController.js';

describe('ratingsController', () => {
  it('clamps a score between -3 and 3', () => {
    let state = {};
    for (let i = 0; i < 6; i += 1) state = rateWord(state, 'c1', 'es', 'mesa', 1);
    expect(state.c1['es.mesa']).toBe(3);
    for (let i = 0; i < 9; i += 1) state = rateWord(state, 'c1', 'es', 'mesa', -1);
    expect(state.c1['es.mesa']).toBe(-3);
  });

  it('counts practised, known and to repeat for one child', () => {
    const state = { c1: { 'es.a': 2, 'es.b': -1, 'es.c': 0 }, c2: { 'es.a': 1 } };
    expect(summarizeRatings(state, 'c1')).toEqual({ practised: 3, known: 1, again: 1 });
    expect(summarizeRatings(state, 'nobody')).toEqual({ practised: 0, known: 0, again: 0 });
  });
});
