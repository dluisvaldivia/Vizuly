import { describe, it, expect, afterEach, vi } from 'vitest';
import { adoptDefault, editChild, getInitialChildren, removeChild } from './childrenController.js';

const two = {
  active: 'c1',
  children: [
    { id: 'c1', name: 'A', age: 3 },
    { id: 'c2', name: 'B', age: 6 },
  ],
};

afterEach(() => vi.unstubAllGlobals());

describe('childrenController', () => {
  it('edits a child without changing its id', () => {
    expect(editChild(two, 'c1', { name: 'C', age: 9 }).children[0]).toEqual({ id: 'c1', name: 'C', age: 9 });
  });

  it('falls back to another child when the active one is removed', () => {
    expect(removeChild(two, 'c1').active).toBe('c2');
    expect(removeChild(removeChild(two, 'c1'), 'c2').active).toBeNull();
  });

  it('keeps the good entries when one stored entry is broken', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({ active: 'x', children: [two.children[0], { id: 'x' }] }),
    });
    expect(getInitialChildren()).toEqual({ active: 'c1', children: [two.children[0]] });
  });

  it('moves what was saved with no profile onto the first child', () => {
    expect(adoptDefault({ default: { 'es.mesa': 1 } }, 'c1')).toEqual({ c1: { 'es.mesa': 1 } });
    expect(adoptDefault({ c2: {} }, 'c1')).toEqual({ c2: {} });
  });

  it('adds to a child that already has its own, and never overwrites it', () => {
    const ratings = { default: { 'es.mesa': 1, 'es.casa': -1 }, c1: { 'es.mesa': -2 } };
    expect(adoptDefault(ratings, 'c1')).toEqual({ c1: { 'es.mesa': -2, 'es.casa': -1 } });

    const water = { text: 'agua', lang: 'es' };
    const favorites = { default: [{ text: 'Agua', lang: 'es' }, { text: 'water', lang: 'en' }], c1: [water] };
    expect(adoptDefault(favorites, 'c1')).toEqual({ c1: [water, { text: 'water', lang: 'en' }] });
  });
});
