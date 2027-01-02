# Poetry Prompts

2,200 poetry prompts in 45 sections, with a place to write from them. Live at [poetry-prompts-site.vercel.app](https://poetry-prompts-site.vercel.app).

- Search by word or number, filter by section, or take a random prompt from the results.
- One prompt is picked for each calendar day.
- **Write** opens a draft under the prompt, with a word count and an optional 5, 10 or 20 minute timer. Drafts save as you type.
- **Form** guides nine forms, from haiku to sestina. It counts syllables, checks rhymes and end words, and adds the repeated lines of a villanelle, pantoum or triolet.
- **Rhymes** finds full rhymes by sound and drops one in at the cursor. It works offline.
- **Versions** keeps up to 20 earlier drafts, shows what changed and brings one back. One is kept for you when you return to a draft after a break.
- **Picture** turns a short poem into a 1080 × 1350 image.
- Star a prompt to keep it. **Saved** and **My drafts** narrow the list.
- Tap a prompt to copy it. Add `#p42` to the address to link to prompt 42.

## Where the writing is kept

Drafts and saved prompts stay in the browser that made them. There is no account and nothing is uploaded, so clearing the browser's data deletes them. **Download a backup** saves everything to a file, and **Restore from a backup** adds it to another browser. Restoring keeps both versions when two drafts of the same prompt differ.

## Run it

It is a static page with no build step.

```sh
./serve.sh          # http://localhost:8000
npm ci
npm test            # prompts, search, dates, backups
npx playwright install chromium
npm run test:e2e    # the page in a real browser
```

Set `CHROMIUM_PATH` to use a Chromium you already have.

## Files

| File | What it holds |
| --- | --- |
| `prompts.js` | The sections and prompts. Keep ids in order, starting at 1. |
| `lib.js` | Search, daily prompt, backup and merge rules, with no page access |
| `forms.js` | Poem forms, syllables and rhymes, with no page access |
| `words.js` | 32,000 words grouped by rhyme, made by `tools/build-words.mjs`. Sources and terms are in `NOTICE`. |
| `desk.js` | The form, rhyme, version and picture tools |
| `app.js` | The page |
| `styles.css` | Colors and layout |
