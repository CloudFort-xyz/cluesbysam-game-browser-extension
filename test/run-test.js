// Runs the userscript in Chromium (inside a GM-providing test harness, see harness.js), serves
// test/mock-game.html as https://cluesbysam.com/ and exercises marking, snapshots, restore
// (including the game's own tags) and persistence. Then runs it once more straight in the page,
// without GM functions, to check the localStorage fallback.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { buildHarness, USERSCRIPT } = require('./harness');

const OUT = process.argv[2] || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const EXT = buildHarness(fs.mkdtempSync(path.join(OUT, 'harness-')));
const mock = fs.readFileSync(path.join(__dirname, 'mock-game.html'), 'utf8');

let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};

(async () => {
  const userDir = fs.mkdtempSync(path.join(OUT, 'profile-'));
  const ctx = await chromium.launchPersistentContext(userDir, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1100, height: 1150 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await ctx.route('https://cluesbysam.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && console.log('console error:', m.text()));
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.goto('https://cluesbysam.com/');
  await page.waitForSelector('.cbsx-panel:not([hidden])', { timeout: 8000 });
  check(true, 'panel appears on the board');

  const card = (coord) => page.locator('.card', { has: page.locator('.coord', { hasText: new RegExp(`^${coord}$`) }) });
  const tagsOf = (coord) =>
    page.evaluate((c) => {
      const el = [...document.querySelectorAll('.card')].find((x) => x.querySelector('.coord').textContent === c);
      return [...el.querySelectorAll('.tag')].map((t) => Number((/--tag-color-(\d)/.exec(t.getAttribute('style')) || [0, 0])[1]));
    }, coord);

  const menuPick = async (coord, act, k) => {
    await card(coord).click({ modifiers: ['Alt'], position: { x: 60, y: 120 } });
    await page.waitForSelector('.cbsx-menu');
    await page.click(`.cbsx-menu [data-act="${act}"][data-k="${k}"]`);
    await page.waitForTimeout(150);
  };
  // --- right-click still belongs to the game (it sets the top tag there)
  await card('D3').click({ button: 'right', position: { x: 60, y: 120 } });
  await page.waitForTimeout(150);
  check((await page.locator('.cbsx-menu').count()) === 0 && JSON.stringify(await tagsOf('D3')) === '[0,0]', "right-click reaches the game's own handler");
  await card('D3').click({ button: 'right', position: { x: 60, y: 120 } });
  check(JSON.stringify(await tagsOf('D3')) === '[3,0]' || JSON.stringify(await tagsOf('D3')) === '[1,0]', 'game right-click toggled the tag back');

  // --- Alt+click opens our menu and the game never sees the press
  await card('A1').click({ modifiers: ['Alt'], position: { x: 60, y: 120 } });
  await page.waitForSelector('.cbsx-menu');
  await page.screenshot({ path: path.join(OUT, '1-menu.png') });
  check((await page.evaluate(() => window.gameLog.filter((l) => /^(pointerdown|tap)/.test(l)).length)) === 0, 'Alt+click is not passed to the game');
  await page.keyboard.press('Escape');
  check((await page.locator('.cbsx-menu').count()) === 0, 'Escape closes the menu');

  // --- bottom-left pair marks
  await menuPick('A1', 'mark', 'x6');
  await menuPick('B2', 'mark', 'x6');
  await menuPick('C2', 'mark', 'x11');
  check((await page.locator('.card-container .cbsx-corner').count()) === 3, 'three bottom-left marks drawn');

  // --- speculation start → automatic snapshot first
  await menuPick('A1', 'origin', 't4');
  check((await page.locator('.cbsx-stars span').count()) === 1, 'speculation star drawn on A1');
  const firstName = await page.locator('.cbsx-item .cbsx-name-in').first().inputValue();
  check(firstName === '★ orange starts · Amy', `auto snapshot named “${firstName}”`);

  // --- manual snapshot (Alt+S)
  await page.mouse.click(10, 10);
  await page.keyboard.press('Alt+KeyS');
  await page.waitForTimeout(150);
  check((await page.locator('.cbsx-item').count()) === 2, 'Alt+S adds a second snapshot');
  await page.screenshot({ path: path.join(OUT, '2-board-with-marks.png') });

  // --- change things: game tags by a real press-and-hold, our marks cleared
  const box = await card('C1').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.25);
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.25 + 70);
  await page.mouse.up();
  check(JSON.stringify(await tagsOf('C1')) === '[2,4]', `real hold gesture changed C1 tags to ${JSON.stringify(await tagsOf('C1'))}`);
  const before = await tagsOf('A1');
  await page.click('.cbsx-panel [data-act="clear-marks"]');
  await page.click('.cbsx-panel [data-act="clear-marks"]');
  await page.click('.cbsx-panel [data-act="clear-origins"]');
  await page.click('.cbsx-panel [data-act="clear-origins"]');
  await page.waitForTimeout(150);
  check((await page.locator('.cbsx-ov').count()) === 0, 'Clear buttons remove every mark and star');

  // --- view & restore the manual snapshot (newest = first)
  await page.locator('.cbsx-item [data-act="view"]').first().click();
  await page.waitForSelector('.cbsx-modal');
  await page.screenshot({ path: path.join(OUT, '3-viewer.png') });
  await page.click('.cbsx-modal [data-act="restore"]');
  await page.waitForFunction(() => /Restored/.test(document.querySelector('.cbsx-status')?.textContent || ''), null, { timeout: 15000 });
  check(JSON.stringify(await tagsOf('C1')) === '[0,4]', `restore put the game's C1 tags back: ${JSON.stringify(await tagsOf('C1'))}`);
  check((await page.locator('.card-container .cbsx-corner').count()) === 3, 'restore brought back the three ↙ marks');
  check((await page.locator('.cbsx-stars span').count()) === 1, 'restore brought back the ★');
  console.log('      status:', await page.locator('.cbsx-status').textContent());

  // --- undo the restore
  await page.click('.cbsx-status [data-act="undo"]');
  await page.waitForFunction(() => /Undone/.test(document.querySelector('.cbsx-status')?.textContent || ''), null, { timeout: 15000 });
  check(JSON.stringify(await tagsOf('C1')) === '[2,4]' && (await page.locator('.cbsx-ov').count()) === 0, 'undo returns to the state before restore');

  // --- restore the auto snapshot (before the speculation): marks, no star
  await page.locator('.cbsx-item [data-act="restore"]').nth(1).click();
  await page.waitForFunction(() => /Restored/.test(document.querySelector('.cbsx-status')?.textContent || ''), null, { timeout: 15000 });
  check((await page.locator('.cbsx-stars span').count()) === 1 && (await page.locator('.cbsx-corner').count()) === 3, 'auto snapshot includes the ★ it was taken for');
  check((await page.locator('.cbsx-item').nth(1).locator('.cbsx-mstars b').count()) === 1, 'the auto snapshot thumbnail shows the ★');
  await page.screenshot({ path: path.join(OUT, '4-after-restore.png') });

  // --- persistence after reload
  await page.reload();
  await page.waitForSelector('.cbsx-item');
  check((await page.locator('.cbsx-item').count()) === 2, 'snapshots survive a reload');
  check((await page.locator('.cbsx-corner').count()) === 3, 'marks survive a reload');

  // --- rename
  await page.locator('.cbsx-name-in').first().fill('My theory');
  await page.locator('.cbsx-name-in').first().press('Enter');
  await page.locator('.cbsx-title').click();
  await page.reload();
  await page.waitForSelector('.cbsx-item');
  check((await page.locator('.cbsx-name-in').first().inputValue()) === 'My theory', 'rename is saved');

  // --- left-handed: free corner moves to the right
  await page.evaluate(() => document.body.classList.add('left-handed'));
  await page.waitForTimeout(200);
  const pos = await page.evaluate(() => {
    const c = document.querySelector('.cbsx-corner');
    const ov = c.parentElement.getBoundingClientRect();
    return c.getBoundingClientRect().right === ov.right;
  });
  check(pos, 'left-handed mode puts the extra corner bottom-right');
  await page.screenshot({ path: path.join(OUT, '5-left-handed.png') });

  // --- delete needs two clicks
  await page.locator('.cbsx-item [data-act="delete"]').first().click();
  check((await page.locator('.cbsx-item').count()) === 2, 'one click on Delete does not delete');
  await page.locator('.cbsx-item [data-act="delete"]').first().click();
  check((await page.locator('.cbsx-item').count()) === 1, 'second click deletes');

  // --- optional: right-click can open the menu instead
  await page.click('.cbsx-panel [data-act="settings"]');
  await page.check('.cbsx-panel [data-set="rightClick"]');
  await card('B4').click({ button: 'right', position: { x: 60, y: 120 } });
  check((await page.locator('.cbsx-menu').count()) === 1 && JSON.stringify(await tagsOf('B4')) === '[0,1]', 'with the setting on, right-click opens the menu instead');
  await page.keyboard.press('Escape');
  await ctx.close();

  // --- straight in the page, no GM functions: falls back to the site's localStorage
  const b2 = await chromium.launch();
  const p2 = await b2.newPage({ viewport: { width: 1100, height: 1150 } });
  await p2.route('https://cluesbysam.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: mock }));
  await p2.goto('https://cluesbysam.com/');
  await p2.addScriptTag({ content: fs.readFileSync(USERSCRIPT, 'utf8') });
  await p2.waitForSelector('.cbsx-panel:not([hidden])');
  await p2.click('.cbsx-panel [data-act="snap"]');
  await p2.waitForTimeout(200);
  const lsKeys = await p2.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('cbsx:')));
  check(lsKeys.some((k) => k.startsWith('cbsx:p:')), `without GM functions, snapshots go to localStorage (${lsKeys.join(', ')})`);
  await p2.reload();
  await p2.addScriptTag({ content: fs.readFileSync(USERSCRIPT, 'utf8') });
  await p2.waitForSelector('.cbsx-item');
  check((await p2.locator('.cbsx-item').count()) === 1, 'localStorage snapshots survive a reload');
  await b2.close();

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
