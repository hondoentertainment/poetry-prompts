(function () {
  const { prompts, sections } = window.PROMPTS;
  const lib = window.PromptLib;
  const KEY = 'poetry-prompts.v1';
  const $ = (id) => document.getElementById(id);
  const list = $('list'), q = $('q'), sec = $('sec'), empty = $('empty'), toast = $('toast');
  const desk = $('desk'), deskText = $('desk-text'), deskTitle = $('desk-title'), deskStatus = $('desk-status');
  const views = [...document.querySelectorAll('[data-view]')];

  let view = 'all';
  let current = null; // prompt open on the desk
  let timer = null;
  let blocked = false; // stored data we could not read, so must not overwrite
  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return lib.emptyState();
      const result = lib.readState(JSON.parse(raw), prompts.length);
      if (result && !result.dropped) return result.state;
      // Keep the original before the first save replaces it.
      localStorage.setItem(KEY + '.unreadable', raw);
      return result ? result.state : lib.emptyState();
    } catch (_) {
      blocked = true;
      return lib.emptyState();
    }
  }

  // Another tab may have saved since this one loaded, so start from what is stored.
  function save(change) {
    try {
      const raw = localStorage.getItem(KEY);
      const stored = raw && !blocked ? lib.readState(JSON.parse(raw), prompts.length) : null;
      if (stored) state = stored.state;
      change(state);
      localStorage.setItem(KEY, JSON.stringify(state));
      blocked = false;
      return true;
    } catch (_) {
      change(state);
      return false;
    }
  }

  const NOT_SAVED = 'This browser could not save. Download your draft to keep it.';

  function writtenIds() {
    return Object.keys(state.drafts).map(Number);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function highlight(node, text, words) {
    if (!words.length) {
      node.textContent = text;
      return;
    }
    const pattern = new RegExp('(' + words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    text.split(pattern).forEach((part, i) => node.append(i % 2 ? el('mark', '', part) : part));
  }

  function row(p, words) {
    const li = el('li', p.id > 1000 ? 'new' : '');
    li.id = 'p' + p.id;
    li.dataset.id = p.id;
    li.append(el('span', 'n', p.id));
    const text = el('button', 't');
    text.type = 'button';
    text.title = 'Copy this prompt';
    highlight(text, p.text, words);
    const saved = state.saved.includes(p.id);
    const star = el('button', 'star', saved ? '★' : '☆');
    star.type = 'button';
    star.setAttribute('aria-pressed', saved);
    star.setAttribute('aria-label', 'Save prompt ' + p.id);
    const write = el('button', 'write', state.drafts[p.id] ? 'Open draft' : 'Write');
    write.type = 'button';
    write.setAttribute('aria-label', (state.drafts[p.id] ? 'Open draft for prompt ' : 'Write from prompt ') + p.id);
    li.append(text, star, write);
    return li;
  }

  function render() {
    const raw = q.value.trim();
    const words = /^\d+$/.test(raw) ? [] : raw.split(/\s+/).filter(Boolean);
    const ids = view === 'saved' ? new Set(state.saved) : view === 'written' ? new Set(writtenIds()) : null;
    const hits = lib.filterPrompts(prompts, { query: raw, section: sec.value, ids });
    const page = document.createDocumentFragment();
    let name = null, ol = null;
    for (const p of hits) {
      if (p.section !== name) {
        name = p.section;
        const meta = sections.find((s) => s.name === name);
        const block = el('section');
        const h = el('h2', '', name);
        h.append(el('small', '', meta.n));
        ol = el('ol');
        block.append(h, el('p', 'blurb', meta.blurb), ol);
        page.append(block);
      }
      ol.append(row(p, words));
    }
    list.replaceChildren(page);
    $('today').hidden = Boolean(raw || sec.value || view !== 'all');
    empty.hidden = hits.length > 0;
    empty.textContent =
      view === 'saved' && !state.saved.length ? 'Nothing saved yet. Tap a star to keep a prompt here.'
      : view === 'written' && !writtenIds().length ? 'No drafts yet. Tap Write on any prompt to start one.'
      : 'Nothing matches. Write the prompt you were looking for.';
    $('count').textContent = (hits.length === prompts.length ? 'All ' : '') + hits.length + ' of ' + prompts.length + ' prompts';
    $('nsaved').textContent = state.saved.length;
    $('nwritten').textContent = writtenIds().length;
    views.forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
    const params = new URLSearchParams();
    if (raw) params.set('q', raw);
    if (sec.value) params.set('s', sec.value);
    if (view !== 'all') params.set('v', view);
    history.replaceState(null, '', (params.toString() ? '?' + params : location.pathname) + location.hash);
  }

  function refreshRow(id) {
    if (view !== 'all') return render();
    const old = $('p' + id);
    const raw = q.value.trim();
    if (old) old.replaceWith(row(prompts[id - 1], /^\d+$/.test(raw) ? [] : raw.split(/\s+/).filter(Boolean)));
    $('nsaved').textContent = state.saved.length;
    $('nwritten').textContent = writtenIds().length;
  }

  function show(message) {
    // A modal dialog covers the page, so the toast has to sit inside it.
    (desk.open ? desk : document.body).append(toast);
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(show.t);
    show.t = setTimeout(() => { toast.hidden = true; }, 2600);
  }

  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = el('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function copy(p) {
    const text = p.id + '. ' + p.text;
    try {
      await navigator.clipboard.writeText(text);
      show('Copied #' + p.id);
    } catch (_) {
      const area = el('textarea');
      area.value = text;
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      show(ok ? 'Copied #' + p.id : 'Could not copy. Select the text instead.');
    }
  }

  // Writing desk
  function status(prefix) {
    const text = deskText.value;
    deskStatus.textContent = prefix + ' · ' + lib.countWords(text) + ' words · ' + lib.countLines(text) + ' lines';
  }

  function stopTimer() {
    clearInterval(timer);
    timer = null;
    $('desk-timer').textContent = 'Start';
    $('desk-clock').textContent = '';
  }

  function openDesk(p) {
    current = p;
    const draft = state.drafts[p.id] || { title: '', text: '' };
    $('desk-section').textContent = '#' + p.id + ' · ' + p.section;
    $('desk-prompt').textContent = p.text;
    deskTitle.value = draft.title;
    deskText.value = draft.text;
    // Coming back to a draft keeps it as it was, so a bad session can be undone.
    if (state.drafts[p.id] && Date.now() - Date.parse(state.drafts[p.id].updated) > SITTING) keep(p.id);
    $('desk-delete').hidden = !state.drafts[p.id];
    status(state.drafts[p.id] ? 'Saved in this browser' : 'New draft');
    stopTimer();
    desk.showModal();
    tools.opened();
    deskText.focus();
  }

  const SITTING = 30 * 60000;

  function keep(id) {
    return save((s) => {
      if (s.drafts[id]) s.drafts[id] = lib.keepVersion(s.drafts[id], new Date().toISOString());
    });
  }

  function saveDraft() {
    const id = current.id, title = deskTitle.value, text = deskText.value;
    const ok = save((s) => {
      if (title.trim() || text.trim()) s.drafts[id] = { ...s.drafts[id], title, text, updated: new Date().toISOString() };
      // Clearing the page is not deleting: kept versions stay until the draft is deleted.
      else if (s.drafts[id]?.versions) Object.assign(s.drafts[id], { title, text, updated: new Date().toISOString() });
      else delete s.drafts[id];
    });
    $('desk-delete').hidden = !state.drafts[id];
    status(ok ? 'Saved in this browser' : NOT_SAVED);
    tools.changed();
  }

  const tools = window.DeskTools({
    desk, text: deskText, title: deskTitle, show, download, save: saveDraft,
    draft: () => state.drafts[current.id],
    prompt: () => current,
    keep: () => keep(current.id),
    setForm: (form) => save((s) => {
      const draft = s.drafts[current.id] || { title: '', text: '', updated: new Date().toISOString() };
      s.drafts[current.id] = { ...draft, form };
    }),
  });

  deskText.maxLength = lib.MAX_DRAFT;
  deskText.addEventListener('input', saveDraft);
  deskTitle.addEventListener('input', saveDraft);
  $('desk-close').addEventListener('click', () => desk.close());
  desk.addEventListener('close', () => {
    stopTimer();
    const id = current.id, left = state.drafts[id];
    // A form picked for a poem that was never started is not a draft.
    if (left && !left.title && !left.text && !left.versions) save((s) => { delete s.drafts[id]; });
    refreshRow(id);
    document.querySelector('#p' + id + ' .write')?.focus();
  });
  $('desk-timer').addEventListener('click', () => {
    if (timer) return stopTimer();
    const end = Date.now() + Number($('desk-minutes').value) * 60000;
    const tick = () => {
      const left = (end - Date.now()) / 1000;
      $('desk-clock').textContent = lib.formatClock(left);
      if (left > 0) return;
      stopTimer();
      show('Time. Finish the line you’re on.');
    };
    timer = setInterval(tick, 250);
    $('desk-timer').textContent = 'Stop';
    tick();
    deskText.focus();
  });
  $('desk-download').addEventListener('click', () => {
    if (!deskText.value.trim()) return show('Nothing to download yet.');
    download('prompt-' + current.id + '.txt', lib.draftFile(current, { title: deskTitle.value, text: deskText.value }), 'text/plain;charset=utf-8');
  });
  $('desk-delete').addEventListener('click', () => {
    if (!confirm('Delete this draft and its kept versions? This can’t be undone.')) return;
    deskTitle.value = deskText.value = '';
    save((s) => { delete s.drafts[current.id]; });
    desk.close();
  });

  // List
  list.addEventListener('click', (event) => {
    const li = event.target.closest('li'), button = event.target.closest('button');
    if (!li || !button) return;
    const p = prompts[li.dataset.id - 1];
    if (button.classList.contains('write')) return openDesk(p);
    if (!button.classList.contains('star')) return copy(p);
    const adding = !state.saved.includes(p.id);
    const ok = save((s) => {
      s.saved = s.saved.filter((id) => id !== p.id);
      if (adding) s.saved.push(p.id);
    });
    refreshRow(p.id);
    document.querySelector('#p' + p.id + ' .star')?.focus();
    if (!ok) show('This browser could not save that.');
  });

  function pick(li) {
    list.querySelector('li.pick')?.classList.remove('pick');
    li.classList.add('pick');
    li.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  }

  let wait;
  q.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(render, 80); });
  sec.addEventListener('change', render);
  views.forEach((b) => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
  $('rand').addEventListener('click', () => {
    const items = list.querySelectorAll('li');
    if (items.length) pick(items[Math.floor(Math.random() * items.length)]);
  });
  $('totop').addEventListener('click', (event) => { event.preventDefault(); scrollTo({ top: 0 }); });

  // Backup
  $('backup').addEventListener('click', () => {
    if (!state.saved.length && !writtenIds().length) return show('Nothing to back up yet.');
    download('poetry-prompts-backup.json', JSON.stringify(state, null, 2), 'application/json');
  });
  $('restore').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    let result = null;
    try { result = lib.readState(JSON.parse(await file.text()), prompts.length); } catch (_) { /* reported below */ }
    if (!result) return show('That file isn’t a Poetry Prompts backup. Nothing changed.');
    const ok = save((s) => Object.assign(s, lib.mergeStates(s, result.state)));
    render();
    show(!ok ? 'This browser could not save the backup.' : result.dropped ? 'Restored, but ' + result.dropped + ' entries could not be read.' : 'Backup restored.');
  });

  // Start
  sections.forEach((s) => sec.append(new Option(s.n + ' · ' + s.name, s.name)));
  const today = prompts[lib.dailyIndex(new Date(), prompts.length)];
  $('today-text').textContent = today.text;
  $('today-write').addEventListener('click', () => openDesk(today));
  const params = new URLSearchParams(location.search);
  q.value = params.get('q') || '';
  if (sections.some((s) => s.name === params.get('s'))) sec.value = params.get('s');
  if (['saved', 'written'].includes(params.get('v'))) view = params.get('v');
  render();
  const linked = /^#p\d+$/.test(location.hash) && $(location.hash.slice(1));
  if (linked) pick(linked);
})();
