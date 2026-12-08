/**
 * The Vizuly mark: a speech bubble holding a picture. Say it, see it.
 *
 * The picture is a plain sun and hill, deliberately unlike any ARASAAC symbol,
 * so the logo can never be learned as a word. Colours follow the look.
 * public/favicon.svg is the same drawing with the warm colours written in.
 */
export default function BrandMark({ className }) {
  return (
    <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        d="M14 3h20c6.6 0 11 4.4 11 11v13c0 6.600-4.400 11-11 11H22l-11.500 8c-1.200.8-2.800 0-2.500-1.600L9.400 37C5.500 35.200 3 31.600 3 27V14C3 7.400 7.400 3 14 3z"
        fill="var(--accent)"
      />
      <rect x="10" y="9" width="28" height="23" rx="7" fill="#fff" />
      <circle cx="29.500" cy="16.500" r="3.500" fill="#f2a900" />
      <path d="M14 28l7.200-9.200a1.600 1.600 0 0 1 2.500 0L31 28z" fill="var(--letters)" />
    </svg>
  );
}
