import config from './config/tulips.config.js';

const KEY = 'tulip-garden:settings:v1';
const signature = JSON.stringify(config);

/** Config file values, overridden by panel tweaks saved in this browser
 *  (saved tweaks are dropped automatically once you edit the config file). */
export function loadSettings() {
  const base = structuredClone(config);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.signature === signature) Object.assign(base, saved.settings);
  } catch { /* ignore */ }
  return base;
}

export function saveSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify({ signature, settings })); } catch { /* ignore */ }
}

export function clearSettings() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
