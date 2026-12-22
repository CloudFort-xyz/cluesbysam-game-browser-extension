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
    // Press and hold a quarter of a card; k: colour to drag to, undefined = just let go.
    const hold = async (coord, w, k, left = false) => {
      const el = await card(coord);
      const r = await el.getRect();
      const right = (w === 'top' || w === 'bottom') !== left;
      const x = Math.round(r.width * (right ? 0.3 : -0.3));
      const y = Math.round(r.height * (w === 'top' || w === 'star' ? -0.3 : 0.3));
      await driver.actions().move({ origin: el, x, y }).press().perform();
      await sleep(350);
      if (k !== undefined) await driver.actions().move({ origin: await driver.findElement(By.css(`.cbsx-pick [data-k="${k}"]`)) }).perform();
      await driver.actions().release().perform();
      await sleep(200);
    };
    const drawn = (coord) =>
      driver.executeScript(
        `const el=[...document.querySelectorAll('.card')].find(x=>x.querySelector('.coord').textContent===arguments[0]).parentElement;
         const key=e=>/--c:\\s*(var\\(--tag-color-\\d|#\\w+)/.exec(e.getAttribute('style'))[1].replace('var(--tag-color-','t');
         return [...[...el.querySelectorAll('.cbsx-corner')].map(d=>d.className.replace('cbsx-corner cbsx-c-','')+':'+key(d)).sort(),
                 ...[...el.querySelectorAll('.cbsx-star')].map(d=>'★'+key(d))].join(' ');`,
        coord,
      );
    const is = async (coord, want, msg) => {
      const got = await drawn(coord);
      check(got === want, `${msg} [${coord}: ${got || 'nothing'}]`);
    };
    const log = () => driver.executeScript("return window.gameLog.join('|')");
    const tagsOf = (coord) =>
      driver.executeScript(
        `const el=[...document.querySelectorAll('.card')].find(x=>x.querySelector('.coord').textContent===arguments[0]);
         return JSON.stringify([...el.querySelectorAll('.tag')].map(t=>Number((/--tag-color-(\\d)/.exec(t.getAttribute('style'))||[0,0])[1])));`,
        coord,
      );
    const statusText = () => driver.executeScript("return document.querySelector('.cbsx-status')?.textContent || ''");
    const waitStatus = (re) => driver.wait(async () => re.test(await statusText()), 20000);

    await hold('A2', 'top');
    await hold('A2', 'bottom', 't2');
    await hold('A2', 'free', 'x5');
    await is('A2', 'bottom:t2 free:#9c6bff top:t1', 'holding three corners puts the script\'s markers there');
    check((await tagsOf('A2')) === '[0,0]' && !/picker|tap/.test(await log()), "the game's tags stay empty, its picker never opens, no card is opened");
    await (await card('A2')).click();
    check(/tap A2/.test(await log()), 'a short click still opens the card in the game');
    await driver.wait(until.elementLocated(By.css('.cbsx-panel')), 1000);

    await hold('A2', 'star');
    await is('A2', 'bottom:t2 free:#9c6bff top:t1 ★t1', "★ takes the first marker's colour");
    check((await count('.cbsx-item')) === 0, 'placing the ★ takes no snapshot');
    await hold('A2', 'star');
    const first = await driver.findElement(By.css('.cbsx-item .cbsx-name-in')).getAttribute('value');
    check(first === '★ yellow starts · Evie', `holding it again takes one: “${first}”`);

    await hold('D1', 'top', 't3');
    await sleep(1200);
    check((await tagsOf('D1')) === '[0,0]' && (await drawn('D1')) === 'top:t3', "the script's green replaces the game's red tag");
    await driver.actions().contextClick(await card('A4')).perform();
    await sleep(200);
    check((await tagsOf('A4')) === '[1,0]', "right-click reaches the game's own handler");

    await altClick(await card('A1'));
    await driver.wait(until.elementLocated(By.css('.cbsx-menu')), 3000);
    await driver.actions().sendKeys(Key.ESCAPE).perform();
    check((await count('.cbsx-menu')) === 0, 'Alt+click opens the menu, Escape closes it');

    await driver.actions().keyDown(Key.ALT).sendKeys('s').keyUp(Key.ALT).perform();
    await sleep(200);
    check((await count('.cbsx-item')) === 2, 'Alt+S adds a snapshot');
    await altClick(await card('A2'));
    await driver.findElement(By.css('.cbsx-menu [data-act="clear-card"]')).click();
    await driver.actions().contextClick(await card('A4')).perform();
    await sleep(200);
    check((await drawn('A2')) === '' && (await tagsOf('A4')) === '[0,0]', 'cleared A2 and the game tag on A4');
    await (await q('.cbsx-item [data-act="restore"]'))[0].click();
    await waitStatus(/Restored/);
    console.log('      status:', await statusText());
    await is('A2', 'bottom:t2 free:#9c6bff top:t1 ★t1', 'restore brings back markers and ★');
    check((await tagsOf('A4')) === '[1,0]', "and the game's own tag");
    await driver.findElement(By.css('.cbsx-status [data-act="undo"]')).click();
    await waitStatus(/Undone/);
    check((await drawn('A2')) === '' && (await tagsOf('A4')) === '[0,0]', 'undo returns to the state before restore');

    await driver.navigate().refresh();
    await driver.wait(until.elementLocated(By.css('.cbsx-item')), 8000);
    check((await count('.cbsx-item')) === 2, 'snapshots survive a reload');

    await driver.executeScript("document.documentElement.classList.add('left-handed')");
    await hold('A3', 'top', 't2', true);
    await hold('A3', 'star', undefined, true);
    await is('A3', 'top:t2 ★t2', 'left-handed: the tag side and the ★ side swap');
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
