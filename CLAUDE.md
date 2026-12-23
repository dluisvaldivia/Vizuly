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
| Deepgram and voice tokens | `src/speech/CLAUDE.md` |
| Letter deck vocabulary, how to add a word | `docs/mazos-vocabulario.md` |
| Family accounts, sync and stories (Worker) | `worker/README.md` |
| Looks, colour tokens, type, logo | `DESIGN.md` |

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
- **Deepgram has no spending cap of any kind**, so the only limit on recordings is
  `DAILY_LIMIT` in `voiceBudget.ts`, and it is per browser. Do not raise it casually, and do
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

- **Automated browser tests can spend Deepgram credit** unless they block `api.deepgram.com`:
  recording new words is on by default and every fresh browser has a fresh daily limit.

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
  They change the **order** cards come up in (`orderByScore`, and "again" brings a card back
  three cards later) and which words a story practises (`storyWords.ts`). Never which words
  exist and never which pictogram a word shows. Not shown to the child: the adult panel has
  the counts.
- What is saved with no profile is keyed `default`, and `adoptDefault` hands it to the first
  child, whether that child is added here or arrives from the family account.

## Family accounts, sync and stories

- Optional and additive. Unset `VITE_SYNC_URL` or `VITE_GOOGLE_CLIENT_ID` and there is no
  sync or account UI. The microphone and new recordings need `VITE_SYNC_URL` only, and no
  sign-in. A dead Worker costs sync, new stories, the microphone and new recordings, never
  typing or the strip.
- Sign-in is closed: only `ALLOWED_EMAILS` and people they invite. Keep it that way.
- Sync is one record per child, rating, favourites list, correction and story, so two devices
  never overwrite each other's swipes. A deletion is a record too.
- Children's names are stored in the family's D1 database. They are never sent to the story
  model.
- Stories are written by `openai/gpt-oss-120b` on Groq (`worker/src/story.js`), on the free
  plan. The request carries no free text, the Worker checks every word against its own
  vocabulary and holds the daily limits, and the app needs a long press to ask.
- A story is one short sentence per line, in three sizes (`STORY_SIZES`). Making sense comes
  first: only 1, 2 or 3 words to reinforce are compulsory, the other practice words are used
  if they fit. The model may use any simple word: there is no word list, because "never use
  another noun" produced word salad. The prompt carries an example story, and the hero's name
  comes from a fixed list in `worker/src/storyHeroes.json` (the model once named one "Mira",
  like the verb).
- The Worker asks once more only if a word to reinforce is missing, and tells the adult which.
  Nothing checks for sense automatically: read real stories after any prompt change.
- The model writes a `plan` (the steps, or one line per episode) and `names` (one name per
  character and thing) before the story, and the Worker throws both away. Without the plan
  plots drifted; without names a cup became a glass mid-story. A plan line once leaked in
  as line one, so a line equal to a plan step is dropped.
- A short or medium story is 2 or 4 episodes of about ten sentences, each with its own want,
  problem and fix (`STORY_SIZES.parts`). One plot stretched to 22 or 40 sentences filled up
  with drift, and the drift is where it stopped making sense.
- Things only do what they really do. A practice word that does not fit the theme comes in
  an ordinary way: shoes under the sea were once used to open a starfish.
- `reasoning_effort: "high"` was tried and rejected: Groq's JSON check failed on most
  attempts, a short story took up to 6,700 tokens against the 8K a minute, and it was not
  better. Stay on medium.
- A required word's count is a target, not a quota: forcing it in made nonsense ("she gives
  her third fork to the rabbit"). At most two optional words, because the model otherwise
  used all of them, fitting or not.
- Present tense always, past and future optional, each used only where it makes sense in time.
  "One sentence in four in the past" made the model switch at random. Future is "va a" plus
  the verb.
- Pictures sit above the practised words only, never every word: arbitrary words have no
  checked symbol.
- `gpt-oss-20b` wrote Spanish that made no sense. The 120b model once wrote too little, which
  no longer matters now that stories are short.
- After editing a letter deck, run `node scripts/story-vocabulary.mjs` and redeploy the
  Worker. A test fails if the two drift apart.
- Never put the Google client id, the email list or an API key in a committed file.

## Settings, keys and publishing

| Name | Where it goes |
|---|---|
| `VITE_SYNC_URL` | `.env` and GitHub repository secrets |
| `VITE_GOOGLE_CLIENT_ID` | `.env` and GitHub repository secrets |
| `GOOGLE_CLIENT_ID`, `ALLOWED_EMAILS`, `GROQ_API_KEY`, `DEEPGRAM_API_KEY` | `wrangler secret put`, run inside `worker/` |

- A push to `main` publishes the app. The Worker is separate: `npx wrangler deploy` inside
  `worker/`, after any change there or to a letter deck.
- Everything starting with `VITE_` is copied as plain text into the published JavaScript, so
  no API key goes there. The Worker holds the Deepgram key and hands out 10 minute tokens.
- **Voice tokens need no sign-in, on purpose:** speech is for everybody for now. The origin
  check only stops other websites, not a script, and Deepgram has no spending cap. Requiring
  sign-in is the way to close that.
- Google sign-in works on `localhost:5173`, `localhost:5174` and the Pages site only.

## Looks

Warm (default) or calm, each light or dark, chosen in the adult panel. Tokens, type and logo
are in `DESIGN.md`. Every theme block in `_themes.scss` defines every colour, and pictograms
stay on white in all four.

## What is saved and synced

Profiles, ratings, favourites, corrections and stories. There is no history of cards looked
at or words said. The word to pictogram cache and the device settings are not synced.

## Not yet confirmed on real use

A story created from the app by a signed-in adult, sync onto a second real device, a real
tablet, a real microphone, and speech and recording with a real voice token.

## Commands

```
npm run dev       vite dev server
npm run build     production build
npm run lint      eslint
npm test          vitest
npm run deploy    build + publish to GitHub Pages
npm run voices    optionally pre-record words with Deepgram Aura-2 (costs money)
npm run audit:decks check every letter-card word against the live ARASAAC catalogue
node scripts/story-vocabulary.mjs   refresh the Worker's word list after a deck edit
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
