import { syncThemeColor } from './lookController.js';

export function getInitialTheme() {
    try {
        return localStorage.getItem("theme") || "light";
    } catch {
        return "light";
    }
}

export function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    syncThemeColor();

    try {
        localStorage.setItem("theme", theme);
    } catch {
        // Storage unavailable. The choice still applies for this session.
    }
}
