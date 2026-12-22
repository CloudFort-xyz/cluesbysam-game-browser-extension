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

const swatchSel = (act, k) =>
  (act === 'mark' ? '[data-act="corner"][data-w="free"]' : act.startsWith('corner:') ? `[data-act="corner"][data-w="${act.slice(7)}"]` : `[data-act="${act}"]`) + `[data-k="${k}"]`;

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
    await page.click(`.cbsx-menu ${act === 'clear-card' ? '[data-act="clear-card"]' : swatchSel(act, k)}`);
    await page.waitForTimeout(150);
  };
  const log = () => page.evaluate(() => window.gameLog.join('|'));
  // Press and hold a quarter of a card: 'top' | 'bottom' (tag side), 'star' | 'free' (other side).
  // k: colour to drag to; undefined = let go without moving; 'out' = drag away and let go.
  const hold = async (coord, w, k, { left = false, shot } = {}) => {
    const b = await card(coord).boundingBox();
    const right = (w === 'top' || w === 'bottom') !== left;
    await page.mouse.move(b.x + b.width * (right ? 0.8 : 0.2), b.y + b.height * (w === 'top' || w === 'star' ? 0.2 : 0.8));
    await page.mouse.down();
    await page.waitForTimeout(350);
    if (k === 'out') await page.mouse.move(b.x + 500 > 1090 ? 5 : b.x + 500, b.y, { steps: 5 });
    else if (k !== undefined) {
      const s = await page.locator(`.cbsx-pick [data-k="${k}"]`).boundingBox();
      await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2, { steps: 5 });
    }
    if (shot) await page.screenshot({ path: path.join(OUT, shot) });
    await page.mouse.up();
    await page.waitForTimeout(200);
  };
  // What the script draws on a card, e.g. "free:t1 top:x5 ★t4"
  const drawn = (coord) =>
    page.evaluate((c) => {
      const el = [...document.querySelectorAll('.card')].find((x) => x.querySelector('.coord').textContent === c);
      const key = (e) => /--c:\s*(var\(--tag-color-\d|#\w+)/.exec(e.getAttribute('style'))[1].replace('var(--tag-color-', 't');
      return [
        ...[...el.parentElement.querySelectorAll('.cbsx-corner')].map((d) => d.className.replace('cbsx-corner cbsx-c-', '') + ':' + key(d)).sort(),
        ...[...el.parentElement.querySelectorAll('.cbsx-star')].map((d) => '★' + key(d)),
      ].join(' ');
    }, coord);
  const is = async (coord, want, msg) => {
    const got = await drawn(coord);
    check(got === want, `${msg} [${coord}: ${got || 'nothing'}]${got === want ? '' : ` wanted ${want || 'nothing'}`}`);
  };
  const waitTags = (coord, want) =>
    page
      .waitForFunction(([c, w]) => {
        const el = [...document.querySelectorAll('.card')].find((x) => x.querySelector('.coord').textContent === c);
        return JSON.stringify([...el.querySelectorAll('.tag')].map((t) => Number((/--tag-color-(\d)/.exec(t.getAttribute('style')) || [0, 0])[1]))) === w;
      }, [coord, want], { timeout: 5000 })
      .then(() => true, () => false);
  const items = () => page.locator('.cbsx-item').count();
  const restored = (re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector('.cbsx-status')?.textContent || ''), re, { timeout: 15000 });

  // --- press and hold: the script's own markers, never the game's
  await hold('A2', 'top');
  await is('A2', 'top:t1', 'hold top-right and let go: yellow, drawn by the script');
  await hold('A2', 'bottom', 't2', { shot: '1-hold-picker.png' });
  await is('A2', 'bottom:t2 top:t1', 'hold bottom-right and drag to red');
  await hold('A2', 'free', 'x5');
  {
    const b = await card('C3').boundingBox();
    await page.mouse.move(b.x + b.width * 0.8, b.y + 40);
    await page.mouse.down();
    await page.waitForTimeout(350);
    const s = await page.locator('.cbsx-pick').boundingBox();
    check(s.width === 34 && s.height === 197 && Math.abs(s.x - (b.x - 3)) < 1, `picker is a 34 px strip on the card's other side (${s.width}×${s.height})`);
    await page.mouse.move(b.x + b.width * 0.8, b.y + 40 - 17 * 2, { steps: 4 });
    await is('C3', 'top:#1a28ff', 'moving up two steps previews two colours up');
    await page.mouse.move(b.x + b.width + 60, b.y + 40, { steps: 4 });
    await is('C3', '', 'moving away ends the preview');
    await page.mouse.up();
    await page.waitForTimeout(100);
    await is('C3', '', 'and letting go there marks nothing');
  }
  await is('A2', 'bottom:t2 free:#9c6bff top:t1', 'hold bottom-left and drag to purple');
  await hold('C3', 'top');
  await is('C3', 'top:#9c6bff', 'hold and let go repeats the last colour');
  await hold('A2', 'free', 'out');
  await is('A2', 'bottom:t2 free:#9c6bff top:t1', 'dragging away and letting go changes nothing');
  await hold('A2', 'bottom', '');
  await is('A2', 'free:#9c6bff top:t1', 'the crossed swatch clears the corner');
  check(JSON.stringify(await tagsOf('A2')) === '[0,0]' && !/picker|tap/.test(await log()), "the game's tags stay empty, its picker never opens, no card is opened");
  const offered = await (async () => {
    const b = await card('C1').boundingBox();
    await page.mouse.move(b.x + 110, b.y + 30);
    await page.mouse.down();
    await page.waitForTimeout(350);
    const ks = await page.evaluate(() => [...document.querySelectorAll('.cbsx-pick [data-k]')].map((e) => e.dataset.k).join(' '));
    await page.keyboard.press('Escape');
    const gone = (await page.locator('.cbsx-pick').count()) === 0;
    await page.mouse.up();
    await page.waitForTimeout(100);
    check(gone && (await drawn('C1')) === '' && !/tap/.test(await log()), 'Escape during a hold cancels it');
    return ks;
  })();
  check(offered === ' t1 t2 t3 t4 t5 t6 x16 x3 x5 x12', `colours offered:${offered}`);
  await card('A2').click({ position: { x: 100, y: 60 } });
  check(/tap A2/.test(await log()), 'a short click still opens the card in the game');

  // --- a tag made with the game itself is taken off when the script marks that corner
  await hold('D1', 'top', 't3');
  check((await waitTags('D1', '[0,0]')) && (await drawn('D1')) === 'top:t3', "the script's green replaces the game's red tag on D1");
  await page.waitForTimeout(300);
  await hold('D3', 'top', 't1');
  await hold('B3', 'top', 't1'); // straight after, while the game's tag on D3 is being taken off
  check((await waitTags('D3', '[0,0]')) && (await drawn('D3')) === 'top:t1' && (await drawn('B3')) === 'top:t1', 'marking another card meanwhile disturbs neither');
  check(JSON.stringify(await tagsOf('B3')) === '[0,0]', 'and leaves no game tag there');

  // --- ★: first hold places it, second hold takes the snapshot
  await hold('A2', 'star');
  await is('A2', 'free:#9c6bff top:t1 ★t1', "★ takes the colour of the card's first marker");
  check((await items()) === 0, 'placing the ★ takes no snapshot');
  await hold('A2', 'star');
  const firstName = await page.locator('.cbsx-item .cbsx-name-in').first().inputValue();
  check((await items()) === 1 && firstName === '★ yellow starts · Evie', `holding it again takes one: “${firstName}”`);
  check((await page.locator('.cbsx-item .cbsx-mstar').count()) === 1, 'the snapshot shows the ★');
  await hold('D4', 'star');
  await is('D4', '★#f5f5f5', '★ on a card without a marker is white');
  await hold('D4', 'bottom', 't6');
  await is('D4', 'bottom:t6 ★t6', 'and takes the colour of the first marker placed after it');
  await menuPick('D4', 'clear-card');
  await is('D4', '', '“Clear this card” clears its markers and the ★');
  await hold('B4', 'top', 't4');
  await hold('B4', 'star');
  await hold('B4', 'free', 'x3');
  await is('B4', 'free:#ff8fc7 top:t4 ★t4', 'a second marker does not change it');
  await hold('B4', 'top', 't5');
  await is('B4', 'free:#ff8fc7 top:t5 ★t5', 'recolouring the first marker does');
  check((await page.locator('.cbsx-ring, .cbsx-mring').count()) === 0, 'no outline');
  await page.screenshot({ path: path.join(OUT, '2-board-with-marks.png') });

  // --- right-click stays with the game
  await card('C4').click({ button: 'right', position: { x: 60, y: 120 } });
  await page.waitForTimeout(150);
  check((await page.locator('.cbsx-menu').count()) === 0 && JSON.stringify(await tagsOf('C4')) === '[1,5]', "right-click reaches the game's own handler");

  // --- Alt+S, clear per corner, restore, undo
  await page.mouse.click(10, 10);
  await page.keyboard.press('Alt+KeyS');
  await page.waitForTimeout(150);
  check((await items()) === 2, 'Alt+S adds a second snapshot');
  const clear = async (w) => {
    await page.click(`.cbsx-clear [data-w="${w}"]`);
    await page.waitForTimeout(150);
  };
  const at = await page.evaluate(() => {
    const game = document.querySelector('.clear-buttons');
    const bs = [...document.querySelectorAll('.cbsx-clear button')].map((b) => [b.dataset.w, b.getBoundingClientRect(), b.disabled]);
    return { gameHidden: !game.offsetParent, order: bs.map((b) => b[0]).join(' '), grid: bs[0][1].x < bs[1][1].x && bs[2][1].y > bs[0][1].y && bs[2][1].x === bs[0][1].x, off: bs.filter((b) => b[2]).length };
  });
  check(at.gameHidden && at.order === 'star top free bottom' && at.grid && !at.off, "a Clear button per corner takes the place of the game's, laid out like a card");
  await clear('top');
  await is('B4', 'free:#ff8fc7 ★t5', 'Clear ↗ clears only that corner; the ★ keeps its colour');
  check(await waitTags('C4', '[0,5]'), "and takes the game's own tags off that corner too");
  await clear('free');
  await clear('star');
  await clear('bottom');
  check((await page.locator('.cbsx-clear button:disabled').count()) === 4, 'buttons are off when there is nothing left to clear');
  await page.click('.cbsx-status [data-act="undo"]');
  await restored('Undone');
  check(JSON.stringify(await tagsOf('C4')) === '[0,5]', 'clearing can be undone');
  check((await page.locator('.cbsx-ov').count()) === 0, 'Clear ↙ and Clear ★ remove the rest');
  check(await waitTags('A1', '[0,0]'), 'every top game tag is gone');

  await page.locator('.cbsx-item [data-act="view"]').first().click();
  await page.waitForSelector('.cbsx-modal');
  await page.screenshot({ path: path.join(OUT, '3-viewer.png') });
  await page.click('.cbsx-modal [data-act="restore"]');
  await restored('Restored');
  console.log('      status:', await page.locator('.cbsx-status').textContent());
  await is('B4', 'free:#ff8fc7 top:t5 ★t5', 'restore brings back markers and ★');
  check(JSON.stringify(await tagsOf('C4')) === '[1,5]' && JSON.stringify(await tagsOf('A1')) === '[4,0]', "restore puts the game's own tags back too");
  await page.screenshot({ path: path.join(OUT, '4-after-restore.png') });
  await page.click('.cbsx-status [data-act="undo"]');
  await restored('Undone');
  check((await page.locator('.cbsx-ov').count()) === 0 && JSON.stringify(await tagsOf('C4')) === '[0,5]', 'undo returns to the state before restore');
  await page.locator('.cbsx-item [data-act="restore"]').first().click();
  await restored('Restored');

  // --- persistence and rename
  await page.locator('.cbsx-name-in').first().fill('My theory');
  await page.locator('.cbsx-name-in').first().press('Enter');
  await page.locator('.cbsx-title').click();
  await page.reload();
  await page.waitForSelector('.cbsx-item');
  check((await items()) === 2 && (await page.locator('.cbsx-name-in').first().inputValue()) === 'My theory', 'snapshots and names survive a reload');
  await is('B4', 'free:#ff8fc7 top:t5 ★t5', 'markers and ★ survive a reload');

  // --- Alt+click: the full menu
  await card('B4').click({ modifiers: ['Alt'], position: { x: 60, y: 120 } });
  await page.waitForSelector('.cbsx-menu');
  await page.screenshot({ path: path.join(OUT, '6-new-menu.png'), clip: await page.locator('.cbsx-menu').boundingBox() });
  check(!/pointerdown/.test(await log()), 'Alt+click is not passed to the game');
  const secs = await page.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll('.cbsx-msec')].map((e) => [e.dataset.sec, (({ x, y }) => ({ x, y }))(e.getBoundingClientRect())])),
  );
  check(secs.star.x < secs.top.x && secs.star.y === secs.top.y && secs.free.x < secs.bottom.x && secs.free.y > secs.star.y && secs.free.y === secs.bottom.y,
    'menu sections sit where their corners are');
  const counts = await page.evaluate(() => [...document.querySelectorAll('.cbsx-msec')].map((e) => e.dataset.sec + ':' + e.querySelectorAll('.cbsx-swatch').length).join(' '));
  check(counts === 'star:2 top:11 free:11 bottom:11', `swatch counts ${counts}`);
  await page.keyboard.press('Escape');
  check((await page.locator('.cbsx-menu').count()) === 0, 'Escape closes the menu');
  await menuPick('B4', 'origin', '');
  await is('B4', 'free:#ff8fc7 top:t5', 'the menu removes a ★');
  await menuPick('B4', 'corner:bottom', 't2');
  await is('B4', 'bottom:t2 free:#ff8fc7 top:t5', "a game colour from the menu is the script's own marker too");
  await menuPick('B4', 'origin', 'star');
  await is('B4', 'bottom:t2 free:#ff8fc7 top:t5 ★t5', 'the menu places a ★ in the first marker\'s colour');

  // --- revealing a card, as the game does
  await page.evaluate(() => {
    const el = [...document.querySelectorAll('.card')].find((x) => x.querySelector('.coord').textContent === 'B4');
    el.classList.replace('unflipped', 'flipped');
    el.classList.add('innocent');
    el.querySelectorAll('.tag').forEach((t) => t.setAttribute('style', '--tag-pattern:none'));
  });
  await page.waitForTimeout(250);
  await is('B4', 'free:#ff8fc7 ★t5', 'revealing a card clears its right-hand corners, as the game does; ★ keeps its colour');

  // --- left-handed: everything mirrors (the game puts the class on <html>)
  await page.evaluate(() => document.documentElement.classList.add('left-handed'));
  await hold('A4', 'top', 't2', { left: true });
  await hold('A4', 'star', undefined, { left: true });
  await is('A4', 'top:t2 ★t2', 'left-handed: the tag side and the ★ side swap');
  const lh = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.card')].find((x) => x.querySelector('.coord').textContent === 'A4').parentElement;
    const r = el.getBoundingClientRect();
    const mid = (e) => { const b = e.getBoundingClientRect(); return b.left + b.width / 2 < r.left + r.width / 2 ? 'left' : 'right'; };
    return mid(el.querySelector('.cbsx-c-top')) + ' ' + mid(el.querySelector('.cbsx-star'));
  });
  check(lh === 'left right', `left-handed: marker and ★ drawn ${lh}`);
  await page.screenshot({ path: path.join(OUT, '5-left-handed.png') });

  // --- delete needs two clicks
  const nSnaps = await items();
  await page.locator('.cbsx-item [data-act="delete"]').first().click();
  check((await items()) === nSnaps, 'one click on Delete does not delete');
  await page.locator('.cbsx-item [data-act="delete"]').first().click();
  check((await items()) === nSnaps - 1, 'second click deletes');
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
  // stars and marks saved by an older version: a chosen star colour, and colours no longer offered
  await p2.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => x.startsWith('cbsx:p:'));
    const d = JSON.parse(localStorage[k]);
    d.origins = { A2: ['t4'] };
    delete d.corners;
    d.marks = { A2: 'x6' };
    Object.assign(d.snapshots[0], { origins: { A2: ['t4', 'x3'] }, marks: { A2: 'x6' } });
    delete d.snapshots[0].corners;
    localStorage[k] = JSON.stringify(d);
  });
  await p2.reload();
  await p2.addScriptTag({ content: fs.readFileSync(USERSCRIPT, 'utf8') });
  await p2.waitForSelector('.cbsx-item');
  const old = await p2.evaluate(() =>
    [document.querySelector('.card-container .cbsx-star'), document.querySelector('.card-container .cbsx-c-free'), document.querySelector('.cbsx-item .cbsx-mstar')].map((e) => e?.getAttribute('style').slice(0, 21)).join(' '),
  );
  check(old === '--c:var(--tag-color-4 --c:#3f6fff --c:var(--tag-color-4', `stars and marks from older versions still show (${old})`);
  await b2.close();

  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
