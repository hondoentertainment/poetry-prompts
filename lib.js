// Page logic with no DOM access, so Node can test it directly.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PromptLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_DRAFT = 100000;
  const MAX_VERSIONS = 20;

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
        updated: readDate(draft.updated),
      };
      if (typeof draft.form === 'string' && /^[a-z]{1,20}$/.test(draft.form)) state.drafts[id].form = draft.form;
      const versions = (Array.isArray(draft.versions) ? draft.versions : [])
        .filter((v) => v && typeof v.text === 'string' && v.text.length <= MAX_DRAFT)
        .map((v) => ({ title: typeof v.title === 'string' ? v.title.slice(0, 200) : '', text: v.text, at: readDate(v.at) }));
      if (versions.length) state.drafts[id].versions = versions.slice(-MAX_VERSIONS);
    }
    return { state, dropped };
  }

  function readDate(value) {
    return Number.isFinite(Date.parse(value)) ? value : new Date(0).toISOString();
  }

  // Keeps the draft as it stands. The same words are never kept twice in a row, and the oldest
  // version goes once there are 20.
  function keepVersion(draft, at) {
    const versions = draft.versions || [], last = versions.at(-1);
    if (!draft.text.trim() || (last && last.text === draft.text && last.title === draft.title)) return draft;
    return { ...draft, versions: [...versions, { title: draft.title, text: draft.text, at }].slice(-MAX_VERSIONS) };
  }

  // Line by line: what stayed, what went and what came.
  function diffLines(before, after) {
    const a = before.split('\n').slice(0, 1500), b = after.split('\n').slice(0, 1500);
    const width = b.length + 1, size = new Uint16Array((a.length + 1) * width);
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        size[i * width + j] = a[i] === b[j] ? size[(i + 1) * width + j + 1] + 1 : Math.max(size[(i + 1) * width + j], size[i * width + j + 1]);
      }
    }
    const out = [];
    let i = 0, j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) { out.push({ kind: 'same', text: a[i] }); i++; j++; }
      else if (j >= b.length || (i < a.length && size[(i + 1) * width + j] >= size[i * width + j + 1])) out.push({ kind: 'out', text: a[i++] });
      else out.push({ kind: 'in', text: b[j++] });
    }
    return out;
  }

  function mergeVersions(ours, theirs) {
    const seen = new Set();
    return [...(ours || []), ...(theirs || [])]
      .filter((v) => { const key = v.title + '\n' + v.text; return !seen.has(key) && seen.add(key); })
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
      .slice(-MAX_VERSIONS);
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
      const versions = mergeVersions(ours.versions, theirs.versions);
      if (versions.length) merged.drafts[id] = { ...ours, versions };
      if (!theirs.text.trim() || ours.text.includes(theirs.text)) continue;
      const [first, second] = Date.parse(theirs.updated) > Date.parse(ours.updated) ? [theirs, ours] : [ours, theirs];
      merged.drafts[id] = first.text.includes(second.text)
        ? first
        : { ...first, title: first.title || second.title, text: first.text + '\n\n---\n\n' + second.text };
      if (versions.length) merged.drafts[id] = { ...merged.drafts[id], versions };
    }
    return merged;
  }

  function draftFile(prompt, draft) {
    return [draft.title || 'Untitled', '', draft.text.trimEnd(), '', '---', 'Prompt ' + prompt.id + ' (' + prompt.section + '): ' + prompt.text, ''].join('\n');
  }

  return { MAX_DRAFT, keepVersion, diffLines, filterPrompts, dailyIndex, countWords, countLines, formatClock, emptyState, readState, mergeStates, draftFile };
});
