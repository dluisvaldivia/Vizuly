/**
 * Saved stories, per child.
 *
 * Kept on the device so a story already written is readable with no network.
 *
 * Shape: { [childId]: { [storyId]: story } }, where a story is
 * { id, at, lang, theme, minutes, title, paragraphs, words, missing }.
 * Same localStorage pattern as languageController.js.
 */

const STORAGE_KEY = 'vizuly.stories.v1';
/** The most kept per child. The oldest go first. */
export const KEEP = 20;

export function getInitialStories() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function setStories(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable or full. The story stays for this session.
  }
}

/** This child's stories, newest first. */
export function storiesFor(state, childId) {
  return Object.values(state[childId] ?? {}).sort((a, b) => b.at - a.at);
}

export function addStory(state, childId, story) {
  const kept = storiesFor({ [childId]: { ...state[childId], [story.id]: story } }, childId).slice(0, KEEP);
  return { ...state, [childId]: Object.fromEntries(kept.map((s) => [s.id, s])) };
}

export function removeStory(state, childId, id) {
  const rest = { ...state[childId] };
  delete rest[id];
  return { ...state, [childId]: rest };
}
