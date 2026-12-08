/**
 * Persisted child profiles.
 *
 * Several children can be stored, one active at a time. The active child's
 * name shows in game mode, and their age band decides which letter cards
 * appear. No children saved means an unnamed child at the youngest band.
 *
 * Same localStorage pattern as languageController.js.
 */

const STORAGE_KEY = 'vizuly.children.v1';

/** Minimum age of each band: 3 to 5, 6 to 8, 9 to 11. */
export const BANDS = [3, 6, 9];

const DEFAULT = { active: null, children: [] };

function isChild(c) {
  return (
    c &&
    typeof c.id === 'string' &&
    typeof c.name === 'string' &&
    BANDS.includes(c.age)
  );
}

/** The wanted child if it exists, otherwise the first one, otherwise none. */
function pickActive(children, wanted) {
  return children.some((c) => c.id === wanted) ? wanted : (children[0]?.id ?? null);
}

export function getInitialChildren() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!parsed || !Array.isArray(parsed.children)) return DEFAULT;
    // One bad entry drops that entry, never the whole list: an emptied list is
    // written straight back and would strand every child's ratings.
    const children = parsed.children.filter(isChild);
    return { active: pickActive(children, parsed.active), children };
  } catch {
    return DEFAULT;
  }
}

export function setChildren(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable. The profiles still apply for this session.
  }
}

export function newChildId() {
  return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36);
}

/** The active child, or null when none is chosen. */
export function activeChild(state) {
  return state.children.find((c) => c.id === state.active) ?? null;
}

/** A new state with this child's name or age band changed. The id never changes. */
export function editChild(state, id, patch) {
  return {
    ...state,
    children: state.children.map((c) => (c.id === id ? { ...c, ...patch, id } : c)),
  };
}

/** A new state without this child. Another child becomes active if one is left. */
export function removeChild(state, id) {
  const children = state.children.filter((c) => c.id !== id);
  return { active: pickActive(children, state.active), children };
}

/**
 * Move what was saved before any child existed onto a child.
 *
 * Ratings, favourites and stories are keyed by child id, and with no profile
 * that id is 'default'. Without this, adding the first child, or receiving one
 * from the family account, hides everything saved up to that moment. Where the
 * child already has something of its own, that wins and the rest is added.
 */
export function adoptDefault(store, childId) {
  if (!store.default) return store;
  const { default: orphan, ...rest } = store;
  const own = rest[childId];
  if (!own) return { ...rest, [childId]: orphan };
  // Favourites are lists of { text, lang }. Ratings and stories are objects.
  const same = (a, b) => a.lang === b.lang && a.text.toLowerCase() === b.text.toLowerCase();
  const merged = Array.isArray(own)
    ? [...own, ...orphan.filter((added) => !own.some((kept) => same(kept, added)))]
    : { ...orphan, ...own };
  return { ...rest, [childId]: merged };
}
