/**
 * Stories written from the words a child has been practising.
 *
 * This spends money, so it is deliberately narrow. A request carries NO free
 * text: only a size, a theme id, a language, an age band, tenses and words that
 * are already on the letter cards. Anything else is refused, so the endpoint cannot
 * be used to ask the model anything. No child's name is ever sent.
 */

import themes from '../../src/aac/data/storyThemes.json';
import { STORY_SIZES, wordsMissing } from '../../src/aac/storyWords.ts';
import heroes from './storyHeroes.json';
import vocabulary from './vocabulary.json';

/** The 20b model wrote Spanish stories that made no sense, so this is the 120b. */
const MODEL = 'openai/gpt-oss-120b';
const API_URL = 'https://api.groq.com/openai/v1/chat/completions';

/** Hard output ceiling per size. Reasoning counts toward it too. */
/**
 * Hard output ceiling per size, reasoning included. A medium story was measured at
 * 4,600. The free plan allows 8K tokens a minute, so a story and its prompt must
 * fit in that.
 */
const MAX_TOKENS = { xs: 3000, s: 4500, m: 7000 };
/** Stories a day: one family, and every family together. */
export const FAMILY_DAILY = 10;
export const TOTAL_DAILY = 30;
/** A lock left behind by a crashed request frees itself after this long. */
const LOCK_MS = 3 * 60 * 1000;

const LIMITS = { reinforce: 6, familiar: 5, fresh: 6 };
const TENSES = ['past', 'future'];
/** What a good story sounds like. A model copies an example better than a rule. */
const EXAMPLES = {
  es: [
    'Tito tiene un globo.',
    'El globo es rojo.',
    'Tito juega con el globo.',
    'El globo sube al árbol.',
    '¿Dónde está el globo?',
    'El globo está en el árbol.',
    'Tito no puede subir.',
    'Mamá ayuda a Tito.',
    'Tito tiene su globo.',
    'Tito está muy feliz.',
  ],
  en: [
    'Tito has a balloon.',
    'The balloon is red.',
    'Tito plays with the balloon.',
    'The balloon goes up a tree.',
    'Where is the balloon?',
    'The balloon is in the tree.',
    'Tito cannot climb up.',
    'Mum helps Tito.',
    'Tito has his balloon.',
    'Tito is very happy.',
  ],
};
const GOING_TO = { es: '"va a" or "van a" followed by the verb', en: '"is going to" or "are going to" followed by the verb' };
const LANGUAGES = { es: 'Spanish as spoken in Spain', en: 'British English' };
const BANDS = { 3: '3 to 5', 6: '6 to 8', 9: '9 to 11' };
const KNOWN = { es: new Set(vocabulary.es), en: new Set(vocabulary.en) };

/** The request, rebuilt from known values only, or null if anything is off. */
export function readStoryRequest(body) {
  const { lang, age, size, theme, tenses = [], reinforce = [], familiar = [], fresh = [] } = body ?? {};
  if (!Object.hasOwn(LANGUAGES, lang) || !Object.hasOwn(BANDS, age)) return null;
  if (!Object.hasOwn(STORY_SIZES, size) || !themes.some((t) => t.id === theme)) return null;
  if (!Array.isArray(tenses) || !tenses.every((t) => TENSES.includes(t))) return null;
  const lists = { reinforce, familiar, fresh };
  for (const [name, list] of Object.entries(lists)) {
    if (!Array.isArray(list) || list.length > LIMITS[name]) return null;
  }
  const onACard = (word) => typeof word === 'string' && KNOWN[lang].has(word);
  if (!reinforce.every((r) => onACard(r?.word) && Number.isInteger(r.score) && r.score >= -3 && r.score <= 3)) {
    return null;
  }
  if (!familiar.every(onACard) || !fresh.every(onACard)) return null;
  if (reinforce.length + familiar.length + fresh.length === 0) return null;
  return {
    lang,
    age: Number(age),
    size,
    theme,
    tenses: TENSES.filter((t) => tenses.includes(t)),
    reinforce: reinforce.map(({ word, score }) => ({ word, score })),
    familiar: [...familiar],
    fresh: [...fresh],
  };
}

/**
 * The words the story must have. Forcing a word in more often than the plot
 * wants made nonsense ("she gives her third fork to the rabbit"), so the count
 * is a target, and the check only asks that the word appears.
 */
export function practicePlan(request) {
  const { repeats } = STORY_SIZES[request.size];
  return request.reinforce.map(({ word }) => ({ word, times: repeats }));
}

/** Practised if they fit the story, left out if they do not. */
const optionalWords = (request) => [...request.familiar, ...request.fresh];

/**
 * Tenses where they make sense in time. "One sentence in four in the past" made
 * the model switch tense at random, which reads as a mistake.
 */
function tenseLine({ tenses, lang }) {
  if (tenses.length === 0) return 'Write in the present tense only.';
  const extra = [
    tenses.includes('past')
      ? 'use the simple past in a few sentences about something that already happened, such as what the hero did earlier or what someone remembers'
      : null,
    tenses.includes('future')
      ? `use ${GOING_TO[lang]} in a few sentences about something the hero plans to do next`
      : null,
  ].filter(Boolean);
  return `Tell the story in the present tense, and ${extra.join(', and ')}. Never switch tense without a reason in time.`;
}

export function buildPrompt(request, hero) {
  const theme = themes.find((t) => t.id === request.theme);
  const { sentences, parts } = STORY_SIZES[request.size];
  const must = practicePlan(request);
  const optional = optionalWords(request);
  return {
    system: [
      'You write short, simple stories that a parent reads aloud to a child who is learning words with picture cards.',
      `Write in ${LANGUAGES[request.lang]}. The child is ${BANDS[request.age]} years old.`,
      'The story must make sense to a five-year-old.',
      ...(parts === 1
        ? [
            'First write "plan": the story in 5 to 7 short steps, in order: who the hero is and where, what the hero wants, the one small problem, what the hero tries, how it works out, and the happy end. Each step causes the next.',
          ]
        : [
            `The story is ${parts} short episodes in a row, about ${Math.round(sentences / parts)} sentences each, with the same hero. Each episode is a small adventure of its own: the hero wants something, there is one small problem, the hero solves it, and the episode ends happily. The next episode starts from where the last one ended.`,
            `First write "plan": ${parts} items, one per episode, each saying what the hero wants, the problem and how it is solved.`,
          ]),
      'Then write "names": every character and thing in the story, each with the one name you will use for it every time.',
      'Then write "paragraphs", telling the plan in order and nothing else. The plan and the names are only for you: never copy them into "paragraphs".',
      'Each sentence follows from the one before and agrees with everything already said: something lost is not there until it is found, and when the hero goes home the story is at home. One thing happens per sentence. Call each thing by the same name every time.',
      'Use the hero and at most two other characters, and stay in one or two places. Nothing new appears near the end. Things behave the way they really do, unless the theme is magical.',
      'Each item of "paragraphs" is one complete sentence, written naturally with its articles, the way an adult reads to a small child. Most sentences have 4 to 10 words. Never leave out an article to make a sentence shorter.',
      'Use only words a four-year-old says every day. No fancy describing words (crinkly, glittering, shimmering), no clever verbs (flutters, swoops, gazes) and nothing technical.',
      tenseLine(request),
      'The practice words are things in the story: things the hero sees, uses, finds or meets. Never make a practice word part of a name.',
      'Things only do what they really do: shoes are worn, a fork is for eating, a hand holds. Never give a thing a strange job to fit it in. If a practice word does not belong in the theme, bring it in an ordinary way: the hero packs it, eats it, sees it at home before leaving or after coming back.',
      'Write each practice word in the form given, or its plain plural, so the child recognises it.',
      'Keep it warm and safe. Nothing frightening, violent or adult. Nobody is ever carried off, lost, trapped or in danger. A spooky theme is silly and friendly.',
      'Give a very short title, in plain text.',
      '',
      'This shows the style only. Write a different story with a different plot:',
      ...EXAMPLES[request.lang],
    ].join('\n'),
    user: [
      `Theme: ${theme.prompt}`,
      `The hero is called ${hero}.`,
      `Write exactly ${sentences} sentences.`,
      '',
      ...(must.length > 0
        ? [
            `These words must be in the story${parts > 1 ? ', spread over the episodes, not all in every one' : ''}. Use each about this many times, but fewer if more would not make sense:`,
            ...must.map(({ word, times }) => `- ${word}: ${times} times`),
          ]
        : []),
      ...(optional.length > 0
        ? [
            `Other practice words. Use at most two, only if they fit the plot naturally, and leave out the rest. Using none is fine: ${optional.join(', ')}`,
          ]
        : []),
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

/** What is sent to the model. Exported so a script can try the real prompt. */
export function requestBody(request, hero) {
  const prompt = buildPrompt(request, hero);
  return {
    model: MODEL,
    max_completion_tokens: MAX_TOKENS[request.size],
    // Reasoning counts toward the ceiling. Planning the plot needs some.
    reasoning_effort: 'medium',
    include_reasoning: false,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'story',
        strict: true,
        schema: {
          type: 'object',
          // `plan` and `names` come first so the model plans before it writes. Not kept.
          // Without `names`, a cup became a glass and a cage became a box mid-story.
          properties: {
            plan: { type: 'array', items: { type: 'string' } },
            names: { type: 'array', items: { type: 'string' } },
            title: { type: 'string' },
            paragraphs: { type: 'array', items: { type: 'string' } },
          },
          required: ['plan', 'names', 'title', 'paragraphs'],
          additionalProperties: false,
        },
      },
    },
    messages: [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ],
  };
}

/** The title and sentences of a model reply, or null if it is not a story. */
export function readReply(text) {
  try {
    const story = JSON.parse(text);
    // A plan step once leaked in as the first line, and was the only place a practice word appeared.
    const plan = new Set((Array.isArray(story.plan) ? story.plan : []).map((step) => String(step).trim()));
    const paragraphs = story.paragraphs.filter((p) => typeof p === 'string' && p.trim() && !plan.has(p.trim()));
    if (typeof story.title !== 'string' || paragraphs.length === 0) return null;
    return { title: story.title, paragraphs };
  } catch {
    return null;
  }
}

async function askModel(request, hero, apiKey) {
  let response;
  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(requestBody(request, hero)),
    });
  } catch {
    throw new StoryError('model_unavailable', 502, false);
  }
  if (!response.ok) {
    const detail = await response.text();
    // The status and body say why (bad key, rate limit). Visible in wrangler tail.
    console.error('story model error', response.status, detail);
    // The model wrote something that broke the JSON shape. Worth one more try.
    if (response.status === 400 && detail.includes('json_validate_failed')) throw new StoryError('story_unfinished', 502);
    // The free plan allows only so many words a minute.
    if (response.status === 429) throw new StoryError('model_busy', 429, false);
    throw new StoryError('model_unavailable', 502, false);
  }

  const choice = (await response.json()).choices?.[0];
  if (choice?.finish_reason !== 'stop') throw new StoryError('story_unfinished', 502);
  const story = readReply(choice.message.content);
  if (!story) throw new StoryError('story_unfinished', 502);
  return story;
}

/** The story, with the practice words it left out. */
function review({ title, paragraphs }, request) {
  const missing = wordsMissing(paragraphs, request.reinforce.map((r) => r.word), request.lang);
  return { title, paragraphs, missing };
}

/** The story, asked for a second time if a word to practise was left out. */
async function writeStory(request, apiKey) {
  const names = heroes[request.lang];
  const hero = names[Math.floor(Math.random() * names.length)];
  const ask = async () => review(await askModel(request, hero, apiKey), request);

  // An unfinished story is asked for once more, like one that left a word out.
  const first = await ask().catch((error) => {
    if (error instanceof StoryError && error.code === 'story_unfinished') return ask();
    throw error;
  });
  if (first.missing.length === 0) return first;

  const second = await ask().catch(() => null);
  return second && second.missing.length < first.missing.length ? second : first;
}

/**
 * Counts one story only if that stays within the limit. One statement. The
 * column is still called `minutes` from when stories were counted that way.
 */
async function reserve(db, day, scope, limit) {
  const result = await db
    .prepare(
      `INSERT INTO usage (day, scope, minutes) VALUES (?, ?, ?)
       ON CONFLICT (day, scope) DO UPDATE SET minutes = minutes + excluded.minutes
       WHERE minutes + excluded.minutes <= ?`,
    )
    .bind(day, scope, 1, limit)
    .run();
  return result.meta.changes > 0;
}

function refund(db, day, scope) {
  return db
    .prepare('UPDATE usage SET minutes = minutes - 1 WHERE day = ? AND scope = ?')
    .bind(day, scope)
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
  try {
    if (!(await reserve(db, day, familyId, FAMILY_DAILY))) {
      throw new StoryError('daily_limit', 429);
    }
    if (!(await reserve(db, day, '*', TOTAL_DAILY))) {
      await refund(db, day, familyId);
      throw new StoryError('daily_limit', 429);
    }
    try {
      return await writeStory(request, env.GROQ_API_KEY);
    } catch (error) {
      if (error instanceof StoryError && !error.billed) {
        await refund(db, day, familyId);
        await refund(db, day, '*');
      }
      throw error;
    }
  } finally {
    await db.prepare('UPDATE families SET story_lock = 0 WHERE id = ?').bind(familyId).run();
  }
}
