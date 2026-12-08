/**
 * The header entry point into stories. A plain tap like the other header
 * buttons: opening the list loses nothing. Writing a new story, which costs
 * money, is behind a long press on that screen.
 */
export default function StoriesToggle({ active, onToggle, lang }) {
  const labels = {
    es: { on: 'Abrir cuentos', off: 'Salir de cuentos', caption: 'Cuentos' },
    en: { on: 'Open stories', off: 'Close stories', caption: 'Stories' },
  }[lang];

  return (
    <button
      type="button"
      className={`game-mode-toggle game-mode-toggle--stories${active ? ' is-active' : ''}`}
      onClick={onToggle}
      aria-pressed={active}
      aria-label={active ? labels.off : labels.on}
      title={active ? labels.off : labels.on}
    >
      <svg viewBox="0 0 24 24" width="1.5rem" height="1.5rem" aria-hidden="true" focusable="false">
        <path
          d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zm0 0v13"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="header-toggle__caption">{labels.caption}</span>
    </button>
  );
}
