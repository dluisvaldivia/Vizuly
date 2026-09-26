# Vizuly

An AAC pictogram app. A child speaks a word or short sentence and immediately sees the
matching ARASAAC pictogram sequence.

Built for a child with Down syndrome. **Real daily-use tool for real children first,
portfolio piece second.** When a choice is between "works every single time" and
"looks impressive" or "is architecturally elegant", the child wins.

## Non-negotiable rules

1. **ARASAAC pictograms only, never generated images.** The same word must produce the exact
   same symbol every time. That consistency *is* the learning mechanism; a generative model
   destroys the association being built. Does not get revisited.
2. **A sentence resolves to a symbol sequence, not one image.** Function words stripped.
   Telegraphic output is correct AAC output, not a compromise.
3. **Cache-first resolution, always.** Every `word -> pictogram_id` pair is written to
   localStorage and read from it first. Hard requirement, not an optimisation. No expiry.
4. **Never show nothing, never silently skip a word, never show a wrong symbol.** Misses get
   a clear neutral placeholder.
5. **Typed text never depends on the speech connection.** It is a first-class input path,
   not a fallback.
6. **ARASAAC attribution stays visible in the UI.** CC BY-NC-SA, non-commercial only.

## Where things are documented

| Topic | File |
|---|---|
| ARASAAC API contract, verified | `.claude/rules/ARASAAC-API.md` |
| Child UI, styling, accessibility | `.claude/rules/UI-ACCESSIBILITY.md` |
| Scope, build order, v2, deploy | `.claude/rules/ROADMAP.md` |
| Resolution engine | `src/aac/CLAUDE.md` |
| Deepgram and the API key | `src/speech/CLAUDE.md` |
| Letter deck vocabulary, how to add a word | `docs/mazos-vocabulario.md` |

## Traps to know before you touch anything

- **A missing pictogram is HTTP 404, not an empty array.** Treat it as a miss, not an error.
- **`bestsearch/papá` returns a potato**, via accent collision with "papa". Already fixed by
  `{ "papá": 31146 }` in `src/aac/data/overrides.es.json`. Other accent collisions are
  likely: fix them the same way, never with a ranking change.
- **Accents are preserved, never stripped.** `sí` (yes) is core vocabulary and one accent
  from `si` (if), which is a stopword. Stripping accents makes the child say "yes" and get
  nothing. `PROTECTED_WORDS` in `lexicon.ts` enforces this structurally.
- **Deepgram's `connect()` returns a CLOSED socket.** You must call `socket.connect()` after
  registering handlers. Omitting it fails silently: no error, no open event, and a mic button
  that looks like it works while nothing transmits.
- **Deepgram needs an explicit `CloseStream` on stop**, or the child's last utterance is
  never flushed and is silently lost.
- **Do not add a ranking heuristic.** One was tried and rejected: it fixed some words and
  broke others. Wrong symbols get an overrides entry, or a correction pinned in the app.
- **Adult corrections live in `corrections.ts`, not `cache.ts`.** They outrank the cache in
  `resolve()` and survive "clear saved pictograms". An adult can also mark a word `ignore`,
  which drops it like a stopword, except that `PROTECTED_WORDS` still wins.
- **The image URL in the original brief is wrong.** Correct pattern is in the ARASAAC rules
  file. Sizes 300, 500, 2500 only.
- **Tapping a pictogram says the word out loud**, whole and then syllable by syllable, from
  clips generated ahead of time. A long press still opens the fix dialog and never speaks.
- **Deepgram has no spending cap of any kind**, so the only limit is `DAILY_LIMIT` in
  `voiceBudget.ts`, and it is per browser on a public site. Do not raise it casually, and do
  not hook `npm run voices` into `npm run build`: CI would need the key and would bill on
  every push.
- **A word is recorded when it appears in the strip, not when it is tapped.** Aura takes 0.8
  to 2 seconds, measured, and a child must never wait after touching something.
- **Sixteen words are never split into syllables**, because an isolated syllable starting with
  a single r turns into the trill: "quie-rro". Every punctuation workaround was tried against
  the live API and none works. See `canSplitAloud`.
- **Spanish syllable rules live in `src/aac/syllables.ts` and are shared** by the generator
  and the browser fallback. English deliberately does not split: it needs a dictionary, and a
  wrong split spoken aloud teaches the child something false.
- **Every deck word must resolve to a pictogram, and `npm run audit:decks` is what proves it.**
  78 Spanish deck words once resolved to nothing, so the card showed "?" forever, and ten more
  resolved to something a child must not see. ARASAAC tags its own catalogue, so `pipa` came
  back `smoking`/`drugs` and `vino` came back `alcoholism`. Run the audit after editing a deck.
- **A deck word's age band is how familiar the CONCEPT is, never how long the word is.**
  Conflating the two once put every long word in band 9, `ambulancia` and `aguacate` included,
  and left band 3 with no four-syllable cards at all. The two are independent axes.
- **Spanish spelling is not substring matching.** `c` before a/o/u is the `k` deck, `c` before
  e/i is `z-c`, and `ch` has its own. Same split for ga/go/gu against ge/gi, and for initial
  or doubled `r` against a single `r` between vowels. A naive `includes()` put `lechuga` in the
  `z-c` deck. `trabadas` means a closed syllable, so ask `syllabify`, do not guess.
- **English deck placement and syllable counts cannot be computed at all.** The decks ask for
  "short a only", "hard c only", "no silent k", "the s sound but not z", none of which follow
  from the spelling. Place an English word by its initial sound, by hand, and write its
  syllable count by hand too.
- **`GET /api/pictograms/all/{lang}` returns the whole catalogue in one request**, 13,827
  pictograms with `keywords`, `categories`, `tags` and `meaning`, the dictionary definition.
  `meaning` is the only thing that separates `bota` 5401, "odre pequeño de vino", from `bota`
  8299, "calzado que resguarda el pie". Identical labels, different drawings: to judge a
  symbol you have to look at it.

## Profiles, age bands and ratings

- Children live in `vizuly.children.v1` (`src/controllers/childrenController.js`), one active
  at a time. No children means an unnamed child at band 3. A child's name appears only in
  game mode labels, never in code, comments, tests or docs.
- The age band (3, 6 or 9, meaning 3 to 5, 6 to 8, 9 to 11) filters **letter cards only**,
  via `DeckWord.age` (absent means 3). It never changes what the strip resolves. The band is
  about the concept, not the word: `ambulancia` has four syllables and is band 3. Syllable
  count is a separate filter, and the chips come from the data, so a band sees a syllable
  length only if some word in that band has it.
- Swipe ratings live in `vizuly.ratings.v1`, keyed by child then `lang.word`, clamped -3..3.
  They only change the **order** cards come up in (`orderByScore`), never which words exist
  and never which pictogram a word shows. They are not shown to the child.

## Commands

```
npm run dev       vite dev server
npm run build     production build
npm run lint      eslint
npm test          vitest
npm run deploy    build + publish to GitHub Pages
npm run voices    optionally pre-record words with Deepgram Aura-2 (costs money)
npm run audit:decks check every letter-card word against the live ARASAAC catalogue
```

Words are normally recorded on demand, in the browser, the first time they appear, and then
kept on that device forever. `npm run voices` is the optional way to make chosen words ship
with the app and be free for everyone: it reads `src/speech/data/vocabulary.es.json` and
writes committed MP3s into `public/voices/`. It is deliberately NOT part of the build, so
building and deploying need no key and spend nothing. Try `npm run voices -- --dry-run`
first: it prints the exact cost and calls nothing.

## Working agreements

- **Ask before adding any dependency.** No exceptions, including dev dependencies.
- **Never use em dashes** in any output, code, comment, or documentation. Use commas,
  colons, or plain hyphens.
- **Never mention Claude, Anthropic, or any AI tool in git commit messages.** No
  `Co-Authored-By` trailer, no "Generated with" footer, no attribution of any kind. Commits
  are authored by the repository owner alone. This overrides the assistant's default
  commit-trailer behaviour, which would otherwise add one automatically. 
