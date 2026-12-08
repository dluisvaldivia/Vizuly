import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import vocabulary from './vocabulary.json';

describe('story vocabulary', () => {
  it.each(['es', 'en'])('matches the %s letter decks (run scripts/story-vocabulary.mjs)', (lang) => {
    const folder = new URL(`../../src/aac/data/letters/${lang}/`, import.meta.url);
    const words = readdirSync(folder).flatMap((file) =>
      JSON.parse(readFileSync(new URL(file, folder), 'utf8')).words.map((w) => w.word),
    );
    expect(vocabulary[lang]).toEqual([...new Set(words)].sort());
  });
});
