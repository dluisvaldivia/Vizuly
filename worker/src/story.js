/**
 * Stories written from the words a child has been practising.
 *
 * This spends money, so it is deliberately narrow. A request carries NO free
 * text: only a length, a theme id, a language, an age band and words that are
 * already on the letter cards. Anything else is refused, so the endpoint cannot
 * be used to ask the model anything. No child's name is ever sent.
 */

import themes from '../../src/aac/data/storyThemes.json';
import { wordsMissing } from '../../src/aac/storyWords.ts';
import vocabulary from './vocabulary.json';

/** The cheapest production model on Groq that can return structured JSON. */
const MODEL = 'openai/gpt-oss-20b';
const API_URL = 'https://api.groq.com/openai/v1/chat/completions';

/** Per read-aloud length: words asked for, hard output ceiling, repeats. */
export const LENGTHS = {
  5: { words: 600, maxTokens: 3000, repeats: 3 },
  10: { words: 1200, maxTokens: 5500, repeats: 5 },
  15: { words: 1800, maxTokens: 8000, repeats: 7 },
};
/** Story minutes per day: one family, and every family together. */
export const FAMILY_DAILY_MINUTES = 30;
export const TOTAL_DAILY_MINUTES = 90;
/** A lock left behind by a crashed request frees itself after this long. */
const LOCK_MS = 3 * 60 * 1000;

const LIMITS = { reinforce: 6, familiar: 5, fresh: 6 };
const LANGUAGES = { es: 'Spanish as spoken in Spain', en: 'British English' };
const BANDS = { 3: '3 to 5', 6: '6 to 8', 9: '9 to 11' };
const KNOWN = { es: new Set(vocabulary.es), en: new Set(vocabulary.en) };

/** The request, rebuilt from known values only, or null if anything is off. */
export function readStoryRequest(body) {
  const { lang, age, minutes, theme, reinforce = [], familiar = [], fresh = [] } = body ?? {};
  if (!Object.hasOwn(LANGUAGES, lang) || !Object.hasOwn(BANDS, age)) return null;
  if (!Object.hasOwn(LENGTHS, minutes) || !themes.some((t) => t.id === theme)) return null;
  const lists = { reinforce, familiar, fresh };
  for (const [name, list] of Object.entries(lists)) {
    if (!Array.isArray(list) || list.length > LIMITS[name]) return null;
  }
  const known = (word) => typeof word === 'string' && KNOWN[lang].has(word);
  if (!reinforce.every((r) => known(r?.word) && Number.isInteger(r.score) && r.score >= -3 && r.score <= 3)) {
    return null;
  }
  if (!familiar.every(known) || !fresh.every(known)) return null;
  if (reinforce.length + familiar.length + fresh.length === 0) return null;
  return {
    lang,
    age: Number(age),
    minutes: Number(minutes),
    theme,
    reinforce: reinforce.map(({ word, score }) => ({ word, score })),
    familiar: [...familiar],
    fresh: [...fresh],
  };
}

/** What each word is asked to do. A lower score repeats more often. */
export function practicePlan(request) {
  const { repeats } = LENGTHS[request.minutes];
  return [
    ...request.reinforce.map(({ word, score }) => ({ word, times: repeats + Math.max(0, -score) })),
    ...[...request.familiar, ...request.fresh].map((word) => ({ word, times: 2 })),
  ];
}

export function buildPrompt(request) {
  const theme = themes.find((t) => t.id === request.theme);
  return {
    system: [
      'You write stories that a parent reads aloud to a child who is learning words with picture cards.',
      `Write in ${LANGUAGES[request.lang]}.`,
      `The child is ${BANDS[request.age]} years old: short, simple sentences and everyday words around the practice words.`,
      'Keep it warm and safe, with a happy ending. Nothing frightening, violent or adult. A spooky theme is silly and friendly.',
      'Invent a hero with a simple name.',
      'Write each practice word in the form given, or its plain plural, so the child recognises it.',
      'Give a short title and split the story into paragraphs of two to four sentences, in plain text.',
    ].join('\n'),
    user: [
      `Theme: ${theme.prompt}`,
      // A paragraph count holds the model to the length far better than words alone.
      `Length: about ${LENGTHS[request.minutes].words} words, so write ${LENGTHS[request.minutes].words / 40} paragraphs. Do not end early.`,
      '',
      'Practice words. Use each at least this many times, spread through the story:',
      ...practicePlan(request).map(({ word, times }) => `- ${word}: ${times}`),
    ].join('\n'),
  };
}

export class StoryError extends Error {
  /** `billed` false means the model was never charged for, so refund. */
  constructor(code, status, billed = true) {
    super(code);
    this.code = code;
    this.status = status;
    this.billed = billed;
  }
}

async function askModel(request, apiKey) {
  const prompt = buildPrompt(request);
  let response;
  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        max_completion_tokens: LENGTHS[request.minutes].maxTokens,
        // Reasoning counts toward the ceiling, and a story needs little of it.
        reasoning_effort: 'low',
        include_reasoning: false,
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'story',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                paragraphs: { type: 'array', items: { type: 'string' } },
              },
              required: ['title', 'paragraphs'],
              additionalProperties: false,
            },
          },
        },
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
      }),
    });
  } catch {
    throw new StoryError('model_unavailable', 502, false);
  }
  if (!response.ok) {
    // The status and body say why (bad key, rate limit). Visible in wrangler tail.
    console.error('story model error', response.status, await response.text());
    // The free plan allows only so many words a minute.
    if (response.status === 429) throw new StoryError('model_busy', 429, false);
    throw new StoryError('model_unavailable', 502, false);
  }

  const choice = (await response.json()).choices?.[0];
  if (choice?.finish_reason !== 'stop') throw new StoryError('story_unfinished', 502);
  const text = choice.message.content;
  try {
    const story = JSON.parse(text);
    const paragraphs = story.paragraphs.filter((p) => typeof p === 'string' && p.trim());
    if (typeof story.title !== 'string' || paragraphs.length === 0) throw new Error('shape');
    return { title: story.title, paragraphs };
  } catch {
    throw new StoryError('story_unfinished', 502);
  }
}

/** The story, asked for a second time if a word to practise was left out. */
async function writeStory(request, apiKey) {
  const required = request.reinforce.map((r) => r.word);
  const missingFrom = (story) => wordsMissing(story.paragraphs, required, request.lang);

  const first = await askModel(request, apiKey);
  const firstMissing = missingFrom(first);
  if (firstMissing.length === 0) return { ...first, missing: [] };

  const second = await askModel(request, apiKey).catch(() => null);
  const secondMissing = second ? missingFrom(second) : null;
  return second && secondMissing.length < firstMissing.length
    ? { ...second, missing: secondMissing }
    : { ...first, missing: firstMissing };
}

/** Adds the minutes only if that stays within the limit. One statement. */
async function reserve(db, day, scope, minutes, limit) {
  const result = await db
    .prepare(
      `INSERT INTO usage (day, scope, minutes) VALUES (?, ?, ?)
       ON CONFLICT (day, scope) DO UPDATE SET minutes = minutes + excluded.minutes
       WHERE minutes + excluded.minutes <= ?`,
    )
    .bind(day, scope, minutes, limit)
    .run();
  return result.meta.changes > 0;
}

function refund(db, day, scope, minutes) {
  return db
    .prepare('UPDATE usage SET minutes = minutes - ? WHERE day = ? AND scope = ?')
    .bind(minutes, day, scope)
    .run();
}

export async function createStory(env, familyId, body, now = Date.now()) {
  const request = readStoryRequest(body);
  if (!request) throw new StoryError('bad_request', 400);
  if (!env.GROQ_API_KEY) throw new StoryError('stories_not_configured', 503);

  const db = env.DB;
  const lock = await db
    .prepare('UPDATE families SET story_lock = ? WHERE id = ? AND story_lock < ?')
    .bind(now + LOCK_MS, familyId, now)
    .run();
  if (lock.meta.changes === 0) throw new StoryError('story_in_progress', 429);

  const day = new Date(now).toISOString().slice(0, 10);
  const { minutes } = request;
  try {
    if (!(await reserve(db, day, familyId, minutes, FAMILY_DAILY_MINUTES))) {
      throw new StoryError('daily_limit', 429);
    }
    if (!(await reserve(db, day, '*', minutes, TOTAL_DAILY_MINUTES))) {
      await refund(db, day, familyId, minutes);
      throw new StoryError('daily_limit', 429);
    }
    try {
      return await writeStory(request, env.GROQ_API_KEY);
    } catch (error) {
      if (error instanceof StoryError && !error.billed) {
        await refund(db, day, familyId, minutes);
        await refund(db, day, '*', minutes);
      }
      throw error;
    }
  } finally {
    await db.prepare('UPDATE families SET story_lock = 0 WHERE id = ?').bind(familyId).run();
  }
}
