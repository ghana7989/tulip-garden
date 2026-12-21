import p from './config/personal.config.js';
import basePhrases from './config/phrases.js';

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
