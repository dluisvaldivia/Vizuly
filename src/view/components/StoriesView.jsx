import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  STORY_THEMES,
  cardWords,
  listDecks,
  markWords,
  pickStoryWords,
  pictogramImageUrl,
  useWordCards,
} from '../../aac/useAac.ts';
import { requestStory } from '../../controllers/syncController.js';
import { useLongPress } from '../hooks/useLongPress.js';

const LENGTHS = [5, 10, 15];
const NO_WORDS = [];

/**
 * Stories written from the words this child has been practising.
 *
 * The text is for the adult to read aloud. Beside each paragraph are the
 * pictograms of the practised words in it, the same symbols the cards show, and
 * a tap says the word as anywhere else. Saved stories need no network.
 */
export default function StoriesView({
  lang,
  age,
  scores,
  stories,
  signedIn,
  revision,
  onSave,
  onRemove,
  onSpeak,
  onFix,
  onCardsChange,
}) {
  const t = LABELS[lang];
  const [openId, setOpenId] = useState(null);
  const [minutes, setMinutes] = useState(LENGTHS[0]);
  const [theme, setTheme] = useState(STORY_THEMES[0].id);
  const [status, setStatus] = useState('');
  const [writing, setWriting] = useState(false);

  const story = stories.find((s) => s.id === openId) ?? null;

  // What the next story would practise, drawn from the swipes. Shown to the
  // adult so it is clear the ratings steer the story.
  const vocabulary = useMemo(
    () => listDecks(lang).flatMap((deck) => cardWords(deck, { age }).map((w) => w.word)),
    [lang, age],
  );
  const plan = useMemo(() => pickStoryWords(scores, vocabulary, lang), [scores, vocabulary, lang]);
  const planned = [...plan.reinforce.map((r) => r.word), ...plan.familiar, ...plan.fresh];

  const { cards } = useWordCards(story ? story.words : NO_WORDS, lang, revision);
  const { cards: themeCards } = useWordCards(
    story ? NO_WORDS : STORY_THEMES.map((item) => item[lang].word),
    lang,
    revision,
  );

  useEffect(() => {
    onCardsChange(story ? cards : null);
  }, [story, cards, onCardsChange]);
  useEffect(() => () => onCardsChange(null), [onCardsChange]);

  async function write() {
    if (writing) return;
    setWriting(true);
    setStatus(t.writing);
    try {
      const result = await requestStory({ lang, age, minutes, theme, ...plan });
      const saved = {
        id: crypto.randomUUID(),
        at: Date.now(),
        lang,
        theme,
        minutes,
        title: result.title,
        paragraphs: result.paragraphs,
        words: planned,
        missing: result.missing,
      };
      onSave(saved);
      setOpenId(saved.id);
      setStatus('');
    } catch (error) {
      setStatus(t.errors[error.message] ?? t.errors.other);
    } finally {
      setWriting(false);
    }
  }

  const createPress = useLongPress(write, { durationMs: 800 });
  const removePress = useLongPress(
    useCallback(() => {
      onRemove(openId);
      setOpenId(null);
    }, [onRemove, openId]),
  );

  if (story) {
    const cardFor = (word) => cards.find((card) => card.token.raw === word);
    return (
      <article className="stories stories--reading" lang={story.lang}>
        <button type="button" className="stories__back" onClick={() => setOpenId(null)}>
          {t.back}
        </button>
        <h2 className="stories__title">{story.title}</h2>
        {story.paragraphs.map((paragraph, index) => {
          const parts = markWords(paragraph, story.words, story.lang);
          const used = [...new Set(parts.map((part) => part.word).filter(Boolean))];
          return (
            <div key={index} className="stories__paragraph">
              <p>
                {parts.map((part, at) =>
                  part.word ? <strong key={at} className="stories__word">{part.text}</strong> : part.text,
                )}
              </p>
              {used.length > 0 ? (
                <ul className="stories__pictos">
                  {used.map((word) => (
                    <StoryPicto key={word} word={word} card={cardFor(word)} labels={t} onSpeak={onSpeak} onFix={onFix} />
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
        {story.missing.length > 0 ? (
          <p className="stories__note">{`${t.missing} ${story.missing.join(', ')}.`}</p>
        ) : null}
        <button type="button" className="stories__remove" {...removePress}>
          {t.remove}
        </button>
      </article>
    );
  }

  return (
    <section className="stories" aria-labelledby="stories-heading">
      <h2 id="stories-heading" className="visually-hidden">{t.heading}</h2>

      {signedIn ? (
        <div className="stories__new">
          <h3>{t.theme}</h3>
          <ul className="stories__themes">
            {STORY_THEMES.map((item, index) => {
              const card = themeCards[index];
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`stories__theme${theme === item.id ? ' is-active' : ''}`}
                    aria-pressed={theme === item.id}
                    onClick={() => setTheme(item.id)}
                  >
                    {card?.pictogramId ? <img src={pictogramImageUrl(card.pictogramId, 300)} alt="" /> : <span className="stories__theme-blank" />}
                    <span>{item[lang].name}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          <h3 id="stories-length">{t.length}</h3>
          <div className="stories__lengths" role="group" aria-labelledby="stories-length">
            {LENGTHS.map((value) => (
              <button
                key={value}
                type="button"
                className={`letter-cards__chip${minutes === value ? ' is-active' : ''}`}
                aria-pressed={minutes === value}
                onClick={() => setMinutes(value)}
              >
                {t.minutes(value)}
              </button>
            ))}
          </div>

          <p className="stories__note">{`${t.practises} ${planned.join(', ')}.`}</p>

          <button type="button" className="stories__create" {...createPress} disabled={writing}>
            {t.create}
          </button>
        </div>
      ) : (
        <p className="stories__note">{t.signInFirst}</p>
      )}

      <p className="stories__note" aria-live="polite">{status}</p>

      {stories.length > 0 ? (
        <>
          <h3>{t.saved}</h3>
          <ul className="stories__list">
            {stories.map((item) => (
              <li key={item.id}>
                <button type="button" className="stories__item" onClick={() => setOpenId(item.id)}>
                  <span>{item.title}</span>
                  <small>{t.minutes(item.minutes)}</small>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

/** One practised word: tap to hear it, long press to fix its symbol. */
function StoryPicto({ word, card, labels, onSpeak, onFix }) {
  const [speaking, setSpeaking] = useState(false);
  const fix = useCallback(() => card && onFix(card), [card, onFix]);
  const press = useLongPress(fix, {
    onTap: () => card && onSpeak(card, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) }),
  });

  return (
    <li>
      <button
        type="button"
        className={`stories__picto${speaking ? ' is-speaking' : ''}`}
        {...press}
        aria-label={`${word}. ${labels.hear}`}
      >
        {!card ? null : card.pictogramId === null ? (
          <span aria-hidden="true">?</span>
        ) : (
          <img src={pictogramImageUrl(card.pictogramId, 300)} alt="" draggable="false" />
        )}
      </button>
      <span aria-hidden="true">{word}</span>
    </li>
  );
}

const LABELS = {
  es: {
    heading: 'Cuentos',
    theme: 'Tema',
    length: 'Duración',
    minutes: (n) => `${n} minutos`,
    practises: 'Practicará:',
    create: 'Mantén pulsado para crear el cuento',
    writing: 'Escribiendo el cuento... puede tardar un minuto.',
    signInFirst: 'Para crear cuentos nuevos, un adulto inicia sesión en Ajustes (mantén pulsado el título).',
    saved: 'Cuentos guardados',
    back: 'Volver a los cuentos',
    remove: 'Mantén pulsado para borrar este cuento',
    missing: 'En este cuento no salen:',
    hear: 'Toca para oír la palabra.',
    errors: {
      daily_limit: 'Ya se han creado todos los cuentos de hoy. Mañana habrá más.',
      story_in_progress: 'Ya se está escribiendo un cuento. Espera un momento.',
      model_busy: 'El escritor está ocupado. Prueba otra vez en un minuto.',
      stories_not_configured: 'El servidor todavía no puede escribir cuentos.',
      signed_out: 'La sesión ha caducado. Vuelve a entrar en Ajustes.',
      offline: 'No hay conexión. Los cuentos guardados siguen aquí.',
      other: 'No se pudo escribir el cuento. Inténtalo otra vez.',
    },
  },
  en: {
    heading: 'Stories',
    theme: 'Theme',
    length: 'Length',
    minutes: (n) => `${n} minutes`,
    practises: 'It will practise:',
    create: 'Hold to write the story',
    writing: 'Writing the story... this can take a minute.',
    signInFirst: 'To write new stories, an adult signs in under Settings (long press the title).',
    saved: 'Saved stories',
    back: 'Back to stories',
    remove: 'Hold to delete this story',
    missing: 'These do not appear in this story:',
    hear: 'Tap to hear the word.',
    errors: {
      daily_limit: "Today's stories are all written. There will be more tomorrow.",
      story_in_progress: 'A story is already being written. Wait a moment.',
      model_busy: 'The story writer is busy. Try again in a minute.',
      stories_not_configured: 'The server cannot write stories yet.',
      signed_out: 'The session has expired. Sign in again under Settings.',
      offline: 'No connection. Saved stories are still here.',
      other: 'The story could not be written. Try again.',
    },
  },
};
