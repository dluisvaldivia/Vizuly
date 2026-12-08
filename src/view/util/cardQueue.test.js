import { describe, it, expect } from 'vitest';
import { startQueue, advance, goBack } from './cardQueue.js';

const words = ['a', 'b', 'c', 'd', 'e', 'f'];

describe('cardQueue', () => {
  it('sends a known card to the back', () => {
    expect(advance(startQueue(words), 1).list).toEqual(['b', 'c', 'd', 'e', 'f', 'a']);
  });

  it('brings an "again" card back after three others', () => {
    expect(advance(startQueue(words), -1).list).toEqual(['b', 'c', 'd', 'a', 'e', 'f']);
  });

  it('never repeats an "again" card straight away when there is another', () => {
    expect(advance(startQueue(['a', 'b']), -1).list).toEqual(['b', 'a']);
  });

  it('goes back to exactly where it was', () => {
    const moved = advance(advance(startQueue(words), -1), 1);
    expect(goBack(goBack(moved)).list).toEqual(words);
    expect(goBack(startQueue(words)).list).toEqual(words);
  });
});
