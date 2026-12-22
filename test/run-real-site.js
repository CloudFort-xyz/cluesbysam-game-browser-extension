// Runs the userscript (in the GM test harness) against the real https://cluesbysam.com/ in Chromium.
// It uses only corner tags and the userscript's own marks; it never reveals a card.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { buildHarness } = require('./harness');

const OUT = process.argv[2] || path.join(__dirname, 'out-real');
fs.mkdirSync(OUT, { recursive: true });
const EXT = buildHarness(fs.mkdtempSync(path.join(OUT, 'harness-')));

let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};

(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(OUT, 'profile-')), {
    channel: 'chromium',
    headless: true,
    ignoreHTTPSErrors: true,
    viewport: { width: 1200, height: 1250 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.goto('https://cluesbysam.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('#grid .card-container > .card', { timeout: 30000 });
  const start = page.locator('.modal-overlay button', { hasText: /^Start$/ });
  if (await start.count()) await start.first().click();
  await page.waitForTimeout(800);
  await page.waitForSelector('.cbsx-panel:not([hidden])', { timeout: 10000 });
  check(true, 'panel appears on the real board');

  const board = await page.evaluate(() =>
    [...document.querySelectorAll('#grid .card-container > .card')].map((c) => ({
      coord: c.querySelector('.coord')?.textContent,
      name: c.querySelector('h3.name')?.textContent,
      flipped: c.classList.contains('flipped'),
    })),
  );
  console.log('      board:', board.map((c) => `${c.coord} ${c.name}${c.flipped ? '*' : ''}`).join(', '));
  const flipped0 = board.filter((c) => c.flipped).length;

  const card = (coord) => page.locator('#grid .card', { has: page.locator('.coord', { hasText: new RegExp(`^${coord}$`) }) });
  const tagsOf = (coord) =>
    page.evaluate((c) => {
      const el = [...document.querySelectorAll('#grid .card')].find((x) => x.querySelector('.coord').textContent === c);
      return JSON.stringify(
        [...el.querySelectorAll('.tag')].map((t) => Number((/--tag-color:\s*var\(--tag-color-(\d+)\)/.exec(t.getAttribute('style')) || [0, 0])[1])),
      );
    }, coord);
  // Press and hold a quarter of a card; k: colour to drag to, undefined = just let go.
  const hold = async (coord, w, k, { left = false, shot } = {}) => {
    const b = await card(coord).boundingBox();
    const right = (w === 'top' || w === 'bottom') !== left;
    await page.mouse.move(b.x + b.width * (right ? 0.85 : 0.15), b.y + b.height * (w === 'top' || w === 'star' ? 0.15 : 0.85));
    await page.mouse.down();
    await page.waitForTimeout(400);
    if (await page.locator('.color-picker').count()) gamePicker = true;
    if (k !== undefined) {
      const s = await page.locator(`.cbsx-pick [data-k="${k}"]`).boundingBox();
      await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2, { steps: 5 });
    }
    if (shot) await page.screenshot({ path: path.join(OUT, shot) });
    await page.mouse.up();
    await page.waitForTimeout(250);
    if (await page.locator('.modal-overlay').count()) cardOpened = true;
  };
  let gamePicker = false;
  let cardOpened = false;
  const drawn = (coord) =>
    page.evaluate((c) => {
      const el = [...document.querySelectorAll('#grid .card')].find((x) => x.querySelector('.coord').textContent === c).parentElement;
      const key = (e) => /--c:\s*(var\(--tag-color-\d|#\w+)/.exec(e.getAttribute('style'))[1].replace('var(--tag-color-', 't');
      return [
        ...[...el.querySelectorAll('.cbsx-corner')].map((d) => d.className.replace('cbsx-corner cbsx-c-', '') + ':' + key(d)).sort(),
        ...[...el.querySelectorAll('.cbsx-star')].map((d) => '★' + key(d)),
      ].join(' ');
    }, coord);
  const is = async (coord, want, msg) => {
    const got = await drawn(coord);
    check(got === want, `${msg} [${coord}: ${got || 'nothing'}]`);
  };

  // --- holding corners: the script's markers, not the game's
  await hold('A2', 'top', 't4');
  await hold('A2', 'free', 'x5');
  await hold('C2', 'top', 't4');
  await hold('D2', 'bottom', 'x16');
  await hold('B3', 'free', 'x5', { shot: 'real-1-hold.png' });
  await is('A2', 'free:#9c6bff top:t4', 'two corners marked on A2');
  await hold('A2', 'star');
  await is('A2', 'free:#9c6bff top:t4 ★t4', "★ in the first marker's colour");
  check((await page.locator('.cbsx-item').count()) === 0, 'placing the ★ takes no snapshot');
  await hold('A2', 'star');
  console.log('      snapshot:', await page.locator('.cbsx-item .cbsx-name-in').first().inputValue());
  check((await page.locator('.cbsx-item').count()) === 1, 'holding it again takes one');
  const allTags = await page.evaluate(() => [...document.querySelectorAll('#grid .card .tag')].filter((t) => /--tag-color-\d/.test(t.getAttribute('style') || '')).length);
  check(allTags === 0 && !gamePicker && !cardOpened, "no game tag was set, the game's picker never showed, no card was opened");
  await page.screenshot({ path: path.join(OUT, 'real-2-board.png') });

  // --- a tag made with the game itself
  await card('A1').click({ button: 'right' });
  await page.waitForTimeout(300);
  check((await tagsOf('A1')) !== '[0,0]', `game right-click still sets A1's own tag: ${await tagsOf('A1')}`);
  await page.click('.cbsx-panel [data-act="snap"]');
  const withGameTag = await tagsOf('A1');
  await hold('A1', 'top', 't2');
  await page.waitForTimeout(1200);
  check((await tagsOf('A1')) === '[0,0]' && (await drawn('A1')) === 'top:t2', "the script's red replaces it");

  // --- after the script cleared a tag on A1, a click on A1 must still open it (closed again, not answered)
  await card('A1').click({ position: { x: 40, y: 60 } });
  await page.waitForTimeout(300);
  check((await page.locator('.modal-overlay').count()) === 1, 'a short click still opens the card in the game');
  await page.locator('.modal-overlay .btn-close').click();
  await page.waitForTimeout(300);

  // --- clear and restore
  await page.locator('.cbsx-clear').scrollIntoViewIfNeeded();
  const cb = await page.locator('.cbsx-clear').boundingBox();
  await page.screenshot({ path: path.join(OUT, 'real-3-clear.png'), clip: { x: cb.x - 15, y: cb.y - 15, width: 390, height: 120 } });
  check((await page.locator('.bottom button:visible', { hasText: /^Clear tags$/ }).count()) === 0 && (await page.locator('.cbsx-clear button:visible').count()) === 4, "four Clear buttons in place of the game's one");
  // game tags on both corners, so the game shows its two-button form
  await card('C5').click({ button: 'right' });
  await page.locator('.cbsx-pick').waitFor({ state: 'detached' });
  for (const w of ['bottom', 'free', 'star']) {
    await page.click(`.cbsx-clear [data-w="${w}"]`);
    await page.waitForTimeout(150);
  }
  await is('C2', 'top:t4', 'clearing the other corners leaves the top-right markers');
  check((await tagsOf('C5')) === '[1,0]', "and the game's top-right tag");
  await page.click('.cbsx-clear [data-w="top"]');
  await page.waitForTimeout(300);
  check((await tagsOf('C5')) === '[0,0]', "clearing top-right takes the game's tag too");
  check((await page.locator('.cbsx-ov').count()) === 0, 'together they clear every corner and the ★');
  await page.locator('.cbsx-item [data-act="restore"]').first().click();
  await page.waitForFunction(() => /Restored|except/.test(document.querySelector('.cbsx-status')?.textContent || ''), null, { timeout: 30000 });
  console.log('      status:', await page.locator('.cbsx-status').textContent());
  await is('A2', 'free:#9c6bff top:t4 ★t4', 'restore brings back markers and ★');
  check((await tagsOf('A1')) === withGameTag, `and the game's own tag: ${await tagsOf('A1')}`);

  await card('A3').click({ modifiers: ['Alt'], position: { x: 40, y: 60 } });
  await page.waitForSelector('.cbsx-menu');
  await page.screenshot({ path: path.join(OUT, 'real-4-menu.png') });
  await page.keyboard.press('Escape');

  // --- left-handed, set through the game's own preference
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('preferences') || '{}');
    localStorage.setItem('preferences', JSON.stringify({ ...p, colorPickerSide: 'right' }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.cbsx-item', { timeout: 20000 });
  await page.waitForTimeout(500);
  for (let i = 0; i < 3 && (await page.locator('.modal-overlay button').count()); i++) await page.locator('.modal-overlay button').first().click();
  const isLeft = await page.evaluate(() => document.documentElement.classList.contains('left-handed'));
  await hold('B4', 'top', 't3', { left: true });
  await hold('B4', 'star', undefined, { left: true });
  await is('B4', 'top:t3 ★t3', `left-handed (${isLeft}): sides swap`);
  await page.screenshot({ path: path.join(OUT, 'real-5-left.png') });

  // the game's state survives a reload, and so do our snapshots
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.cbsx-item', { timeout: 20000 });
  check((await page.locator('.cbsx-item').count()) === 2, 'snapshots survive a reload on the real site');
  const flipped1 = await page.evaluate(() => document.querySelectorAll('#grid .card.flipped').length);
  check(flipped1 === flipped0, `no card was revealed by the test (${flipped1} revealed, as at the start)`);

  await ctx.close();
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
