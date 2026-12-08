# Vizuly Worker

Family accounts, sync between devices, and stories. Run these from `worker/`.

## First setup

```
npx wrangler d1 execute vizuly --remote --file=schema.sql
npx wrangler secret put GOOGLE_CLIENT_ID    # the OAuth web client id
npx wrangler secret put ALLOWED_EMAILS      # comma separated, who may sign in first
npx wrangler secret put GROQ_API_KEY        # for stories
npx wrangler deploy
```

`ALLOWED_EMAILS` are the adults who may create a family, invite others and delete
data. Anyone they invite from the app can sign in too. Nobody else can.

## After changing the code or a letter deck

```
node ../scripts/story-vocabulary.mjs   # only after a deck change
npx wrangler deploy
```

## Running it locally

Put the three secrets in `worker/.dev.vars` (ignored by git), one `NAME=value`
per line, then:

```
npx wrangler d1 execute vizuly --local --file=schema.sql
npx wrangler dev
```

and point the app at it with `VITE_SYNC_URL=http://localhost:8787`.

## Costs

Story limits are in `src/story.js`: 30 story minutes a day per family, 90 across
all families. Stories are written by `openai/gpt-oss-20b` on Groq. The free plan costs nothing and has
its own per-minute and per-day limits; on a paid plan, set a monthly limit under
Settings, Billing, Limits.

## Logs

```
npx wrangler tail
```
