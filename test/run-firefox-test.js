// Firefox test: runs the userscript inside the GM test harness (see harness.js), installed as a
// temporary add-on, serves test/mock-game.html over local HTTPS as https://cluesbysam.com/
// and runs the main flows.
// Needs: selenium-webdriver (npm), Firefox, geckodriver, openssl, and permission to listen on port 443.
// Usage: FIREFOX=/path/firefox GECKODRIVER=/path/geckodriver node test/run-firefox-test.js
const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { Builder, By, until, Key } = require('selenium-webdriver');
const firefox = require('selenium-webdriver/firefox');
const { buildHarness } = require('./harness');

const mock = fs.readFileSync(path.join(__dirname, 'mock-game.html'));

const swatchSel = (act, k) =>
  (act === 'mark' ? '[data-act="corner"][data-w="free"]' : act.startsWith('corner:') ? `[data-act="corner"][data-w="${act.slice(7)}"]` : `[data-act="${act}"]`) + `[data-k="${k}"]`;

let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures++;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // Self-signed certificate for cluesbysam.com, served on 127.0.0.1:443.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cbsx-ff-'));
  const XPI = buildHarness(path.join(tmp, 'harness'), { firefox: true });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=cluesbysam.com',
    '-addext', 'subjectAltName=DNS:cluesbysam.com', '-keyout', path.join(tmp, 'key.pem'), '-out', path.join(tmp, 'cert.pem')], { stdio: 'ignore' });
  const server = https
    .createServer({ key: fs.readFileSync(path.join(tmp, 'key.pem')), cert: fs.readFileSync(path.join(tmp, 'cert.pem')) }, (req, res) => {
      if (req.url === '/' || req.url.startsWith('/?')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(mock);
      } else {
        res.writeHead(404);
        res.end();
      }
    })
    .listen(443, '127.0.0.1');

  const opts = new firefox.Options()
    .addArguments('-headless')
    .setAcceptInsecureCerts(true)
    .setPreference('network.proxy.type', 0)
    .setPreference('network.dns.localDomains', 'cluesbysam.com')
    .setPreference('network.dns.forceResolve', '127.0.0.1')
    .windowSize({ width: 1100, height: 1150 });
  if (process.env.FIREFOX) opts.setBinary(process.env.FIREFOX);
  const service = new firefox.ServiceBuilder(process.env.GECKODRIVER || 'geckodriver');
  const driver = await new Builder().forBrowser('firefox').setFirefoxOptions(opts).setFirefoxService(service).build();

  try {
    const caps = await driver.getCapabilities();
    console.log(`Firefox ${caps.get('browserVersion')}`);
    await driver.installAddon(XPI, true);
    await driver.get('https://cluesbysam.com/');
    await driver.wait(until.elementLocated(By.css('.cbsx-panel:not([hidden])')), 8000);
    check(true, 'panel appears on the board');

    const card = (coord) => driver.findElement(By.xpath(`//div[contains(@class,'card') and ./span[@class='coord' and text()='${coord}']]`));
    const q = (css) => driver.findElements(By.css(css));
    const count = async (css) => (await q(css)).length;
    const altClick = async (el) => driver.actions().keyDown(Key.ALT).click(el).keyUp(Key.ALT).perform();
    const menuPick = async (coord, act, k) => {
      await altClick(await card(coord));
      await driver.wait(until.elementLocated(By.css('.cbsx-menu')), 3000);
      await driver.findElement(By.css(`.cbsx-menu ${swatchSel(act, k)}`)).click();
      await sleep(150);
    };
    const tagsOf = (coord) =>
      driver.executeScript(
        `const el=[...document.querySelectorAll('.card')].find(x=>x.querySelector('.coord').textContent===arguments[0]);
         return JSON.stringify([...el.querySelectorAll('.tag')].map(t=>Number((/--tag-color-(\\d)/.exec(t.getAttribute('style'))||[0,0])[1])));`,
        coord,
      );
    const statusText = () => driver.executeScript("return document.querySelector('.cbsx-status')?.textContent || ''");
    const waitStatus = (re) => driver.wait(async () => re.test(await statusText()), 20000);

    // right-click stays with the game; Alt+click opens our menu and the game never sees it
    await driver.actions().contextClick(await card('D3')).perform();
    await sleep(200);
    check((await count('.cbsx-menu')) === 0 && (await tagsOf('D3')) === '[0,0]', "right-click reaches the game's own handler");
    await altClick(await card('A1'));
    await driver.wait(until.elementLocated(By.css('.cbsx-menu')), 3000);
    check((await driver.executeScript("return window.gameLog.filter(l=>/^(pointerdown|tap)/.test(l)).length")) === 0, 'Alt+click is not passed to the game');
    await driver.actions().sendKeys(Key.ESCAPE).perform();
    check((await count('.cbsx-menu')) === 0, 'Escape closes the menu');

    await menuPick('A1', 'mark', 'x6');
    await menuPick('B2', 'mark', 'x6');
    await menuPick('C2', 'mark', 'x9');
    check((await count('.card-container .cbsx-corner')) === 3, 'three bottom-left corner colours drawn');

    await menuPick('A1', 'origin', 't4');
    check((await count('.cbsx-stars span')) === 1, 'speculation star drawn');
    const first = await driver.findElement(By.css('.cbsx-item .cbsx-name-in')).getAttribute('value');
    check(first === '★ orange starts · Amy', `auto snapshot named “${first}”`);

    await driver.findElement(By.css('.cbsx-title')).click();
    await driver.actions().keyDown(Key.ALT).sendKeys('s').keyUp(Key.ALT).perform();
    await sleep(200);
    check((await count('.cbsx-item')) === 2, 'Alt+S adds a second snapshot');
    fs.writeFileSync(path.join(tmp, 'ff-board.png'), await driver.takeScreenshot(), 'base64');

    // real press-and-hold on C1's top half, dragged two colours down
    const c1 = await card('C1');
    await driver.actions().move({ origin: c1, x: 0, y: -45 }).press().pause(450).move({ origin: c1, x: 0, y: 25 }).release().perform();
    check((await tagsOf('C1')) === '[2,4]', `real hold gesture changed C1 tags to ${await tagsOf('C1')}`);

    for (const act of ['clear-marks', 'clear-marks', 'clear-origins', 'clear-origins']) await driver.findElement(By.css(`.cbsx-panel [data-act="${act}"]`)).click();
    await sleep(150);
    check((await count('.cbsx-ov')) === 0, 'Clear buttons remove every mark and star');

    await (await q('.cbsx-item [data-act="view"]'))[0].click();
    await driver.wait(until.elementLocated(By.css('.cbsx-modal')), 3000);
    await driver.findElement(By.css('.cbsx-modal [data-act="restore"]')).click();
    await waitStatus(/Restored/);
    check((await tagsOf('C1')) === '[0,4]', `restore put the game's C1 tags back: ${await tagsOf('C1')}`);
    check((await count('.card-container .cbsx-corner')) === 3 && (await count('.cbsx-stars span')) === 1, 'restore brought back the ↙ marks and the ★');
    console.log('      status:', await statusText());

    await driver.findElement(By.css('.cbsx-status [data-act="undo"]')).click();
    await waitStatus(/Undone/);
    check((await tagsOf('C1')) === '[2,4]' && (await count('.cbsx-ov')) === 0, 'undo returns to the state before restore');

    await driver.navigate().refresh();
    await driver.wait(until.elementLocated(By.css('.cbsx-item')), 8000);
    check((await count('.cbsx-item')) === 2, 'snapshots survive a reload');

    await driver.executeScript("document.body.classList.add('left-handed')");
    await (await q('.cbsx-item [data-act="restore"]'))[1].click();
    await waitStatus(/Restored/);
    const right = await driver.executeScript(
      "const c=document.querySelector('.cbsx-corner'); return c && c.getBoundingClientRect().right === c.parentElement.getBoundingClientRect().right;",
    );
    check(right, 'left-handed mode puts the extra corner bottom-right');
    fs.writeFileSync(path.join(tmp, 'ff-left-handed.png'), await driver.takeScreenshot(), 'base64');
    console.log(`      screenshots in ${tmp}`);
  } finally {
    await driver.quit();
    server.close();
  }
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
