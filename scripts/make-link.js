// Builds a private, personalised link to the deployed garden.
// Usage: npm run link -- --name "Ananya" --from "Pavan" [--title "..."] [--subtitle "..."]
//        [--golden "..."] [--phrase "text|lang" ...] [--base https://...]
const args = process.argv.slice(2);
const cfg = {};
const extraPhrases = [];
let base = 'https://ghana7989.github.io/tulip-garden/';
const keys = { name: 'name', from: 'from', title: 'introTitle', subtitle: 'introSubtitle', golden: 'goldenMessage' };

for (let i = 0; i < args.length; i++) {
  const flag = args[i].replace(/^--/, '');
  const val = args[++i];
  if (val === undefined) throw new Error(`Missing value for --${flag}`);
  if (flag === 'base') base = val;
  else if (flag === 'phrase') {
    const [text, lang = ''] = val.split('|');
    extraPhrases.push({ text, lang });
  } else if (keys[flag]) cfg[keys[flag]] = val.replace(/\\n/g, '\n');
  else throw new Error(`Unknown flag --${flag}`);
}
if (extraPhrases.length) cfg.extraPhrases = extraPhrases;

const g = Buffer.from(JSON.stringify(cfg), 'utf8').toString('base64url');
console.log(`${base}#g=${g}`);
