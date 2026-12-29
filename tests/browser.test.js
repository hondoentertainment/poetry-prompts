// Opens the real page from disk. No server or network is needed.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const url = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
let browser;
before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }); });
after(() => browser?.close());

async function open(t, options = {}, hash = '') {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.goto(url + hash);
  return page;
}

test('write, reload, find the draft, then delete it', async (t) => {
  const page = await open(t);
  await page.click('#p2 .write');
  await page.fill('#desk-title', 'Twelve');
  await page.fill('#desk-text', 'I am hiding\nthe broken lamp <b>');
  assert.match(await page.textContent('#desk-status'), /Saved in this browser · 7 words · 2 lines/);
  await page.click('#desk-close');
  assert.equal(await page.textContent('#nwritten'), '1');
  await page.reload();
  await page.click('[data-view=written]');
  assert.equal(await page.locator('#list li').count(), 1);
  await page.click('#p2 .write');
  assert.equal(await page.inputValue('#desk-text'), 'I am hiding\nthe broken lamp <b>');
  page.on('dialog', (d) => d.accept());
  await page.click('#desk-delete');
  await page.waitForSelector('#empty', { state: 'visible' });
  assert.match(await page.textContent('#empty'), /No drafts yet/);
});

test('saved prompts, search and links', async (t) => {
  const page = await open(t, {}, '#p700');
  assert.ok(await page.locator('#p700.pick').isVisible());
  await page.click('#p700 .star');
  await page.click('[data-view=saved]');
  assert.equal(await page.locator('#list li').count(), 1);
  await page.click('#p700 .star');
  assert.match(await page.textContent('#empty'), /Nothing saved yet/);
  await page.click('[data-view=all]');
  await page.fill('#q', 'grocery receipt');
  await page.waitForSelector('#p5 mark');
  assert.ok(await page.isHidden('#today'));
});

test('a backup restores in a fresh browser, and a wrong file changes nothing', async (t) => {
  const first = await open(t, { acceptDownloads: true });
  await first.click('#p1 .star');
  await first.click('#p3 .write');
  await first.fill('#desk-text', 'Because. Because.');
  await first.click('#desk-close');
  const [download] = await Promise.all([first.waitForEvent('download'), first.click('#backup')]);
  const buffer = fs.readFileSync(await download.path());
  const second = await open(t);
  const upload = (b) => second.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: b });
  await upload(Buffer.from('{"version":9}'));
  await second.waitForFunction(() => /isn’t a Poetry Prompts backup/.test(document.getElementById('toast').textContent));
  assert.equal(await second.textContent('#nwritten'), '0');
  await upload(buffer);
  await second.waitForFunction(() => document.getElementById('nwritten').textContent === '1');
  assert.equal(await second.textContent('#nsaved'), '1');
});

test('the timer ends with a message', async (t) => {
  const page = await open(t);
  await page.clock.install();
  await page.click('#today-write');
  await page.selectOption('#desk-minutes', '5');
  await page.click('#desk-timer');
  assert.equal(await page.textContent('#desk-clock'), '5:00');
  await page.clock.runFor(301000);
  assert.match(await page.textContent('#toast'), /Time\./);
  assert.equal(await page.textContent('#desk-timer'), 'Start');
});

test('a full or blocked store is reported while writing', async (t) => {
  const page = await open(t);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await page.click('#p1 .write');
  await page.fill('#desk-text', 'words');
  assert.match(await page.textContent('#desk-status'), /could not save/);
});

test('fits a phone', async (t) => {
  const page = await open(t, { viewport: { width: 360, height: 640 } });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('#p1 .write');
  assert.ok(await page.isVisible('#desk-text'));
  assert.ok(await page.evaluate(() => document.querySelector('.desk').scrollWidth <= innerWidth));
});
