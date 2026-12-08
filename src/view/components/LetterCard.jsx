import { useCallback, useRef, useState } from 'react';

import { pictogramImageUrl } from '../../aac/useAac.ts';
import { useLongPress } from '../hooks/useLongPress.js';
import { SWIPE_SHARE, swipeDirection } from '../util/swipe.js';
import RatingIcon from './RatingIcon.jsx';

/** How strongly the two hints show while nobody is touching the card. */
const HINT_AT_REST = 0.45;

/**
 * One letter card: pictogram on the front, letter over word on the back.
 *
 * A tap turns it over, silently, and turns it back. A long press opens the same
 * fix dialog a pictogram in the strip opens, so a wrong symbol on a card is
 * fixed the same way as anywhere else.
 *
 * A swipe rates it: right means "I know this one", left means "again". Either
 * one moves on to the next card. Both hints sit faintly on the edges so the
 * card is visibly swipeable, and the one on the side it is heading for grows
 * strong. Never a cross and never red: there is no wrong answer here, only a
 * word that comes round sooner. The arrow keys do the same for a keyboard,
 * since a swipe is a path gesture.
 *
 * Both faces stay in the DOM so the turn can animate; the one facing away is
 * hidden from assistive technology.
 */
export default function LetterCard({ card, entry, letter, flipped, onFlip, onFix, onSwipe, lang }) {
  const labels = {
    es: {
      card: 'Carta',
      turn: 'Toca para girar.',
      swipe: 'Desliza o flecha derecha: la sé. Flecha izquierda: otra vez.',
      fix: 'Mantén pulsado para corregir.',
      missing: 'Sin pictograma para',
    },
    en: {
      card: 'Card',
      turn: 'Tap to turn over.',
      swipe: 'Swipe or right arrow: got it. Left arrow: again.',
      fix: 'Long press to fix.',
      missing: 'No pictogram for',
    },
  }[lang];

  const openFix = useCallback(() => {
    if (card) onFix(card);
  }, [card, onFix]);
  const longPress = useLongPress(openFix, { onTap: onFlip });

  // The drag. dx is state because the card renders from it; the rest are refs
  // because nothing renders from them.
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef({ x: 0, y: 0, at: 0 });
  const width = useRef(1);
  // After a swipe the next word must appear in the middle at once. Springing
  // back would look like the same card returning, which is what made a swipe
  // read as nothing having happened.
  const [snap, setSnap] = useState(false);

  const onPointerDown = (event) => {
    longPress.onPointerDown(event);
    setSnap(false);
    start.current = { x: event.clientX, y: event.clientY, at: event.timeStamp };
    width.current = event.currentTarget.offsetWidth || 1;
    // Capture, so the drag keeps reporting even once the finger leaves the card.
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragging(true);
  };
  const onPointerMove = (event) => {
    longPress.onPointerMove(event);
    if (dragging) setDx(event.clientX - start.current.x);
  };
  const release = (event) => {
    longPress.onPointerUp(event);
    if (!dragging) return;
    setDragging(false);
    // Read from the release event, not from dx: a quick flick can end before
    // the last move has rendered.
    const moved = event.clientX - start.current.x;
    const direction = swipeDirection({
      dx: moved,
      dy: event.clientY - start.current.y,
      width: width.current,
      ms: event.timeStamp - start.current.at,
    });
    if (direction !== 0) {
      setSnap(true);
      onSwipe(direction, moved);
    }
    setDx(0);
  };
  // The browser took the gesture over, usually to scroll. Never a rating.
  const cancel = (event) => {
    longPress.onPointerCancel(event);
    setDragging(false);
    setDx(0);
  };
  const onKeyDown = (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      onSwipe(event.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    longPress.onKeyDown(event);
  };

  const word = entry.word;
  const shown = word.charAt(0).toUpperCase() + word.slice(1);
  const progress = Math.min(1, Math.abs(dx) / (SWIPE_SHARE * width.current));

  return (
    <button
      type="button"
      className={`letter-card${flipped ? ' is-flipped' : ''}${dragging || snap ? ' is-dragging' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={cancel}
      onClick={longPress.onClick}
      onKeyDown={onKeyDown}
      style={{ transform: `translateX(${dx}px) rotate(${dx / 20}deg)` }}
      aria-pressed={flipped}
      aria-haspopup="dialog"
      aria-label={`${labels.card}: ${word}. ${labels.turn} ${labels.swipe} ${labels.fix}`}
    >
      {/* Keyed on the word, so a new card starts face up with no turn-back
          animation that would flash its answer. */}
      <span className="letter-card__inner" key={word}>
        <span className="letter-card__face letter-card__face--front" aria-hidden={flipped}>
          {!card ? (
            <span className="letter-card__loading" />
          ) : card.pictogramId === null ? (
            // Neutral, never a warning: the same placeholder the strip uses.
            <span className="letter-card__placeholder" role="img" aria-label={`${labels.missing} ${word}`}>
              <span aria-hidden="true">?</span>
            </span>
          ) : (
            <img
              className="letter-card__image"
              src={pictogramImageUrl(card.pictogramId, 500)}
              alt={word}
              draggable="false"
            />
          )}
        </span>

        <span className="letter-card__face letter-card__face--back" aria-hidden={!flipped}>
          {letter ? <span className="letter-card__letter">{letter}</span> : null}
          <span className="letter-card__word">{shown}</span>
        </span>
      </span>

      <span
        className={`letter-card__hint letter-card__hint--known${dx > 0 ? ' is-leading' : ''}`}
        aria-hidden="true"
        style={{ opacity: dx === 0 ? HINT_AT_REST : dx > 0 ? Math.max(HINT_AT_REST, progress) : 0 }}
      >
        <RatingIcon known size="1.75rem" />
      </span>
      <span
        className={`letter-card__hint letter-card__hint--again${dx < 0 ? ' is-leading' : ''}`}
        aria-hidden="true"
        style={{ opacity: dx === 0 ? HINT_AT_REST : dx < 0 ? Math.max(HINT_AT_REST, progress) : 0 }}
      >
        <RatingIcon size="1.75rem" />
      </span>
    </button>
  );
}
