const { test } = require('node:test');
const assert = require('node:assert/strict');
const lib = require('../lib.js');
const poem = require('../forms.js');

global.window = {};
require('../prompts.js');
const { prompts, sections } = window.PROMPTS;

test('prompts are numbered in order, unique and in a known section', () => {
  assert.equal(prompts.length, 2200);
  assert.equal(new Set(prompts.map((p) => p.text.toLowerCase())).size, prompts.length);
  const names = new Set(sections.map((s) => s.name));
  prompts.forEach((p, i) => {
    assert.equal(p.id, i + 1);
    assert.ok(p.text.trim());
    assert.ok(names.has(p.section), p.section);
  });
  for (const name of names) assert.ok(prompts.some((p) => p.section === name), name + ' is empty');
});

test('search matches every word, a number matches one prompt, filters combine', () => {
  const words = lib.filterPrompts(prompts, { query: '  Object   FORGIVE ' });
  assert.ok(words.some((p) => p.id === 1));
  assert.ok(words.every((p) => /object/i.test(p.text + p.section) && /forgive/i.test(p.text + p.section)));
  assert.deepEqual(lib.filterPrompts(prompts, { query: '42' }).map((p) => p.id), [42]);
  assert.equal(lib.filterPrompts(prompts, { query: '9999' }).length, 0);
  const family = prompts.find((p) => p.section === 'Family').id;
  assert.deepEqual(lib.filterPrompts(prompts, { section: 'Family', ids: new Set([1, family]) }).map((p) => p.id), [family]);
});

test('the daily prompt holds all day and visits every prompt before repeating', () => {
  const at = (d, h) => lib.dailyIndex(new Date(2026, 11, d, h), prompts.length);
  assert.equal(at(28, 0), at(28, 23));
  assert.notEqual(at(28, 12), at(29, 12));
  const seen = new Set();
  for (let i = 0; i < prompts.length; i++) seen.add(lib.dailyIndex(new Date(2026, 0, 1 + i, 12), prompts.length));
  assert.equal(seen.size, prompts.length);
});

test('counts and the clock', () => {
  assert.equal(lib.countWords(''), 0);
  assert.equal(lib.countWords(' one\n two  three '), 3);
  assert.equal(lib.countLines('a\n\n b\n'), 2);
  assert.equal(lib.formatClock(600), '10:00');
  assert.equal(lib.formatClock(59.2), '1:00');
  assert.equal(lib.formatClock(-3), '0:00');
});

test('stored data is checked before use', () => {
  assert.equal(lib.readState(null, 10), null);
  assert.equal(lib.readState({ version: 2, saved: [], drafts: {} }, 10), null);
  const { state, dropped } = lib.readState({ version: 1, saved: [3, 3, 99, 'x'], drafts: { 4: { title: 7, text: 'ok', updated: 'never' }, 5: { text: 9 }, 11: { text: 'out of range' } } }, 10);
  assert.deepEqual(state.saved, [3]);
  assert.deepEqual(Object.keys(state.drafts), ['4']);
  assert.equal(state.drafts[4].title, '');
  assert.equal(dropped, 5);
});

test('restoring a backup never loses writing', () => {
  const draft = (text, day, title = '') => ({ title, text, updated: `2026-12-${day}T00:00:00.000Z` });
  const ours = { version: 1, saved: [1], drafts: { 1: draft('old words', '01', 'Mine'), 2: draft('same', '01') } };
  const theirs = { version: 1, saved: [1, 2], drafts: { 1: draft('new words', '05'), 2: draft('same', '09'), 3: draft('only theirs', '02') } };
  const merged = lib.mergeStates(ours, theirs);
  assert.deepEqual(merged.saved, [1, 2]);
  assert.equal(merged.drafts[1].text, 'new words\n\n---\n\nold words');
  assert.equal(merged.drafts[1].title, 'Mine');
  assert.equal(merged.drafts[2].text, 'same');
  assert.equal(merged.drafts[3].text, 'only theirs');
  assert.deepEqual(lib.mergeStates(merged, theirs), merged, 'restoring twice changes nothing');
});

test('a downloaded draft names its prompt', () => {
  const file = lib.draftFile(prompts[0], { title: '', text: 'Line one\n' });
  assert.match(file, /^Untitled\n\nLine one\n/);
  assert.ok(file.includes('Prompt 1 (Confession & Apology): ' + prompts[0].text));
});

const dict = poem.readWords(require('../words.js'));
const form = (id) => poem.FORMS.find((f) => f.id === id);
const marks = (result) => result.rows.map((r) => r.notes.map((n) => n.ok));

test('syllables come from the dictionary, with a guess for other words', () => {
  assert.deepEqual(poem.lineSyllables('I’m the baker’s quiet daughter', dict), [8, 8]);
  assert.deepEqual(poem.wordSyllables('fire', dict), [1, 2]);
  assert.deepEqual(poem.lineSyllables('half-light — and “bread,”', dict), [4, 4]);
  assert.equal(poem.guess('blorple'), 2);
  assert.deepEqual(poem.wordSyllables('Café', dict), [2, 2]);
  let right = 0;
  for (const [word, known] of dict.words) if (known.syllables.has(poem.guess(word))) right += 1;
  assert.ok(right / dict.words.size > 0.9);
});

test('rhymes go by sound, not spelling', () => {
  assert.equal(poem.rhymes('light', 'kite', dict), true);
  assert.equal(poem.rhymes('cough', 'though', dict), false);
  assert.equal(poem.rhymes('light', 'zzyx', dict), null);
  const found = poem.findRhymes('Light,', dict);
  assert.equal(found[0].syllables, 1);
  assert.ok(found[0].words.includes('night') && !found[0].words.includes('light'));
  assert.equal(poem.findRhymes('zzyx', dict), null);
});

test('a haiku is checked line by line', () => {
  const good = 'An old silent pond\nA frog jumps into the pond\nSplash! Silence again'; // after Bashō
  assert.deepEqual(marks(poem.checkForm(form('haiku'), good, dict)), [[true], [true], [true]]);
  const result = poem.checkForm(form('haiku'), 'Pond\n\nA frog', dict);
  assert.deepEqual(marks(result), [[false], [false], [null]]);
  assert.equal(poem.checkForm(form('haiku'), good + '\nmore', dict).extra, 1);
});

test('Shakespeare’s 18th passes as a sonnet, apart from rhymes that have shifted', () => {
  const text = `Shall I compare thee to a summer’s day?\nThou art more lovely and more temperate:\nRough winds do shake the darling buds of May,\nAnd summer’s lease hath all too short a date;\nSometime too hot the eye of heaven shines,\nAnd often is his gold complexion dimm'd;\nAnd every fair from fair sometime declines,\nBy chance or nature’s changing course untrimm'd;\nBut thy eternal summer shall not fade,\nNor lose possession of that fair thou ow’st;\nNor shall death brag thou wander’st in his shade,\nWhen in eternal lines to time thou grow’st:\nSo long as men can breathe or eyes can see,\nSo long lives this, and this gives life to thee.`;
  const result = poem.checkForm(form('sonnet'), text, dict);
  assert.ok(result.rows.every((r) => r.notes[0].ok), JSON.stringify(result.rows.filter((r) => !r.notes[0].ok)));
  for (const line of [3, 7, 11, 14]) assert.equal(result.rows[line - 1].notes[1].ok, true, 'line ' + line);
});

test('repeating forms fill their own lines and then pass', () => {
  for (const f of poem.FORMS.filter((x) => x.repeats)) {
    let text = '', n = 0;
    while (poem.poemLines(text).length < f.lines) {
      const filled = poem.nextRepeats(f, text);
      text = filled || text + (text ? '\n' : '') + 'line number ' + ++n;
      assert.ok(n < 40);
    }
    const result = poem.checkForm(f, text, dict);
    assert.equal(result.written, f.lines, f.name);
    assert.ok(result.rows.flatMap((r) => r.notes).filter((x) => x.text.startsWith('repeats')).every((x) => x.ok), f.name);
    assert.equal(n, f.lines - f.repeats.length);
  }
  assert.equal(poem.nextRepeats(form('haiku'), 'a'), '');
});

test('a sestina follows its end words', () => {
  const ends = ['door', 'salt', 'hand', 'rain', 'name', 'light'];
  const text = form('sestina').endWords.map((n) => 'the ' + ends[n - 1]).concat('door salt', 'hand rain', 'name light');
  assert.ok(poem.checkForm(form('sestina'), text.join('\n'), dict).rows.slice(6, 37).every((r) => r.notes[0].ok));
  text[6] = 'the door';
  assert.equal(poem.checkForm(form('sestina'), text.join('\n'), dict).rows[6].notes[0].ok, false);
});

test('versions are kept once, capped, compared and merged', () => {
  let draft = { title: '', text: 'a\nb', updated: '2026-12-01T00:00:00.000Z' };
  draft = lib.keepVersion(draft, '2026-12-01T00:00:00.000Z');
  assert.equal(lib.keepVersion(draft, '2026-12-02T00:00:00.000Z'), draft);
  for (let i = 0; i < 25; i++) draft = lib.keepVersion({ ...draft, text: 'v' + i }, '2026-12-03T00:00:00.000Z');
  assert.equal(draft.versions.length, 20);
  assert.equal(draft.versions.at(-1).text, 'v24');
  assert.deepEqual(lib.diffLines('a\nb\nc', 'a\nx\nc').map((d) => d.kind), ['same', 'out', 'in', 'same']);
  const { state } = lib.readState({ version: 1, saved: [], drafts: { 1: { ...draft, form: 'haiku', versions: [...draft.versions, { text: 3 }] } } }, 5);
  assert.equal(state.drafts[1].versions.length, 20);
  assert.equal(state.drafts[1].form, 'haiku');
  const other = { version: 1, saved: [], drafts: { 1: { title: '', text: 'v24', updated: '2026-12-04T00:00:00.000Z', versions: [{ title: '', text: 'theirs', at: '2026-12-04T00:00:00.000Z' }] } } };
  const merged = lib.mergeStates({ version: 1, saved: [], drafts: { 1: draft } }, other);
  assert.equal(merged.drafts[1].versions.at(-1).text, 'theirs');
  assert.deepEqual(lib.mergeStates(merged, other), merged);
});
