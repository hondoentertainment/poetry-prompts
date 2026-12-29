const { test } = require('node:test');
const assert = require('node:assert/strict');
const lib = require('../lib.js');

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
