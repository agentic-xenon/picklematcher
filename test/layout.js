// Opens every screen in Chrome at narrow widths and enlarged text, and checks
// that nothing is cropped, overlapping, broken mid-word or off the side.
// The layout.*.test.js files split the work so it runs in parallel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NAMES, useBrowser } from './browser.js';

// `root` is the browser's font size setting; `boost` enlarges drawn text without
// changing rem or em, as phone accessibility settings can.
const WIDE = 'Verdana, "DejaVu Sans", sans-serif';
const TEXT = [
  { name: 'default text', root: 16 },
  { name: 'default text in a wide font', root: 16, font: WIDE },
  { name: 'large text', root: 24 },
  { name: 'largest text', root: 32 },
  { name: 'boosted text', root: 16, boost: 160 },
  { name: 'largest text in a wide font', root: 32, font: WIDE },
  { name: 'boosted text in a wide font', root: 16, boost: 160, font: WIDE },
];

/** Runs in the page. Returns a description of each layout problem. */
function findProblems(width) {
  const problems = [];
  const root = document.querySelector('dialog[open]') ?? document.querySelector('#app');
  const toast = document.querySelector('#toast');
  const inside = (sel) => [root, toast].flatMap((r) => [...r.querySelectorAll(sel)]).filter((el) => el.checkVisibility());
  const name = (el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.id) || el.textContent.trim().slice(0, 30)}"`;
  const overlap = (p, q, by = 1) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > by && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > by;
  if (document.documentElement.scrollWidth > width) problems.push(`page is ${document.documentElement.scrollWidth}px wide`);

  const els = inside('button, input:not([type=radio]), select, textarea, summary, label, h1, h2, h3');
  const box = new Map(els.map((el) => [el, el.getBoundingClientRect()]));
  for (const el of els) {
    const { left, right } = box.get(el);
    if (left < 7 || right > width - 7) problems.push(`${name(el)} is off the side`);
    // Name fields may scroll while typing; counters, buttons and headings must show in full.
    if (el.matches('button, [type=number], h1, h2, h3, .modes label') && el.scrollWidth > el.clientWidth + 1) problems.push(`${name(el)} is cropped: needs ${el.scrollWidth}px, has ${el.clientWidth}px`);
    if (el.matches('button, [type=number]') && el.scrollHeight > el.clientHeight + 1) problems.push(`${name(el)} is cropped: needs ${el.scrollHeight}px of height, has ${el.clientHeight}px`);
  }
  // Sticky bars and messages cover the page by design, but never each other's buttons.
  const layer = (el) => el.closest('.bar, .foot, .start, .sheet-head, #toast');
  const floating = (el) => layer(el)?.matches('.foot, .start, #toast');
  const pairs = (list, rect, visit) => list.forEach((a, i) => {
    for (let j = i + 1; j < list.length; j++) if (overlap(rect(a), rect(list[j]))) visit(a, list[j]);
  });
  pairs(els, (el) => box.get(el), (a, b) => {
    if (a.contains(b) || b.contains(a) || (layer(a) !== layer(b) && !(floating(a) && floating(b)))) return;
    problems.push(`${name(a)} overlaps ${name(b)}`);
  });

  // Hints, messages and list choices inside fields, drawn in the field's own font.
  const probes = inside('input[placeholder], select').map((el) => {
    const style = getComputedStyle(el);
    const probe = document.createElement('span');
    probe.textContent = el.matches('select') ? el.selectedOptions[0].text : el.value || el.placeholder;
    // The computed size already includes any text boost.
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${style.font};-webkit-text-size-adjust:none`;
    // Not clientWidth: Chrome already leaves the padding out of it for text fields.
    const edges = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, k) => sum + parseFloat(style[k]), 0);
    return { probe, has: el.getBoundingClientRect().width - edges - (el.matches('select') ? 16 : 0) };
  });
  document.body.append(...probes.map((p) => p.probe));
  for (const { probe, has } of probes) {
    const need = probe.getBoundingClientRect().width;
    if (need > has + 1) problems.push(`"${probe.textContent}" is cropped in its field: needs ${Math.round(need)}px, has ${Math.round(has)}px`);
  }
  for (const { probe } of probes) probe.remove();

  // Every drawn word: in one piece, on the screen and inside its button or message.
  const lines = [];
  for (const r of [root, toast]) {
    const walk = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode;
      const el = node.parentElement;
      if (!node.data.trim() || el.matches('option, textarea') || !el.checkVisibility()) continue;
      const range = document.createRange();
      for (const word of node.data.matchAll(/[^\s\u00a0-]+-?/g)) {
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const rects = [...range.getClientRects()];
        if (new Set(rects.map((q) => Math.round(q.top))).size > 1) problems.push(`"${word[0]}" is broken across lines`);
        const around = el.closest('button, .modes label, #toast, .stepper, .sheet, .sheet-head, .bar, .foot, main').getBoundingClientRect();
        for (const q of rects) {
          if (q.left < 0 || q.right > width) problems.push(`"${word[0]}" is off the side`);
          if (q.left < around.left - 1 || q.right > around.right + 1 || q.top < around.top - 3 || q.bottom > around.bottom + 3) problems.push(`"${word[0]}" spills out of its box`);
        }
      }
      range.selectNodeContents(node);
      lines.push(...[...range.getClientRects()].map((q) => ({ q, el, text: node.data.trim() })));
    }
  }
  pairs(lines, (line) => line.q, (a, b) => {
    if (a.el === b.el || layer(a.el) !== layer(b.el) || !overlap(a.q, b.q, 4)) return;
    problems.push(`text "${a.text}" overlaps "${b.text}"`);
  });

  // Fixed parts must leave room to see and scroll the rest.
  const fixed = inside('.bar, .foot, .start, .sheet-head').reduce((sum, el) => sum + el.offsetHeight, 0);
  const view = root.matches('dialog') ? root.clientHeight : innerHeight;
  if (fixed > view * 0.6) problems.push(`fixed bars fill ${fixed}px of ${view}px`);
  if (!toast.hidden && toast.getBoundingClientRect().top < 0) problems.push('message is off the top');
  return [...new Set(problems)];
}

export function checkLayout(lang, sizes) {
  const shared = useBrowser();
  test(`layout in ${lang}`, { concurrency: 3, timeout: 240_000 }, async (t) => {
    await Promise.all(sizes.flatMap(([width, height]) => TEXT.map((text) => t.test(`${width}x${height}, ${text.name}`, { timeout: 90_000 }, async () => {
      const context = await shared.browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: `${lang}-CA` });
      try {
        const page = await context.newPage();
        page.setDefaultTimeout(30_000);
        await page.addInitScript(({ root, boost, font }) => {
          addEventListener('DOMContentLoaded', () => {
            document.documentElement.style.fontSize = `${root}px`;
            if (boost) document.documentElement.style.setProperty('-webkit-text-size-adjust', `${boost}%`);
            if (font) document.body.style.fontFamily = font;
          });
        }, text);
        const found = [];
        const check = async (screen) => found.push(...(await page.evaluate(findProblems, width)).map((p) => `${screen}: ${p}`));
        const count = async (id, n) => {
          await page.fill(id, String(n));
          await page.press(id, 'Enter');
        };
        // Find and click in one step, as closing the panel redraws the page a moment later.
        const click = (sel, nth = 0) => page.evaluate(([q, i]) => document.querySelectorAll(q)[i].click(), [sel, nth]);
        const go = async (hash, ready) => {
          await page.evaluate((h) => { location.hash = h; }, hash);
          await page.waitForSelector(ready);
        };

        await page.goto(shared.url);
        assert.equal(await page.getAttribute('html', 'lang'), lang);
        await check('first visit');
        await go('history', 'main > .muted');
        await check('no past sessions');
        await go('', '.start');
        await count('#courts', 20);
        await count('#players', 1);
        await check('setup, not enough players');
        await count('#players', 79);
        await check('setup, two digits');
        await click('[value=singles]');
        await check('setup, singles');
        await click('[value=doubles]');
        await count('#courts', 2);
        await click('[data-act=roster]');
        await click('summary');
        await check('names');
        await page.fill('#paste', NAMES.join('\n'));
        await click('[data-act=paste]');
        await page.selectOption('[name=a]', 'p1');
        await page.selectOption('[name=b]', 'p6');
        await check('choosing a pair');
        await click('[data-form=pair] button');
        await check('names filled in');
        await click('[data-act=close]');
        await check('setup with names and a pair');
        await click('[data-act=start]');
        await page.waitForSelector('.court');
        await click('[data-act=new]');
        for (const size of ['normal', 'large', 'xl']) {
          await click(`[data-act=text][data-id=${size}]`);
          await check(`round, ${size}`);
          await click('.rest button');
          await check(`choosing a swap, ${size}`);
          await click('.player');
          await page.waitForSelector('#toast button');
          await check(`swapped, ${size}`);
        }
        await click('[data-act=reshuffle]');
        await check('reshuffled');
        await click('[data-act=new]');
        await check('new round');
        await click('[data-act=prev]');
        await check('earlier round');
        await click('[data-act=next]');
        await click('.tools [data-act=roster]');
        await check('players in session');
        for (let i = 0; i < 7; i++) await click('.chip', i);
        await check('players away');
        await click('[data-act=close]');
        await check('too few players');
        await go('', '.resume');
        await check('setup with a session');
        await go('history', '.history');
        await check('past sessions');
        await go('', '.start');
        await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
        await count('#courts', 3);
        await page.waitForSelector('#toast:not([hidden])');
        await check('not saving');
        assert.deepEqual(found, []);
      } finally {
        await context.close();
      }
    }))));
  });
}
