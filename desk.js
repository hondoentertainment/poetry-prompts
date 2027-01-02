// The tools under the draft: form, rhymes, versions and picture.
(function () {
  const lib = window.PromptLib, poem = window.PoemForms;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(text, onClick, className) {
    const b = el('button', className, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  // The dictionary is large, so it loads the first time a tool needs it. A script tag works from disk too.
  let words;
  function loadWords() {
    words ||= new Promise((resolve, reject) => {
      const script = el('script');
      script.src = 'words.js';
      script.onload = () => resolve(poem.readWords(window.RHYMES));
      script.onerror = () => { words = null; script.remove(); reject(new Error('words.js')); };
      document.head.append(script);
    });
    return words;
  }

  const PAPERS = [
    { name: 'Night', back: '#121014', ink: '#ece6dc', accent: '#d9a55b' },
    { name: 'Paper', back: '#f6f0e4', ink: '#2a2420', accent: '#9a5a1c' },
    { name: 'Rose', back: '#4a1626', ink: '#fbeee6', accent: '#f0a98f' },
  ];

  function wrap(ctx, text, width) {
    const out = [];
    for (const line of text.split('\n')) {
      const indent = line.match(/^\s*/)[0];
      let row = '', rest = false;
      for (const word of line.trim().split(/\s+/)) {
        const next = row ? row + ' ' + word : (rest ? '   ' : indent) + word;
        if (row && ctx.measureText(next).width > width) { out.push(row); rest = true; row = '   ' + word; }
        else row = next;
      }
      out.push(row);
    }
    return out;
  }

  // Draws the poem as large as fits. Returns false when it would be too small to read.
  function drawPoem(canvas, { title, text, name, paper }) {
    const W = (canvas.width = 1080), H = (canvas.height = 1350), M = 110;
    const ctx = canvas.getContext('2d');
    const face = (size, style = '') => style + ' ' + size + 'px "Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif';
    ctx.fillStyle = paper.back;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = paper.accent;
    ctx.fillRect(M, M, 90, 5);
    ctx.textBaseline = 'top';
    let top = M + 50;
    if (title) {
      let size = 76;
      do { ctx.font = face((size -= 4)); } while (size > 40 && wrap(ctx, title, W - 2 * M).length > 2);
      for (const row of wrap(ctx, title, W - 2 * M).slice(0, 3)) { ctx.fillText(row, M, top); top += size * 1.2; }
      top += 40;
    }
    const room = H - M - (name ? 80 : 0) - top;
    let size = 54, rows;
    do { size -= 2; ctx.font = face(size); rows = wrap(ctx, text.trim(), W - 2 * M); } while (size > 22 && rows.length * size * 1.5 > room);
    const fits = rows.length * size * 1.5 <= room;
    ctx.fillStyle = paper.ink;
    rows.forEach((row, i) => { if ((i + 1) * size * 1.5 <= room) ctx.fillText(row, M, top + i * size * 1.5); });
    if (name) { ctx.fillStyle = paper.accent; ctx.font = face(34, 'italic'); ctx.fillText(name, M, H - M - 34, W - 2 * M); }
    return fits;
  }

  window.DeskTools = function (page) {
    const panel = document.getElementById('panel');
    const tabs = [...document.querySelectorAll('[data-panel]')];
    let open = null, dict = null, look = 0, name = '', wait;

    const withWords = async (then) => {
      const asked = open;
      try { dict = await loadWords(); } catch (_) { /* said where it matters */ }
      if (open === asked) then();
    };

    function choose(which) {
      open = open === which ? null : which;
      tabs.forEach((t) => t.setAttribute('aria-expanded', t.dataset.panel === open));
      panel.hidden = !open;
      panel.replaceChildren();
      if (open) panels[open]();
    }

    function place(text, caret = text.length) {
      page.text.value = text;
      page.text.setSelectionRange(caret, caret);
      page.text.focus();
      page.text.scrollTop = page.text.scrollHeight;
      page.save();
    }

    // Form
    function formPanel() {
      const select = el('select');
      select.id = 'form-pick';
      select.append(new Option('Free verse', ''), ...poem.FORMS.map((f) => new Option(f.name, f.id)));
      select.value = page.draft()?.form || '';
      if (select.selectedIndex < 0) select.value = '';
      const label = el('label', '', 'Form ');
      label.append(select);
      const body = el('div');
      body.id = 'form-body';
      panel.append(label, body);
      select.addEventListener('change', () => {
        if (!page.setForm(select.value)) page.show('This browser could not save that.');
        drawForm();
      });
      drawForm();
      if (!dict) withWords(drawForm);
    }

    function drawForm() {
      const body = document.getElementById('form-body');
      const form = poem.FORMS.find((f) => f.id === document.getElementById('form-pick').value);
      if (!form) return body.replaceChildren(el('p', 'note', 'No rules. Pick a form to see its shape and check each line as you write.'));
      const text = page.text.value, result = poem.checkForm(form, text, dict), filled = poem.nextRepeats(form, text);
      const list = el('ol', 'lines');
      let stanza = 0, left = form.stanzas[0];
      result.rows.forEach((row) => {
        const notes = row.notes.length ? row.notes : [{ text: row.written ? 'written' : 'yours to choose', ok: null }];
        const li = el('li', left === 0 ? 'gap' : '');
        if (left === 0) left = form.stanzas[++stanza];
        left -= 1;
        li.append(el('span', 'n', row.line));
        const body = el('span');
        notes.forEach((note, i) => {
          if (i) body.append(' · ');
          body.append(el('span', note.ok === true ? 'yes' : note.ok === false ? 'off' : '', (note.ok === true ? '✓ ' : note.ok === false ? '✗ ' : '') + note.text));
        });
        li.append(body);
        if (row.line === result.written + 1) li.setAttribute('aria-current', 'true');
        list.append(li);
      });
      const parts = [el('p', 'note', form.about)];
      if (filled) parts.push(button('Add the repeated line' + (poem.poemLines(filled).length - result.written > 1 ? 's' : ''), () => place(filled)));
      if (result.extra) parts.push(el('p', 'note', result.extra + (result.extra === 1 ? ' line' : ' lines') + ' past the end of this form.'));
      parts.push(list);
      if (form.syllables || form.rhyme) parts.push(el('p', 'note', 'Syllables and rhymes come from an American dictionary. Trust your ear over the marks.'));
      body.replaceChildren(...parts);
      // Keep the line being written in view, without moving the page.
      const now = list.querySelector('[aria-current]') || list.lastChild;
      const gap = now.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom;
      if (result.written && gap > 0) panel.scrollTop += gap + 12;
    }

    // Rhymes
    function rhymePanel() {
      const input = el('input');
      input.type = 'text';
      input.id = 'rhyme-word';
      input.autocomplete = 'off';
      input.spellcheck = false;
      const before = page.text.value.slice(0, page.text.selectionEnd).trimEnd();
      input.value = poem.lastWord(before.split('\n').pop());
      const label = el('label', '', 'Rhymes with ');
      label.append(input);
      const out = el('div', 'rhymes');
      const fill = () => {
        if (!dict) return out.replaceChildren(el('p', 'note', 'The rhyme list could not load. Check your connection and open this again.'));
        const word = input.value.trim();
        const found = word && poem.findRhymes(word, dict);
        if (!word) return out.replaceChildren(el('p', 'note', 'Type a word. Tap a rhyme to add it to your draft.'));
        if (!found) return out.replaceChildren(el('p', 'note', 'That word isn’t in the dictionary. Try one that sounds like it.'));
        if (!found.length) return out.replaceChildren(el('p', 'note', 'No full rhymes. Try a near rhyme, or move the word off the end of the line.'));
        out.replaceChildren(...found.flatMap((g) => {
          const row = el('p');
          row.append(...g.words.slice(0, 150).map((w) => button(w, () => insert(w), 'word')));
          return [el('h3', '', g.syllables + (g.syllables === 1 ? ' syllable' : ' syllables')), row];
        }));
      };
      input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(fill, 120); });
      panel.append(label, out);
      withWords(fill);
    }

    function insert(word) {
      const { value, selectionStart, selectionEnd } = page.text;
      const gap = /\S$/.test(value.slice(0, selectionStart)) ? ' ' : '';
      const head = value.slice(0, selectionStart) + gap + word;
      if (head.length + value.length - selectionEnd > lib.MAX_DRAFT) return;
      page.text.value = head + value.slice(selectionEnd);
      page.text.setSelectionRange(head.length, head.length);
      page.save();
      page.show('Added “' + word + '”');
    }

    // Versions
    const when = (at) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

    function versionPanel() {
      const versions = [...(page.draft()?.versions || [])].reverse();
      const list = el('ul', 'versions');
      versions.forEach((v) => {
        const li = el('li');
        const look = button(when(v.at), () => compare(v));
        li.append(look, el('span', 'note', lib.countLines(v.text) + ' lines · ' + lib.countWords(v.text) + ' words'));
        list.append(li);
      });
      panel.replaceChildren(
        el('p', 'note', versions.length ? 'Pick one to see what changed since.' : 'Keep a version before a big change. One is also kept when you come back to a draft after a break.'),
        button('Keep this version', () => {
          const count = page.draft()?.versions?.length || 0, last = page.draft()?.versions?.at(-1)?.at;
          const ok = page.keep(), now = page.draft()?.versions;
          page.show(!ok ? 'This browser could not save that.' : !now ? 'Nothing to keep yet.' : now.length === count && now.at(-1).at === last ? 'Already kept.' : 'Version kept.');
          versionPanel();
        }),
        list
      );
    }

    function compare(version) {
      const diff = el('div', 'diff');
      lib.diffLines(version.text, page.text.value).forEach((d) => {
        const row = el(d.kind === 'out' ? 'del' : d.kind === 'in' ? 'ins' : 'div', '', d.text || ' ');
        diff.append(row);
      });
      panel.replaceChildren(
        el('p', 'note', when(version.at) + (version.title ? ' · ' + version.title : '') + '. Struck lines are only in that version. Underlined lines are only in your draft now.'),
        diff,
        button('Bring this version back', () => {
          page.keep();
          page.title.value = version.title;
          place(version.text);
          page.show('Brought back. What you had is in Versions.');
          versionPanel();
        }),
        button('All versions', versionPanel)
      );
      panel.querySelector('button').focus();
    }

    // Picture
    function picturePanel() {
      const canvas = el('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Your poem as a picture');
      const note = el('p', 'note');
      const sign = el('input');
      sign.type = 'text';
      sign.id = 'sign';
      sign.maxLength = 60;
      sign.value = name;
      const label = el('label', '', 'Signed ');
      label.append(sign);
      const colors = el('div', 'tabs');
      colors.setAttribute('role', 'group');
      colors.setAttribute('aria-label', 'Colors');
      const save = button('Save picture', () => canvas.toBlob((blob) => {
        if (!blob) return page.show('This browser could not make the picture.');
        page.download('poem-' + page.prompt().id + '.png', blob, 'image/png');
      }));
      const draw = () => {
        const text = page.text.value;
        const fits = drawPoem(canvas, { title: page.title.value.trim(), text, name: name.trim(), paper: PAPERS[look] });
        save.disabled = !text.trim() || !fits;
        note.textContent = !text.trim() ? 'Write something first.' : fits ? '1080 × 1350, the tall size most feeds show whole.' : 'Too long to read in one picture. Try a few stanzas.';
        [...colors.children].forEach((b, i) => b.setAttribute('aria-pressed', i === look));
      };
      PAPERS.forEach((p, i) => colors.append(button(p.name, () => { look = i; draw(); })));
      sign.addEventListener('input', () => { name = sign.value; draw(); });
      const side = el('div', 'side');
      side.append(label, colors, save, note);
      const row = el('div', 'picture');
      row.append(canvas, side);
      panel.append(row);
      redraw = draw;
      draw();
    }
    let redraw = () => {};

    const panels = { form: formPanel, rhymes: rhymePanel, versions: versionPanel, picture: picturePanel };
    tabs.forEach((t) => t.addEventListener('click', () => choose(t.dataset.panel)));

    return {
      // A draft already in a form opens with its guide showing.
      opened() {
        open = null;
        choose(page.draft()?.form ? 'form' : null);
      },
      changed() {
        if (open === 'form') drawForm();
        if (open === 'picture') redraw();
      },
    };
  };
})();
