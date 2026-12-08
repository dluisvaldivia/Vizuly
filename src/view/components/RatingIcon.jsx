/**
 * The two rating marks: a tick for "got it", a circling arrow for "again".
 * Neutral shapes, never a cross: a word that comes round again is not a fail.
 */
export default function RatingIcon({ known, size = '2.5rem' }) {
  const stroke = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 3,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      {known ? (
        <path d="m5 12.5 4.5 4.5L19 7" {...stroke} />
      ) : (
        <>
          <path d="M20 12a8 8 0 1 1-2.3-5.6" {...stroke} />
          <path d="M20 4v5h-5" {...stroke} />
        </>
      )}
    </svg>
  );
}
