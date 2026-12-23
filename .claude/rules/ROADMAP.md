# Scope and roadmap

## v1 in scope

- Two first-class input paths: Deepgram live speech, and typed text
- Spanish and English from day one
- Tokenise, strip function words, resolve each remaining word, render the sequence left to right
- Hand-written stopword and lemma JSON per language
- localStorage cache
- Miss placeholder
- Fully responsive

## v1 explicitly out of scope

Do not build these:

- Any Python backend
- Embeddings or vector search
- Any generative image fallback
- Sign language
- Progress tracking, scoring, timers, streaks. Child profiles and swipe ratings are not
  this: they are never shown to the child, only reorder letter cards and choose story words,
  and an adult can clear them. (Adult accounts were added after v1, see below.)

Do not add spaCy or compromise.js. For a closed child vocabulary a curated map beats a full
NLP library, and it is debuggable by a human at 11pm when a symbol is wrong.

## Build order

**v1 is complete.** All phases below are built and verified. What remains is your
confirmation on a real device with a real microphone, see "Not yet verified" at the end.

Phase 0 is complete: dependencies, `.env`, git, tsconfig, Vite `base`, HashRouter.

1. **Engine core.** `types.ts`, `lexicon.ts` (stopword + lemma JSON per language),
   `tokenize.ts`. Unit tests for `tokenize.ts`.
2. **Resolution.** `arasaac.ts` client (404 as miss, not an error) and `resolve.ts` with the
   three-layer lookup. Unit tests for `resolve.ts` with the client mocked.
3. **Hook and typed input.** `useAac.ts`, plus the typed-text path and the pictogram strip
   rendered end to end. **First point at which the app is usable by the child**, with zero
   speech code involved.
4. **Speech.** `SpeechSource` interface with the single Deepgram implementation behind it.
   Visible listening indicator. Connection failure must leave the typed path fully working.
5. **Child UI and adult gate.** Large targets, minimal text, adult gesture guarding settings
   and the language toggle, persisted language, visible attribution.
6. **Accessibility pass and deploy.** WAVE audit, then `npm run deploy` verified as a
   genuine one-command operation.

## v2 direction

Design with these in mind. **Do not build them in v1.**

A Python backend adding: spaCy lemmatisation replacing the hand-written lemma map; vector
search over ARASAAC labels for out-of-vocabulary words; confidence scoring with
threshold-based placeholder fallback; correction persistence in SQLite synced across devices
via a short session code; session logging for therapist review; Deepgram proxied server-side
so the key never reaches the bundle; and a generative image fallback for zero-match words
that is permanently cached, so that even the generated image is always the same one.

The only obligation this creates on v1: keep `resolve(word, lang)` clean enough that the
migration is a one-file change touching no UI code.

### The backend, built

A Cloudflare Worker in `worker/` with a D1 database, at
`https://vizuly-sync.vizuly.workers.dev`. It replaced the pairing-code sync, and it is the
whole backend: Workers do not sleep, there is no OS to maintain, and the free tier covers a
family many times over.

- **Adults sign in with Google. A family shares the children.** Only listed addresses and
  their invitees can sign in.
- **Sync is per record** (child, rating, favourites, correction, story), with revisions and
  tombstones. First sign-in merges: what is only on the device goes up, and where both have a
  record the account wins.
- **Stories** are written by `gpt-oss-120b` on Groq from a short list of words built from the
  swipes, with each practised word shown under its pictogram. The key is held as a Worker
  secret and the daily limits are in `worker/src/story.js`.
- **`VITE_SYNC_URL` and `VITE_GOOGLE_CLIENT_ID` switch it on.** CI reads both from GitHub
  repository secrets.
- **The backend is additive and must never be load-bearing.** Rule 3 (cache-first) and rule 5
  (typed text never depends on the speech connection) mean the child's app works with no
  network.
- **Not synced:** the word to pictogram cache, which is derivable and whose job is to be
  local, and the look, theme and microphone settings, which belong to the device.

The Worker also holds the Deepgram key and hands out short-lived voice tokens, with no
sign-in. Anything
added here must not depend on a host that sleeps.

## Deployment

```
npm run deploy    build + publish to GitHub Pages
```

Must stay a genuine one-command operation. Do not add manual steps.

Vite `base` is `/Vizuly/` to match the GitHub Pages repo path. The router is `HashRouter`,
chosen because it needs no `404.html` redirect hack on GitHub Pages. Do not switch back to
`BrowserRouter` without also solving the deep-link 404 problem.

## Not yet verified

Everything below was tested with synthesized audio and a headless browser, which is as far
as automation reaches. These need a human:

- **A real microphone.** The Deepgram path was verified end to end by feeding real Spanish
  speech (generated via Deepgram TTS) through the app's own `createDeepgramSource`, with the
  browser audio APIs stubbed. It transcribed correctly. What is untested is `getUserMedia`
  against actual hardware, and how well nova-2 handles a particular child's articulation.
- **The child.** Pictogram choices that look right to an adult may not read to a child.
  Wrong symbols get an entry in `src/aac/data/overrides.*.json`, never a ranking change.
- **A real tablet.** Touch targets pass the 44px WCAG minimum in a 412px viewport, but
  "large enough for a child's hands" is a judgement only you can make.
- **WAVE.** The audit was done with axe-core (0 violations across 5 states, both themes)
  plus manual keyboard checks. CLAUDE.md specifies WAVE; run it against the deployed URL to
  close that out formally.

## Verified during the build

- ARASAAC resolution against the live API: 40/40 core vocabulary words, image URLs return
  real PNGs, misses return 404 and render placeholders.
- The cache consistency guarantee: every phrase re-resolves entirely from cache on a second
  run, so ARASAAC re-ranking cannot change a symbol the child has already learned.
- Deepgram live transcription of real Spanish speech through the app's own module.
- axe-core WCAG 2.1 AA: 0 violations in light and dark, empty and populated, adult panel open.
- Keyboard: adult gate reachable and operable, Escape closes, focus moves into the dialog.
- Child protection: a short tap on the title does NOT open settings, only a long press does.
- Family sync between separate browsers against the real Worker code run locally: merge,
  offline then reconnect, saved stories readable offline. The story model was faked.
- axe-core WCAG 2.1 AA: 0 violations in both looks, light and dark, on every screen.

Still unverified after that work: a real Google sign-in and a real generated story, which
need the Worker's secrets.
