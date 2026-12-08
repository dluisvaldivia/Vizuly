/**
 * The list of words the story Worker accepts: every word on a letter card.
 *
 * Run after editing a deck, then redeploy the Worker:
 *   node scripts/story-vocabulary.mjs
 * A test fails if this is forgotten.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const vocabulary = {};
for (const lang of ['es', 'en']) {
  const folder = new URL(`src/aac/data/letters/${lang}/`, root);
  const words = readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .flatMap((file) => JSON.parse(readFileSync(new URL(file, folder), 'utf8')).words.map((w) => w.word));
  vocabulary[lang] = [...new Set(words)].sort();
}
writeFileSync(new URL('worker/src/vocabulary.json', root), `${JSON.stringify(vocabulary)}\n`);
console.log(`es: ${vocabulary.es.length} words, en: ${vocabulary.en.length} words`);
