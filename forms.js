// Poem forms, syllables and rhymes. No DOM access, so Node can test it directly.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PoemForms = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const all = (n, value) => Array(n).fill(value);
  // Each repeat reads [line, the earlier line it repeats], counting from 1.
  const SESTINA = [1, 2, 3, 4, 5, 6, 6, 1, 5, 2, 4, 3, 3, 6, 4, 1, 2, 5, 5, 3, 2, 6, 1, 4, 4, 5, 1, 3, 6, 2, 2, 4, 6, 5, 3, 1];
  const FORMS = [
    { id: 'haiku', name: 'Haiku', stanzas: [3], syllables: [5, 7, 5], about: 'One moment, seen closely. Set two images side by side and let the gap between them do the work.' },
    { id: 'tanka', name: 'Tanka', stanzas: [5], syllables: [5, 7, 5, 7, 7], about: 'A haiku that keeps going. The last two lines turn from what you see to what you feel.' },
    { id: 'cinquain', name: 'Cinquain', stanzas: [5], syllables: [2, 4, 6, 8, 2], about: 'Each line grows until the last one snaps shut. Save the surprise for the final two syllables.' },
    { id: 'limerick', name: 'Limerick', stanzas: [5], rhyme: 'aabba', syllables: [8, 8, 5, 5, 8], slack: 2, about: 'Three long lines rhyme, two short ones rhyme. The last line should land the joke.' },
    { id: 'triolet', name: 'Triolet', stanzas: [8], rhyme: 'abaaabab', repeats: [[4, 1], [7, 1], [8, 2]], about: 'Eight lines, and five are repeats. Write a first line that can mean something new by the third time.' },
    { id: 'sonnet', name: 'Sonnet', stanzas: [4, 4, 4, 2], rhyme: 'ababcdcdefefgg', syllables: all(14, 10), slack: 1, about: 'Shakespeare’s shape. Three quatrains build a thought, then the couplet turns it or closes it.' },
    { id: 'villanelle', name: 'Villanelle', stanzas: [3, 3, 3, 3, 3, 4], rhyme: 'abaabaabaabaabaabaa', repeats: [[6, 1], [9, 3], [12, 1], [15, 3], [18, 1], [19, 3]], about: 'Two lines keep coming back until they meet at the end. Good for what you can’t stop thinking about.' },
    { id: 'pantoum', name: 'Pantoum', stanzas: [4, 4, 4, 4], repeats: [[5, 2], [7, 4], [9, 6], [11, 8], [13, 10], [14, 3], [15, 12], [16, 1]], about: 'The second and fourth lines of each stanza become the first and third of the next. The poem ends on its own first line.' },
    { id: 'sestina', name: 'Sestina', stanzas: [6, 6, 6, 6, 6, 6, 3], endWords: SESTINA, about: 'Six end words return in a new order in every stanza. Pick words with more than one meaning. The last three lines use all six.' },
  ].map((f) => ({ ...f, lines: f.stanzas.reduce((a, b) => a + b) }));

  // Words
  function readWords(data) {
    const words = new Map(), groups = [];
    data.split('\n').forEach((line, g) => {
      const group = line.split(' ').map((entry) => ({ word: entry.slice(0, -1), syllables: Number(entry.slice(-1)) }));
      groups.push(group);
      for (const { word, syllables } of group) {
        const known = words.get(word) || { syllables: new Set(), groups: [] };
        known.syllables.add(syllables);
        known.groups.push(g);
        words.set(word, known);
      }
    });
    return { words, groups };
  }

  const tidy = (word) => word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").replace(/^[^a-z]+|[^a-z]+$/g, '');

  // For words the dictionary lacks: count groups of vowels, then adjust for silent endings.
  function guess(word) {
    const w = word.replace(/[^a-z]/g, '');
    if (!w) return 0;
    let n = (w.match(/[aeiouy]+/g) || []).length;
    if (/[^aeiouyl]e$/.test(w) || /[aeiouy]le$/.test(w)) n -= 1;
    if (/[^aeiouytd]ed$/.test(w)) n -= 1;
    if (/[^aeiouyscxzgh]es$/.test(w) && !/[^aeiouy]les$/.test(w)) n -= 1;
    if (/(ia|io|eo|ua|uo|ying|[^cstg]ious?)(?!u)/.test(w) && !/(tia|cia|gia|tio|sio|cio|gio|qua|quo|gua|guo)/.test(w)) n += 1;
    return Math.max(1, n);
  }

  // [fewest, most], because words like "fire" and "every" can be said two ways.
  function wordSyllables(raw, dict) {
    const word = tidy(raw);
    if (!word) return [0, 0];
    const known = dict && (dict.words.get(word) || (/[^s]'s$|s'$/.test(word) && !/(s|x|z|ch|sh|ce|ge)'s$/.test(word) && dict.words.get(word.replace(/'s$|'$/, ''))));
    if (!known) return all(2, guess(word));
    return [Math.min(...known.syllables), Math.max(...known.syllables)];
  }

  function lineSyllables(line, dict) {
    return line.split(/[\s—–-]+/).reduce(([low, high], word) => {
      const [a, b] = wordSyllables(word, dict);
      return [low + a, high + b];
    }, [0, 0]);
  }

  const lastWord = (line) => tidy(line.trim().split(/[\s—–-]+/).filter(tidy).pop() || '');

  // true, false, or null when either word is not in the dictionary.
  function rhymes(a, b, dict) {
    const one = dict.words.get(tidy(a)), two = dict.words.get(tidy(b));
    if (!one || !two) return null;
    return one.groups.some((g) => two.groups.includes(g));
  }

  function findRhymes(raw, dict) {
    const word = tidy(raw), known = dict.words.get(word);
    if (!known) return null;
    const found = new Map();
    for (const g of known.groups) for (const r of dict.groups[g]) if (r.word !== word) found.set(r.word, r.syllables);
    const bySyllables = [];
    for (const [w, n] of [...found].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))) {
      if (bySyllables.at(-1)?.syllables !== n) bySyllables.push({ syllables: n, words: [] });
      bySyllables.at(-1).words.push(w);
    }
    return bySyllables;
  }

  const poemLines = (text) => text.split('\n').filter((line) => line.trim());
  const plain = (line) => line.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ').trim();

  // One entry for each line the form asks for. "ok" is true, false, or null when there is nothing to say yet.
  function checkForm(form, text, dict) {
    const lines = poemLines(text);
    const rows = [];
    for (let i = 0; i < form.lines; i++) {
      const written = i < lines.length;
      const notes = [];
      const repeat = form.repeats?.find(([line]) => line === i + 1)?.[1];
      if (repeat) notes.push({ text: 'repeats line ' + repeat, ok: written ? plain(lines[i]) === plain(lines[repeat - 1]) : null });
      if (form.syllables) {
        const aim = form.syllables[i], slack = form.slack || 0;
        const [low, high] = written ? lineSyllables(lines[i], dict) : [0, 0];
        const range = low === high ? String(low) : low + '–' + high;
        notes.push({
          text: written ? range + ' of ' + (slack ? 'about ' : '') + aim + ' syllables' : (slack ? 'about ' : '') + aim + ' syllables',
          ok: written ? high >= aim - slack && low <= aim + slack : null,
        });
      }
      if (form.rhyme && !repeat) {
        const first = form.rhyme.indexOf(form.rhyme[i]);
        if (first < i) {
          const target = lines[first] && lastWord(lines[first]);
          const same = written && lastWord(lines[i]) === target;
          notes.push({ text: 'rhymes with ' + (target ? '“' + target + '”' : 'line ' + (first + 1)) + (same ? ' (same word)' : ''), ok: written && target && dict && !same ? rhymes(lastWord(lines[i]), target, dict) : null });
        }
      }
      if (form.endWords && i >= 6) {
        const from = form.endWords[i];
        if (from) {
          const target = lines[from - 1] && lastWord(lines[from - 1]);
          notes.push({ text: 'ends with ' + (target ? '“' + target + '”' : 'the end word of line ' + from), ok: written ? lastWord(lines[i]) === target : null });
        } else {
          const ends = lines.slice(0, 6).map(lastWord);
          const closing = new Set(lines.slice(36, 39).join(' ').split(/[\s—–-]+/).map(tidy));
          const missing = ends.filter((w) => !closing.has(w));
          if (i === 36) notes.push({ text: missing.length || !written ? 'lines 37 to 39 use all six end words' : 'all six end words are here', ok: lines.length >= 39 ? !missing.length : null });
        }
      }
      rows.push({ line: i + 1, written, notes });
    }
    return { rows, written: lines.length, extra: Math.max(0, lines.length - form.lines) };
  }

  // The repeated lines due next, with the blank lines between stanzas, ready to add to the end.
  function nextRepeats(form, text) {
    const lines = poemLines(text);
    const starts = new Set();
    form.stanzas.reduce((at, n) => (starts.add(at + n), at + n), 0);
    let add = '';
    for (let n = lines.length + 1; n <= form.lines; n++) {
      const from = form.repeats?.find(([line]) => line === n)?.[1];
      if (!from) break;
      const line = lines[from - 1].trimEnd().replace(/[,;:]$/, '');
      add += (n > 1 ? (starts.has(n - 1) ? '\n\n' : '\n') : '') + line;
      lines.push(line);
    }
    return add && text.trimEnd() + add;
  }

  return { FORMS, readWords, guess, wordSyllables, lineSyllables, lastWord, rhymes, findRhymes, poemLines, checkForm, nextRepeats };
});
