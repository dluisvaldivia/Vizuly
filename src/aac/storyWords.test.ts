import { describe, it, expect } from 'vitest';
import { markWords, pickStoryWords, wordsMissing } from './storyWords';

const vocabulary = ['mesa', 'sol', 'agua', 'camión', 'pez', 'luna', 'casa', 'ojo'];

describe('pickStoryWords', () => {
  it('reinforces the lowest scores and keeps the known ones as easy ground', () => {
    const picked = pickStoryWords({ 'es.mesa': -1, 'es.sol': -3, 'es.agua': 2, 'es.pez': 3 }, vocabulary, 'es');
    expect(picked.reinforce).toEqual([
      { word: 'sol', score: -3 },
      { word: 'mesa', score: -1 },
    ]);
    expect(picked.familiar).toEqual(['pez', 'agua']);
    expect(picked.fresh).toHaveLength(2);
  });

  it('builds on deck words when nothing is rated', () => {
    const picked = pickStoryWords({}, vocabulary, 'es');
    expect(picked.reinforce).toEqual([]);
    expect(picked.fresh).toHaveLength(6);
  });

  it('never picks a word outside the vocabulary or from the other language', () => {
    const picked = pickStoryWords({ 'es.dragón': -3, 'en.sol': -3 }, ['sol'], 'es');
    expect(picked.reinforce).toEqual([]);
    expect(picked.fresh).toEqual(['sol']);
  });
});

describe('markWords', () => {
  it('finds plurals, accent changes and conjugations, whole words only', () => {
    expect(wordsMissing(['Los camiones y los peces.'], ['camión', 'pez'], 'es')).toEqual([]);
    expect(wordsMissing(['El soldado.'], ['sol'], 'es')).toEqual(['sol']);
    expect(wordsMissing(['Quiero más.'], ['querer'], 'es')).toEqual([]);
  });

  it('keeps the whole text, marking only the practised words', () => {
    const parts = markWords('La Mesa azul.', ['mesa'], 'es');
    expect(parts.map((p) => p.text).join('')).toBe('La Mesa azul.');
    expect(parts.filter((p) => p.word)).toEqual([{ text: 'Mesa', word: 'mesa' }]);
  });
});
