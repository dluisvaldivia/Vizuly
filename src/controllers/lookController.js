/**
 * The look: "warm" (warm and playful) or "calm" (calm and soft).
 *
 * Independent of light and dark, which themeController.js holds. Per device and
 * not synced, like the theme. Same localStorage pattern as languageController.js.
 */

const STORAGE_KEY = 'vizuly.look.v1';
const DEFAULT_LOOK = 'warm';
export const LOOKS = ['warm', 'calm'];

export function getInitialLook() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return LOOKS.includes(stored) ? stored : DEFAULT_LOOK;
  } catch {
    return DEFAULT_LOOK;
  }
}

export function setLook(look) {
  document.documentElement.setAttribute('data-look', look);
  syncThemeColor();

  try {
    localStorage.setItem(STORAGE_KEY, look);
  } catch {
    // Storage unavailable. The choice still applies for this session.
  }
}

/** Keep the browser's own bar the colour of the page. */
export function syncThemeColor() {
  const color = getComputedStyle(document.documentElement).getPropertyValue('--bg-color').trim();
  if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}
