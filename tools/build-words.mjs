// Rebuilds words.js. Run in a folder holding both packages:
//   npm i --no-save cmu-pronouncing-dictionary wordlist-english && node tools/build-words.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { dictionary } from 'cmu-pronouncing-dictionary';

const lists = createRequire(import.meta.url)('wordlist-english');
const common = new Set(['10', '20', '35'].flatMap((n) => [...lists['english/' + n], ...lists['english/american/' + n]]));
for (const w of ['cafe', 'i', "i'm", "i'll", "i've", "i'd"]) common.add(w);
// Names and newer words the prompts use.
for (const w of fs.readFileSync(new URL('../prompts.js', import.meta.url), 'utf8').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").match(/[a-z']+/g)) common.add(w);
// Slurs should not turn up as rhyme suggestions.
const LEAVE_OUT = /^(nigg|fag(s|got)|spic(s|k)?$|kike|chink(s|y)?$|gook|coon(s)?$|wop(s)?$|tranny|dyke|cunt|retard(s|ed)?$|darky|darkies|negro|honk(y|ie)|wetback|paki|whore|slut|rapist|rape)/;

const groups = new Map();
for (const [entry, sounds] of Object.entries(dictionary)) {
  const word = entry.replace(/\(\d\)$/, '');
  if (!common.has(word) || !/^[a-z']+$/.test(word) || LEAVE_OUT.test(word)) continue;
  const phones = sounds.split(' ');
  const vowels = phones.flatMap((p, i) => (/\d$/.test(p) ? [i] : []));
  if (!vowels.length) continue;
  // Words rhyme when they match from the last stressed vowel on.
  const stressed = vowels.filter((i) => /[12]$/.test(phones[i]));
  const tail = phones.slice(stressed.at(-1) ?? vowels.at(-1)).join(' ').replace(/\d/g, '');
  if (!groups.has(tail)) groups.set(tail, new Set());
  groups.get(tail).add(word + vowels.length);
}
// One line for each ending: "light1 night1 tonight2".
const lines = [...groups.values()].map((g) => [...g].sort().join(' ')).sort();
fs.writeFileSync(
  new URL('../words.js', import.meta.url),
  '// Made by tools/build-words.mjs. Each line is words that rhyme, with their syllables.\n' +
    '// From the CMU Pronouncing Dictionary, (c) 1993-2015 Carnegie Mellon University, and the\n' +
    '// SCOWL word lists, (c) 2000-2019 Kevin Atkinson. See NOTICE.\n' +
    '(function (root, data) {\n  if (typeof module === \'object\' && module.exports) module.exports = data;\n  else root.RHYMES = data;\n})(typeof self !== \'undefined\' ? self : this, `' +
    lines.join('\n') + '`);\n'
);
console.log(lines.length, 'endings');
