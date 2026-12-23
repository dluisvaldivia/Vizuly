/**
 * Which words a story practises, and where they appear in it.
 *
 * The swipes choose the words, never the model. Plain functions and plain data,
 * no React: the story Worker imports this too, so it stays free of anything
 * that only exists under Vite.
 */

import lemmasEs from './data/lemmas.es.json';
import lemmasEn from './data/lemmas.en.json';
import type { Lang } from './types';

export interface StoryWords {
  /** Words that came round "again". The story repeats these most. */
  reinforce: { word: string; score: number }[];
  /** Words the child knows, as easy ground around the hard ones. */
  familiar: string[];
  /** A few not yet rated. */
  fresh: string[];
}

/** How long a story is, and how many words it practises. */
export const STORY_SIZES = {
  // Few words to force: unrelated words that must all appear make nonsense.
  // A longer story is a chain of short episodes: one tiny plot stretched past about
  // ten sentences filled the rest with drift, and drift is where it stopped making sense.
  xs: { sentences: 10, parts: 1, reinforce: 1, familiar: 2, fresh: 2, unrated: 4, repeats: 2 },
  s: { sentences: 22, parts: 2, reinforce: 2, familiar: 3, fresh: 2, unrated: 5, repeats: 3 },
  m: { sentences: 40, parts: 4, reinforce: 3, familiar: 4, fresh: 3, unrated: 6, repeats: 4 },
};
export type StorySize = keyof typeof STORY_SIZES;

/**
 * The words for one story.
 *
 * `vocabulary` is the deck words this child is old enough for, so a story never
 * practises anything that is not on a card.
 */
export function pickStoryWords(
  scores: Record<string, number>,
  vocabulary: readonly string[],
  lang: Lang,
  size: StorySize,
  random: () => number = Math.random,
): StoryWords {
  const counts = STORY_SIZES[size];
  const shuffle = (words: readonly string[]) =>
    [...new Set(words)]
      .map((word) => ({ word, key: random() }))
      .sort((a, b) => a.key - b.key)
      .map(({ word }) => word);
  const shuffled = shuffle(vocabulary);

  const rated = shuffled
    .map((word) => ({ word, score: scores[`${lang}.${word}`] }))
    .filter((entry): entry is { word: string; score: number } => entry.score !== undefined);

  const reinforce = rated
    .filter((entry) => entry.score <= 0)
    .sort((a, b) => a.score - b.score)
    .slice(0, counts.reinforce);
  const familiar = rated
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, counts.familiar)
    .map((entry) => entry.word);
  const fresh = shuffled
    .filter((word) => scores[`${lang}.${word}`] === undefined)
    .slice(0, rated.length === 0 ? counts.unrated : counts.fresh);

  return { reinforce, familiar, fresh };
}

const LEMMAS: Record<Lang, Record<string, string>> = { es: lemmasEs, en: lemmasEn };
const ACCENTED: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };

/** The written forms that count as this word: itself, plurals, conjugations. */
function formsOf(word: string, lang: Lang): string[] {
  const forms = [word, `${word}s`, `${word}es`];
  if (lang === 'es') {
    if (word.endsWith('z')) forms.push(`${word.slice(0, -1)}ces`);
    // camión, camiones: the accent goes in the plural.
    forms.push(`${word.replace(/[áéíóú](?=[ns]$)/u, (vowel) => ACCENTED[vowel])}es`);
  } else if (word.endsWith('y')) {
    forms.push(`${word.slice(0, -1)}ies`);
  }
  for (const [form, lemma] of Object.entries(LEMMAS[lang])) {
    if (lemma === word && form !== '_comment') forms.push(form);
  }
  return forms;
}

export interface StoryPart {
  text: string;
  /** The practised word this piece of text is, or null for ordinary text. */
  word: string | null;
}

/** The text cut into ordinary pieces and practised words, in order. */
export function markWords(text: string, words: readonly string[], lang: Lang): StoryPart[] {
  const byForm = new Map<string, string>();
  for (const word of words) {
    for (const form of formsOf(word, lang)) {
      if (!byForm.has(form.toLowerCase())) byForm.set(form.toLowerCase(), word);
    }
  }
  if (byForm.size === 0) return [{ text, word: null }];

  // Longest first, and only whole words: "sol" is not inside "soldado".
  const pattern = [...byForm.keys()]
    .sort((a, b) => b.length - a.length)
    .map((form) => form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  return text
    .split(new RegExp(`(?<!\\p{L})(${pattern})(?!\\p{L})`, 'giu'))
    .map((piece, index) => ({ text: piece, word: index % 2 === 1 ? (byForm.get(piece.toLowerCase()) ?? null) : null }))
    .filter((part) => part.text !== '');
}

/** The words that never appear in the story. */
export function wordsMissing(paragraphs: readonly string[], words: readonly string[], lang: Lang): string[] {
  const found = new Set(markWords(paragraphs.join('\n'), words, lang).map((part) => part.word));
  return words.filter((word) => !found.has(word));
}

export interface StoryUnit {
  /** The practised word in this unit, or null. */
  word: string | null;
  parts: StoryPart[];
}

/**
 * A sentence cut at its spaces, so that a picture can sit over one word and the
 * line still wraps. Punctuation stays with the word it touches.
 */
export function layoutLine(text: string, words: readonly string[], lang: Lang): StoryUnit[] {
  const units: StoryUnit[] = [];
  let open = false;
  const add = (part: StoryPart) => {
    if (!open) {
      units.push({ word: null, parts: [] });
      open = true;
    }
    const unit = units[units.length - 1];
    unit.parts.push(part);
    unit.word ??= part.word;
  };
  for (const part of markWords(text, words, lang)) {
    if (part.word) {
      add(part);
      continue;
    }
    for (const piece of part.text.split(/(\s+)/u)) {
      if (/^\s+$/u.test(piece)) open = false;
      else if (piece) add({ text: piece, word: null });
    }
  }
  return units;
}
