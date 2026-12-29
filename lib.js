// Page logic with no DOM access, so Node can test it directly.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PromptLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_DRAFT = 100000;

  function filterPrompts(prompts, options) {
    const raw = (options.query || '').trim();
    const number = /^\d+$/.test(raw) ? Number(raw) : null;
    const words = number === null ? raw.toLowerCase().split(/\s+/).filter(Boolean) : [];
    return prompts.filter((p) => {
      if (options.section && p.section !== options.section) return false;
      if (options.ids && !options.ids.has(p.id)) return false;
      if (number !== null) return p.id === number;
      const text = (p.text + ' ' + p.section).toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }

  // Everyone who opens the page on the same local calendar day sees the same prompt.
  // The step shares no factor with 2,200, so a full cycle uses every prompt once.
  function dailyIndex(date, length) {
    const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    let step = 617;
    while (gcd(step, length) !== 1) step += 1;
    return (((day % length) * step) % length + length) % length;
  }

  function gcd(a, b) {
    return b ? gcd(b, a % b) : a;
  }

  function countWords(text) {
    return (text.match(/\S+/g) || []).length;
  }

  function countLines(text) {
    return text.split('\n').filter((line) => line.trim()).length;
  }

  function formatClock(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function emptyState() {
    return { version: 1, saved: [], drafts: {} };
  }

  // Accepts a stored or imported value. Bad entries are dropped and counted.
  function readState(value, promptCount) {
    if (!value || typeof value !== 'object' || value.version !== 1) return null;
    if (!Array.isArray(value.saved) || !value.drafts || typeof value.drafts !== 'object') return null;
    const valid = (id) => Number.isInteger(id) && id >= 1 && id <= promptCount;
    const state = emptyState();
    let dropped = 0;
    for (const id of value.saved) {
      if (valid(id) && !state.saved.includes(id)) state.saved.push(id);
      else dropped += 1;
    }
    for (const [key, draft] of Object.entries(value.drafts)) {
      const id = Number(key);
      if (!valid(id) || !draft || typeof draft.text !== 'string' || draft.text.length > MAX_DRAFT) {
        dropped += 1;
        continue;
      }
      state.drafts[id] = {
        title: typeof draft.title === 'string' ? draft.title.slice(0, 200) : '',
        text: draft.text,
        updated: Number.isFinite(Date.parse(draft.updated)) ? draft.updated : new Date(0).toISOString(),
      };
    }
    return { state, dropped };
  }

  // Importing never discards writing: the newer draft wins, and the other one is
  // kept beneath it when the words differ.
  function mergeStates(current, incoming) {
    const merged = { version: 1, saved: [...new Set([...current.saved, ...incoming.saved])], drafts: { ...current.drafts } };
    for (const [id, theirs] of Object.entries(incoming.drafts)) {
      const ours = merged.drafts[id];
      if (!ours || !ours.text.trim()) {
        merged.drafts[id] = theirs;
        continue;
      }
      if (!theirs.text.trim() || ours.text.includes(theirs.text)) continue;
      const [first, second] = Date.parse(theirs.updated) > Date.parse(ours.updated) ? [theirs, ours] : [ours, theirs];
      merged.drafts[id] = first.text.includes(second.text)
        ? first
        : { ...first, title: first.title || second.title, text: first.text + '\n\n---\n\n' + second.text };
    }
    return merged;
  }

  function draftFile(prompt, draft) {
    return [draft.title || 'Untitled', '', draft.text.trimEnd(), '', '---', 'Prompt ' + prompt.id + ' (' + prompt.section + '): ' + prompt.text, ''].join('\n');
  }

  return { MAX_DRAFT, filterPrompts, dailyIndex, countWords, countLines, formatClock, emptyState, readState, mergeStates, draftFile };
});
