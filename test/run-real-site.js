// Runs the userscript (in the GM test harness) against the real https://cluesbysam.com/ in Chromium.
// It uses only corner tags and the userscript's own marks; it never reveals a card.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { buildHarness } = require('./harness');

const OUT = process.argv[2] || path.join(__dirname, 'out-real');
fs.mkdirSync(OUT, { recursive: true });
const EXT = buildHarness(fs.mkdtempSync(path.join(OUT, 'harness-')));

const swatchSel = (act, k) =>
  (act === 'mark' ? '[data-act="corner"][data-w="free"]' : act.startsWith('corner:') ? `[data-act="corner"][data-w="${act.slice(7)}"]` : `[data-act="${act}"]`) + `[data-k="${k}"]`;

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
  const rawTagStyle = (coord) =>
    page.evaluate((c) => {
      const el = [...document.querySelectorAll('#grid .card')].find((x) => x.querySelector('.coord').textContent === c);
      return el.querySelector('.tag').getAttribute('style');
    }, coord);
  const hold = async (coord, corner, steps) => {
    const b = await card(coord).boundingBox();
    const x = b.x + b.width / 2;
    const y = b.y + b.height * (corner ? 0.75 : 0.25);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(450);
    await page.mouse.move(x, y + steps * 35, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(200);
  };
  const menuPick = async (coord, act, k) => {
    await card(coord).click({ modifiers: ['Alt'], position: { x: 40, y: 60 } });
    await page.waitForSelector('.cbsx-menu', { timeout: 3000 });
    await page.click(`.cbsx-menu ${swatchSel(act, k)}`);
    await page.waitForTimeout(150);
  };

  // the game's own right-click still works
  await card('A1').click({ button: 'right' });
  await page.waitForTimeout(300);
  console.log('      A1 tag style after game right-click:', await rawTagStyle('A1'));
  check((await page.locator('.cbsx-menu').count()) === 0 && (await tagsOf('A1')) !== '[0,0]', `game right-click set A1's top tag: ${await tagsOf('A1')}`);

  // a real press-and-hold on B1's bottom half
  await hold('B1', 1, 1);
  check((await tagsOf('B1')) !== '[0,0]', `real hold gesture set B1's tags: ${await tagsOf('B1')}`);

  // our marks via Alt+click
  await menuPick('A2', 'mark', 'x6');
  await menuPick('B3', 'mark', 'x6');
  await menuPick('A2', 'origin', 't4');
  check((await page.locator('.cbsx-corner').count()) === 2 && (await page.locator('.cbsx-stars span').count()) === 1, 'Alt+click menu adds bottom-left colours and a ★');
  check((await page.locator('.cbsx-item').count()) === 1, 'starting a ★ took an automatic snapshot');

  await page.click('.cbsx-panel [data-act="snap"]');
  await page.waitForTimeout(200);
  const snapTags = { A1: await tagsOf('A1'), B1: await tagsOf('B1'), C1: await tagsOf('C1') };
  const snapStatus = await page.evaluate(() => [...document.querySelectorAll('.cbsx-item')][0].querySelector('.cbsx-sub').textContent);
  console.log('      snapshot:', snapStatus, JSON.stringify(snapTags));
  await page.screenshot({ path: path.join(OUT, 'real-1-board.png') });

  // change the game's tags and our marks
  await card('A1').click({ button: 'right' });
  await hold('C1', 0, 2);
  await page.click('.cbsx-panel [data-act="clear-marks"]');
  await page.click('.cbsx-panel [data-act="clear-marks"]');
  await page.waitForTimeout(200);
  const changed = { A1: await tagsOf('A1'), B1: await tagsOf('B1'), C1: await tagsOf('C1') };
  console.log('      changed to:', JSON.stringify(changed));

  // restore
  await page.locator('.cbsx-item [data-act="restore"]').first().click();
  await page.waitForFunction(() => /Restored|except/.test(document.querySelector('.cbsx-status')?.textContent || ''), null, { timeout: 30000 });
  console.log('      status:', await page.locator('.cbsx-status').textContent());
  const after = { A1: await tagsOf('A1'), B1: await tagsOf('B1'), C1: await tagsOf('C1') };
  check(JSON.stringify(after) === JSON.stringify(snapTags), `restore put the real game's tags back: ${JSON.stringify(after)}`);
  check((await page.locator('.cbsx-corner').count()) === 2, 'restore brought back the ↙ marks');
  await page.locator('.cbsx-item [data-act="view"]').first().click();
  await page.waitForSelector('.cbsx-modal');
  await page.screenshot({ path: path.join(OUT, 'real-2-viewer.png') });
  await page.keyboard.press('Escape');

  // the menu's game corners: extra colours are drawn by the script, the game's colours go into its own tags
  const ov = async (coord) => (await page.waitForTimeout(300), page.evaluate((c) => {
    const el = [...document.querySelectorAll('#grid .card')].find((x) => x.querySelector('.coord').textContent === c);
    return [...el.parentElement.querySelectorAll('.cbsx-corner')].map((d) => d.className.replace('cbsx-corner cbsx-c-', '')).sort().join(',');
  }, coord));
  await menuPick('C2', 'corner:top', 'x16');
  await page.waitForTimeout(700);
  check((await tagsOf('C2')) === '[0,0]' && (await ov('C2')) === 'top', `dark blue top-right on C2 is drawn by the script: ${await tagsOf('C2')} ${await ov('C2')}`);
  await menuPick('C2', 'corner:top', 't3');
  await page.waitForTimeout(900);
  check((await tagsOf('C2')) === '[3,0]' && (await ov('C2')) === '', `green top-right on C2 goes into the game's own tag: ${await tagsOf('C2')}`);
  await menuPick('D2', 'corner:bottom', 'x5');
  check((await ov('D2')) === 'bottom', 'purple bottom-right drawn on D2');
  await page.screenshot({ path: path.join(OUT, 'real-3-corners.png') });
  const clearBottom = page.locator('.clear-buttons button').nth(1);
  if (await clearBottom.count()) {
    await clearBottom.click();
    check((await ov('D2')) === '' && (await tagsOf('B1')) === '[0,0]', "the game's bottom Clear button clears its bottom tags and the script's bottom colours");
  } else {
    console.log('      (no separate bottom Clear button on the page; skipped)');
  }
  await card('A3').click({ modifiers: ['Alt'], position: { x: 40, y: 60 } });
  await page.waitForSelector('.cbsx-menu');
  await page.screenshot({ path: path.join(OUT, 'real-4-menu.png') });
  await page.keyboard.press('Escape');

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
