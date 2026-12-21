import fileConfig from './config/personal.config.js';
import basePhrases from './config/phrases.js';

// A private link can carry the personal config in the URL hash: #g=<base64url JSON>.
// The hash is never sent to the server, so the public site stays generic.
// Generate one with: npm run link -- --name "..." --from "..."
function fromHash() {
  const m = location.hash.match(/[#&]g=([^&]+)/);
  if (!m) return {};
  try {
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

// Build-time values from optional GitHub Actions secrets (see README). Unset ones are ignored.
const env = import.meta.env;
const parsePhrases = (raw) =>
  (raw || '')
    .split('\n')
    .map((line) => line.split('|'))
    .filter(([text]) => text && text.trim())
    .map(([text, lang = '']) => ({ text, lang }));
const fromEnv = Object.fromEntries(
  Object.entries({
    name: env.VITE_PERSONAL_NAME,
    from: env.VITE_PERSONAL_FROM,
    introTitle: env.VITE_PERSONAL_INTRO_TITLE,
    introSubtitle: env.VITE_PERSONAL_INTRO_SUBTITLE,
    goldenMessage: env.VITE_PERSONAL_GOLDEN_MESSAGE?.replace(/\\n/g, '\n'),
    extraPhrases: env.VITE_PERSONAL_EXTRA_PHRASES ? parsePhrases(env.VITE_PERSONAL_EXTRA_PHRASES) : undefined,
    nameChance: env.VITE_PERSONAL_NAME_CHANCE ? Number(env.VITE_PERSONAL_NAME_CHANCE) : undefined,
  }).filter(([, v]) => v !== undefined && v !== '' && !(typeof v === 'string' && !v.trim()) && !Number.isNaN(v))
);

// Precedence: config file < build secrets < private link hash.
const p = { ...fileConfig, ...fromEnv, ...fromHash() };

const clean = (s) => (typeof s === 'string' ? s.trim() : '');
const name = clean(p.name);
const from = clean(p.from);

export const personal = {
  name,
  from,
  title: clean(p.introTitle) || (name ? `A garden for ${name}` : 'The Tulip Garden'),
  subtitle: clean(p.introSubtitle) || (name ? 'every flower here grew for you' : 'wander slowly · breathe'),
  golden:
    clean(p.goldenMessage) ||
    (name
      ? `${name}, you found the golden tulip.\nEvery flower in this garden grew for you.`
      : 'You found the golden tulip.\nSomeone, somewhere, is thinking of you.'),
  signature: from ? `— ${from}` : '',
  nameChance: name ? Math.min(Math.max(Number(p.nameChance ?? 0.35), 0), 1) : 0,
  pageTitle: name ? `For ${name} · Tulip Garden` : 'Tulip Garden',
};

export const phrases = [
  ...basePhrases,
  ...(Array.isArray(p.extraPhrases) ? p.extraPhrases : [])
    .filter((x) => x && clean(x.text))
    .map((x) => ({ text: clean(x.text), lang: clean(x.lang) })),
];
