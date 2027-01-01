import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STRINGS, deviceLang, setLang, speechLang, t } from '../public/i18n.js';

const file = (name) => readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');
const forms = (entry) => (typeof entry === 'string' ? [entry] : [entry.one, entry.other]);
const slots = (text) => [...new Set(text.match(/\{\w+\}|<\/?\w+>/g))].sort();

test('every string exists in both languages with the same placeholders', () => {
  for (const [key, entry] of Object.entries(STRINGS)) {
    assert.deepEqual(Object.keys(entry), ['en', 'fr'], key);
    const expected = slots(forms(entry.en)[0]);
    for (const text of [...forms(entry.en), ...forms(entry.fr)]) {
      assert.ok(text, `${key} is empty`);
      assert.deepEqual(slots(text), expected, `${key}: ${text}`);
    }
  }
});

test('nothing is left untranslated', () => {
  const same = Object.entries(STRINGS).filter(([, e]) => forms(e.en).join() === forms(e.fr).join()).map(([key]) => key);
  assert.deepEqual(same, ['sessionSummary']); // punctuation only
});

test('French follows Quebec spacing', () => {
  for (const [key, entry] of Object.entries(STRINGS)) for (const text of forms(entry.fr)) {
    assert.doesNotMatch(text, /[\s\u00a0][?!;]/, key);
    assert.doesNotMatch(text, /(?<!\u00a0):/, key);
    assert.doesNotMatch(text, /[—']/, key);
  }
});

test('the app uses exactly the strings that exist', () => {
  const app = file('app.js');
  for (const key of Object.keys(STRINGS)) assert.match(app, new RegExp(`'${key}'|\`${key}\``.replace(/(numbered|named)WithPairs/, '$1')), `${key} is unused`);
  for (const [, key] of app.matchAll(/\bt\('(\w+)'/g)) assert.ok(STRINGS[key], `${key} is missing`);
});

test('plurals: French treats 0 and 1 as singular, English only 1', () => {
  const games = () => [0, 1, 2].map((n) => t('countGames', { n }));
  setLang('fr');
  assert.deepEqual(games(), ['0 partie', '1 partie', '2 parties']);
  assert.equal(t('addMore', { n: 1 }), 'Ajoutez 1 joueur');
  setLang('en');
  assert.deepEqual(games(), ['0 games', '1 game', '2 games']);
});

test('the device language picks French for any kind of French', () => {
  for (const tag of ['fr', 'fr-CA', 'fr-FR', 'FR-be']) assert.equal(deviceLang(tag), 'fr');
  for (const tag of ['en-CA', 'es', 'fro', 'de-FR', undefined]) assert.equal(deviceLang(tag), 'en');
});

test('read aloud prefers Canadian French, then France, then any French', () => {
  const pick = (...tags) => speechLang(tags.map((lang) => ({ lang })));
  setLang('fr');
  assert.equal(pick('en-US', 'fr-FR', 'fr_CA'), 'fr-CA');
  assert.equal(pick('fr-BE', 'fr-FR'), 'fr-FR');
  assert.equal(pick('en-US', 'fr-BE'), 'fr-BE');
  assert.equal(pick(), 'fr-CA');
  setLang('en');
  assert.equal(pick('fr-CA'), 'en-US');
});

test('both manifests install the same app, and both work offline', () => {
  const [en, fr] = ['manifest.webmanifest', 'manifest-fr.webmanifest'].map((f) => JSON.parse(file(f)));
  assert.equal(en.description, STRINGS.description.en);
  assert.equal(fr.description, STRINGS.description.fr);
  delete fr.lang;
  assert.deepEqual({ ...fr, description: '' }, { ...en, description: '' });
  for (const f of ['i18n.js', 'manifest-fr.webmanifest']) assert.ok(file('sw.js').includes(`'${f}'`));
});
