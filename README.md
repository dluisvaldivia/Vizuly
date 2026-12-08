# Vizuly

**Speak or type a word, and see it as a picture.**

**Live site: [dluisvaldivia.github.io/Vizuly](https://dluisvaldivia.github.io/Vizuly/)**
(works on phone, tablet and desktop, nothing to install)

Vizuly is an AAC (augmentative and alternative communication) web app for children who do
not read yet, built first for a child with Down syndrome. A child says "quiero agua" and
immediately sees the matching pictograms, left to right. It works in Spanish and English.

This is a real daily-use tool for real children first and a portfolio project second, and
that priority shaped most of the design decisions below.

## Try it in 30 seconds

1. Open the [live site](https://dluisvaldivia.github.io/Vizuly/).
2. Type `quiero agua` (or `I want water`, using the flag button to switch language) and press enter.
3. Tap a picture to hear the word spoken, whole and then syllable by syllable.
4. Press the microphone and say a short sentence. Typing needs no microphone and no setup.

The adult settings are behind a deliberate long press on the title, so a child exploring
cannot wander into them.

## What it does

- **Sentence to symbols.** A sentence becomes a sequence of pictograms with function words
  removed, so "quiero el agua" shows `quiero` `agua`. Telegraphic output is correct AAC
  practice, not a shortcut.
- **Speech and typing, fully independent.** Live speech uses Deepgram. Typed text never
  depends on the speech connection, so if the microphone or network fails, the app still
  works.
- **Same word, same picture, forever.** Consistency is how a child learns the association,
  so every word-to-pictogram pair is cached on the device and read first.
- **Tap to hear.** Tapping a pictogram speaks the word from pre-generated audio clips, then
  breaks it into syllables (Spanish).
- **Letter cards.** Flash cards by letter, syllable count and age band, replacing the
  family's paper cards. Swipe or press "again" or "got it", and the cards that need another go
  come round sooner. Every word in every deck is checked against ARASAAC.
- **Game mode.** A "repeat after me" turn-taking game with no scores, timers or wrong answers.
- **Child profiles and favourites**, with an adult panel to correct any wrong picture.
- **Stories to read aloud**, written from the words the child has been practising, in a
  chosen theme and a length of 5, 10 or 15 minutes.
- **Optional family accounts.** Adults sign in with Google and share the same children,
  ratings, favourites, corrections and stories on any device.
- **Two looks**, warm or calm, each in light and dark.

## Design decisions worth knowing about

| Decision | Why |
|---|---|
| ARASAAC pictograms only, never AI-generated images | A generative model would draw a different "water" every time and break the learning. |
| A hand-written lemma and stopword map instead of an NLP library | ARASAAC finds `querer` but not `quiero`. A small curated map is debuggable by a human when one symbol is wrong. |
| Corrections instead of a ranking algorithm | A ranking heuristic was tried and fixed some words while breaking others. Wrong symbols get a one-line override. |
| Accents are never stripped | `sí` (yes) and `si` (if) differ by one accent, and one of them is a stopword. |
| No timers, scores, streaks or failure states | A child must never feel like they lost. There is no wrong answer. |
| Large touch targets, minimal text, WCAG 2.1 AA | The users often cannot read and have imprecise motor control. |
| Missing pictograms show a neutral placeholder | Never show nothing, never skip a word, never show a wrong symbol. |
| Works with no backend | The Worker is optional. A dead server can never take the picture strip down. |
| AI writes story text only, never pictures | Pictograms in a story are the same ARASAAC symbols as everywhere else. |

## Tech stack

- **Front end:** React 18, Vite, React Router (hash routing for GitHub Pages), plain SCSS
  with BEM class names, no CSS framework
- **Language:** TypeScript for the resolution engine, JavaScript for the UI
- **Pictograms:** [ARASAAC](https://arasaac.org) public API
- **Speech:** Deepgram (live speech to text, and text to speech for the word clips)
- **Backend:** Cloudflare Worker with a D1 database, Google sign-in, and story writing with
  an open model on Groq (see [worker/README.md](worker/README.md))
- **Quality:** Vitest (575 tests), ESLint, axe-core accessibility audit (0 violations, both
  looks in light and dark)
- **Deploy:** GitHub Pages, published by a GitHub Actions workflow on every push to `main`

## How it works

```
speech ─┐
        ├─→ tokenize ─→ lemmatise ─→ resolve ─→ pictogram strip
typing ─┘
```

1. **tokenize** splits the text and strips function words.
2. **lemmatise** rewrites conjugations (`quiero` to `querer`), because the ARASAAC search
   does not handle them.
3. **resolve** checks three layers and stops at the first hit:
   1. the localStorage cache, so a word always gives the same pictogram
   2. curated overrides, hand-verified fixes that beat the API
   3. the ARASAAC API, `bestsearch` then `search`

The engine lives in [src/aac/](src/aac/) and is kept free of UI code, so the resolution
logic can be swapped or moved to a server without touching the interface.

## Run it locally

```bash
git clone https://github.com/dluisvaldivia/Vizuly.git
cd Vizuly
npm install
npm run dev
```

Open the URL Vite prints (the app is served under `/Vizuly/`). Typing and pictograms need no
configuration at all.

To enable the microphone, add a Deepgram key to a `.env` file:

```
VITE_DEEPGRAM_API_KEY=your_key_here
```

To try family accounts and stories, also set `VITE_SYNC_URL` (your Worker's address) and
`VITE_GOOGLE_CLIENT_ID`. Without both, the app shows no account controls at all.

Never commit that file. Vite inlines `VITE_` variables into the built bundle, so a deployed
build publishes the key: keep a usage limit on the Deepgram project and rotate the key
periodically.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build |
| `npm test` | Run the Vitest suite |
| `npm run lint` | Run ESLint |
| `npm run deploy` | Build and publish to GitHub Pages |
| `npm run audit:decks` | Check every letter-card word against the live ARASAAC catalogue |
| `npm run voices` | Optionally pre-record words with Deepgram (costs money, try `-- --dry-run` first) |

## Documentation

Deeper notes live next to the code:

- [CLAUDE.md](CLAUDE.md): project rules and known traps
- [.claude/rules/](.claude/rules/): ARASAAC API contract, child UI and accessibility rules, roadmap
- [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md): who it is for and how it looks
- [worker/README.md](worker/README.md): accounts, sync and stories on Cloudflare
- [src/aac/CLAUDE.md](src/aac/CLAUDE.md): the resolution engine
- [src/speech/CLAUDE.md](src/speech/CLAUDE.md): Deepgram and the API key
- [docs/mazos-vocabulario.md](docs/mazos-vocabulario.md): how the letter deck vocabulary is built (in Spanish)

## Attribution

Pictogramas: Sergio Palao, ARASAAC, Gobierno de Aragón. Licensed
[CC BY-NC-SA](https://creativecommons.org/licenses/by-nc-sa/4.0/). Non-commercial use only.

---

**Live site: [dluisvaldivia.github.io/Vizuly](https://dluisvaldivia.github.io/Vizuly/)**
