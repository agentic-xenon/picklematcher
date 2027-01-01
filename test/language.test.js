// Uses the app in each language: what shows, what is said, and switching.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STRINGS } from '../public/i18n.js';
import { NAMES, useBrowser } from './browser.js';

const shared = useBrowser();
const KEY = 'picklematcher.v1';

/** Runs `use` on a fresh phone-sized page set to a device language. */
async function visit(locale, use, options = {}) {
  const context = await shared.browser.newContext({ viewport: { width: 390, height: 844 }, locale, serviceWorkers: 'block', ...options });
  try {
    await context.addInitScript(() => {
      window.said = [];
      speechSynthesis.speak = (u) => said.push({ text: u.text, lang: u.lang });
      speechSynthesis.getVoices = () => [{ lang: 'en-US' }, { lang: 'fr-CA' }];
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(shared.url);
    await use(page, context);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
const htmlLang = (page) => page.getAttribute('html', 'lang');
const paste = async (page, names) => {
  await page.click('[data-act=roster]');
  await page.click('summary');
  await page.fill('#paste', names.join('\n'));
  await page.click('[data-act=paste]');
};
const start = async (page) => {
  await page.click('[data-act=start]');
  await page.waitForSelector('.court');
};

/** Everything on the page a person can read or hear. */
const wording = (page) => page.evaluate(() => {
  const found = [document.title, document.querySelector('meta[name=description]').content];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('script, noscript')) found.push(walk.currentNode.data);
  for (const el of document.querySelectorAll('*')) for (const a of ['aria-label', 'title', 'placeholder', 'alt']) if (el.hasAttribute(a)) found.push(el.getAttribute(a));
  return found.map((s) => s.trim()).filter(Boolean);
});
const source = (lang) => Object.entries(STRINGS).flatMap(([, e]) => (typeof e[lang] === 'string' ? [e[lang]] : Object.values(e[lang])));
const pattern = (text) => text.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '.+');

for (const [lang, other] of [['en', 'fr'], ['fr', 'en']]) {
  test(`every screen is entirely in ${lang}`, { timeout: 60_000 }, () => visit(`${lang}-CA`, async (page) => {
    const mine = source(lang).flatMap((s) => s.split(/<\/?small>/)).filter(Boolean).map((s) => s.trim());
    // Loose patterns such as "{a} and {b}" would hide mistakes, so the other language is looked for too.
    const known = new RegExp(`^(${mine.map(pattern).join('|')})$`, 's');
    const others = source(other).filter((s) => !mine.includes(s) && /[a-zé]{3}/i.test(s.replace(/\{\w+\}/g, '')));
    const foreign = new RegExp(`^(${others.map(pattern).join('|')})$`, 's');
    const own = new Set(['Picklematcher', 'A', lang === 'fr' ? 'English' : 'Français', ...NAMES]);
    const date = lang === 'fr' ? /^\S+ \d+ \S+,? \d+\sh\s\d+$/ : /^\w+, \w+\.? \d+, \d+:\d+\s[ap]\.m\.$/;
    const wrong = [];
    const check = async (screen) => {
      assert.equal(await htmlLang(page), lang);
      for (const text of await wording(page)) {
        if (own.has(text) || /^\d+$/.test(text) || date.test(text)) continue;
        if (!known.test(text) || foreign.test(text)) wrong.push(`${screen}: ${text}`);
      }
    };
    await check('setup');
    await page.fill('#players', '1');
    await page.press('#players', 'Enter');
    await check('too few');
    await page.click('[data-act=roster]');
    await check('names');
    await page.click('[data-act=close]');
    await paste(page, NAMES);
    await page.selectOption('[name=a]', 'p1');
    await page.selectOption('[name=b]', 'p2');
    await page.click('[data-form=pair] button');
    await check('pair');
    await page.click('[data-act=close]');
    await check('setup with names');
    await start(page);
    await check('round');
    await page.click('[data-act=speak]');
    await page.click('.player >> nth=0');
    await check('choosing a swap');
    await page.click('.player >> nth=2');
    await check('swapped');
    await page.click('[data-act=reshuffle]');
    await check('reshuffled');
    await page.click('[data-act=new]');
    await check('new round');
    await page.click('[data-act=prev]');
    await check('earlier round');
    await page.click('[data-act=next]');
    await page.click('.tools [data-act=roster]');
    for (let i = 0; i < 7; i++) await page.click(`.chip >> nth=${i}`);
    await check('players');
    await page.click('[data-act=close]');
    await check('not enough players');
    await page.click('[data-act=home]');
    await page.waitForSelector('.resume');
    await check('setup with a session');
    await page.click('[data-act=history]');
    await page.waitForSelector('.history');
    await check('past sessions');
    const asked = [];
    page.on('dialog', (d) => { asked.push(d.message()); d.accept(); });
    await page.click('[data-act=clear]');
    await page.waitForSelector('.start');
    assert.deepEqual(asked, [STRINGS.confirmDelete[lang]]);
    await page.evaluate(() => { location.hash = 'history'; });
    await page.waitForSelector('main > .muted');
    await check('no sessions');

    const said = await page.evaluate(() => window.said);
    assert.equal(said.length, 3);
    for (const line of said) {
      assert.equal(line.lang, lang === 'fr' ? 'fr-CA' : 'en-US');
      assert.ok(known.test(line.text) && !foreign.test(line.text), line.text);
    }
    assert.deepEqual(wrong, []);
  }));
}

test('the first visit follows the device, and a choice outlives a reload and deleting everything', { timeout: 60_000 }, async () => {
  for (const [locale, lang] of [['fr-FR', 'fr'], ['fr', 'fr'], ['en-US', 'en'], ['es-MX', 'en']]) {
    await visit(locale, async (page) => assert.equal(await htmlLang(page), lang));
  }
  await visit('en-CA', async (page) => {
    assert.equal(await page.textContent('[data-act=lang]'), 'Français');
    await page.click('[data-act=lang]');
    assert.equal(await page.textContent('[data-act=lang]'), 'English');
    await page.reload();
    assert.equal(await htmlLang(page), 'fr');
    await start(page);
    page.on('dialog', (d) => d.accept());
    await page.evaluate(() => { location.hash = 'history'; });
    await page.click('[data-act=clear]');
    await page.waitForSelector('.start');
    await page.reload();
    assert.equal(await htmlLang(page), 'fr');
    assert.equal((await stored(page)).sessions.length, 0);
  });
});

test('switching during a session keeps everything', { timeout: 60_000 }, () => visit('en-CA', async (page) => {
  await start(page);
  await page.click('[data-act=new]');
  assert.equal(await page.textContent('#toast span'), 'Round 2 is ready');
  await page.click('.tools [data-act=roster]');
  await page.fill('[data-name=p2]', 'Marie-Ève');
  await page.click('.chip >> nth=2');
  await page.fill('[data-form=add] input', 'Genevi');
  await page.selectOption('[name=b]', 'p4');
  const before = await stored(page);
  const scrolled = await page.evaluate(() => { const d = document.querySelector('dialog'); d.scrollTop = 120; return d.scrollTop; });
  await page.click('dialog [data-act=lang]');

  assert.equal(await page.textContent('#roster-title'), 'Joueurs');
  assert.equal(await page.inputValue('[data-form=add] input'), 'Genevi');
  assert.equal(await page.inputValue('[name=b]'), 'p4');
  assert.equal(await page.inputValue('[data-name=p2]'), 'Marie-Ève');
  assert.equal(await page.inputValue('[data-name=p1]'), '');
  assert.equal(await page.getAttribute('[data-name=p1]', 'placeholder'), 'J1');
  assert.equal(await page.getAttribute('.chip >> nth=2', 'aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => document.querySelector('dialog').scrollTop), scrolled);
  assert.ok(await page.evaluate(() => document.activeElement.matches('dialog [data-act=lang]')));
  assert.deepEqual(await stored(page), { ...before, lang: 'fr' });
  assert.doesNotMatch(JSON.stringify(await stored(page)), /"name":"[PJ]\d/);

  await page.click('[data-act=close]');
  assert.match(await page.textContent('h1'), /^Ronde 2 sur 2$/);
  await page.click('[data-act=speak]');
  assert.match((await page.evaluate(() => window.said))[0].text, /^Terrain 1\. .*Joueur \d.*, contre /);
}));

test('a pasted list survives a switch, and a message on screen changes language', { timeout: 60_000 }, () => visit('fr-CA', async (page) => {
  await page.click('[data-act=roster]');
  await page.click('summary');
  await page.fill('#paste', 'Étienne\nZoé');
  await page.click('dialog [data-act=lang]');
  assert.equal(await page.inputValue('#paste'), 'Étienne\nZoé');
  assert.ok(await page.isVisible('#paste'));
  await page.click('[data-act=close]');
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await page.click('[data-for=courts][data-step="1"]');
  assert.equal(await page.textContent('#toast span'), STRINGS.notSaving.en);
  await page.click('[data-act=lang]');
  assert.equal(await page.textContent('#toast span'), STRINGS.notSaving.fr);
}));

test('data saved before French existed still loads', { timeout: 60_000 }, () => visit('fr-CA', async (page) => {
  const players = ['Ana', '', '', 'Ben'].map((name, i) => ({ id: `p${i + 1}`, name, active: true, credit: 0 }));
  const setup = { mode: 'doubles', courts: 1, players, pairs: [] };
  const old = {
    draft: { ...setup, mode: 'mixed' }, text: 'large', autoRead: false,
    sessions: [{ ...setup, id: 'old', created: 1767300000000, view: 0, rounds: [{ matches: [{ teams: [['p1', 'p2'], ['p3', 'p4']] }], resting: [] }] }],
  };
  await page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [KEY, old]);
  await page.reload();
  await page.click('.resume');
  await page.waitForSelector('.court');
  assert.deepEqual(await page.locator('.player').allTextContents(), ['Ana', 'J2', 'J3', 'Ben']);
}));

test('reopens offline in the chosen language, and leaves other apps’ caches alone', { timeout: 60_000 }, () => visit('en-CA', async (page, context) => {
  await page.evaluate(async () => {
    for (const name of ['picklematcher-v1', 'picklematcher.design-a-v1']) await caches.open(name);
    await navigator.serviceWorker.ready;
  });
  await page.click('[data-act=lang]');
  await page.reload();
  await page.waitForFunction(async () => navigator.serviceWorker.controller && !(await caches.has('picklematcher-v1')) && (await caches.has('picklematcher-v2')));
  assert.ok(await page.evaluate(() => caches.has('picklematcher.design-a-v1')));
  await context.setOffline(true);
  await page.reload();
  assert.equal(await htmlLang(page), 'fr');
  await start(page);
  assert.match(await page.textContent('h1'), /^Ronde 1/);
}, { serviceWorkers: 'allow' }));
