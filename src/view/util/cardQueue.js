/**
 * The order the cards of an open deck come up in. The card showing is always
 * the first of the list. Pure.
 *
 * "Got it" sends it to the back. "Again" brings it back a few cards later, in
 * the same sitting, which is the whole point of saying "again".
 */

/** How many other cards go by before an "again" card returns. */
export const RETURN_AFTER = 3;
/** How far back the back button can go. */
const HISTORY = 50;

export function startQueue(entries) {
  return { source: entries, list: entries, history: [] };
}

export function advance(queue, delta) {
  if (queue.list.length < 2) return queue;
  const [head, ...rest] = queue.list;
  const at = delta > 0 ? rest.length : Math.min(RETURN_AFTER, rest.length);
  return {
    ...queue,
    list: [...rest.slice(0, at), head, ...rest.slice(at)],
    history: [...queue.history, queue.list].slice(-HISTORY),
  };
}

/** The card seen just before this one. It does not undo that card's rating. */
export function goBack(queue) {
  if (queue.history.length === 0) return queue;
  return { ...queue, list: queue.history.at(-1), history: queue.history.slice(0, -1) };
}
