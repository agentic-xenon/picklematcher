import { courtsInUse, generateRound, joinCredit, parseNames, perCourt, signature, swapPlayers, tally } from './engine.js';
import { LANGUAGES, deviceLang, lang, locale, setLang, speechLang, t } from './i18n.js';

const KEY = 'picklematcher.v1';
const MODES = ['doubles', 'singles'];
const MAX_PLAYERS = 80;
const MAX_COURTS = 20;
const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const roster = $('#roster');
const toastEl = $('#toast');

// ---------- State ----------

const store = load();
setLang(store.lang ?? deviceLang(navigator.language)); // store.lang is only set once someone picks
let selected = null; // player picked for a manual swap
let toastTimer;
let toastText;
let undo = null;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.draft && Array.isArray(saved.sessions)) {
      // Mixed mode was removed: carry any saved mixed setup on as doubles.
      for (const s of [saved.draft, ...saved.sessions]) if (s.mode === 'mixed') s.mode = 'doubles';
      return saved;
    }
  } catch { /* unreadable or blocked storage: start fresh */ }
  const fresh = { draft: { mode: 'doubles', courts: 2, players: [], pairs: [] }, sessions: [], text: 'normal', autoRead: false };
  for (let i = 0; i < 8; i++) addPlayer(fresh.draft);
  return fresh;
}
let warned = false;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    if (!warned) toast(() => t('notSaving'));
    warned = true;
  }
}

function addPlayer(owner, { name = '' } = {}) {
  const next = Math.max(0, ...owner.players.map((p) => Number(p.id.slice(1)))) + 1;
  const player = { id: `p${next}`, name, active: true, credit: 0 };
  owner.players.push(player);
  return player;
}
function dropPlayer(owner, id) {
  owner.players = owner.players.filter((p) => p.id !== id);
  owner.pairs = owner.pairs.filter((pair) => !pair.includes(id));
}
/** Stepping down removes numbered players before anyone who has been named. */
function setCount(owner, count) {
  while (owner.players.length < count) addPlayer(owner);
  while (owner.players.length > count) dropPlayer(owner, (owner.players.findLast((p) => !p.name) ?? owner.players.at(-1)).id);
}
/** Unnamed players are P1, P2… or J1, J2… in French. Never stored as a name. */
const labels = (owner) => new Map(owner.players.map((p, i) => [p.id, p.name.trim() || t('playerShort', { n: i + 1 })]));

const route = () => location.hash.slice(1).split('/');
const session = () => (route()[0] === 'session' ? store.sessions.find((s) => s.id === route()[1]) : undefined);
const active = (s) => s.players.filter((p) => p.active);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- Views ----------

const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', minus: 'M5 12h14', plus: 'M5 12h14M12 5v14', close: 'M6 6l12 12M18 6L6 18',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', shuffle: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c5 0 5-10 10-10h3M17 4l3 3-3 3M17 14l3 3-3 3',
  speak: 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11', people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M18 8v6M15 11h6',
};
const icon = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

const when = (s) => new Date(s.created).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  .replace(/ h /, '\u00a0h\u00a0'); // keep "15 h 49" on one line
const summary = (s) => t('sessionSummary', { mode: t(s.mode), players: t('countPlayers', { n: s.players.length }), rounds: t('countRounds', { n: s.rounds.length }) });

/** Shows the language it switches to, in that language. */
const langButton = () => {
  const other = lang === 'fr' ? 'en' : 'fr';
  return `<button type="button" class="btn lang" data-act="lang" lang="${other}">${LANGUAGES[other]}</button>`;
};

const stepper = (id, label, fewer, more, value, max) => `
  <div class="count"><label for="${id}">${label}</label>
    <div class="stepper">
      <button type="button" data-step="-1" data-for="${id}" aria-label="${fewer}">${icon('minus')}</button>
      <input id="${id}" data-count type="number" inputmode="numeric" min="${id === 'courts' ? 1 : 0}" max="${max}" value="${value}">
      <button type="button" data-step="1" data-for="${id}" aria-label="${more}">${icon('plus')}</button>
    </div></div>`;

function plan(owner) {
  const n = active(owner).length;
  const used = courtsInUse(n, owner.courts, owner.mode);
  const need = perCourt(owner.mode);
  if (!used) return `<strong>${t('addMore', { n: need - n })}</strong><span class="muted">${t(owner.mode === 'singles' ? 'singlesNeeds' : 'doublesNeeds', { n: need })}</span>`;
  const resting = n - used * need;
  const idle = owner.courts - used;
  return `<strong>${t('playingResting', { playing: used * need, resting })}</strong>
    <span class="muted">${idle ? t('enoughFor', { n: used, total: owner.courts }) : t(resting ? 'turnsResting' : 'allPlay')}</span>`;
}

function setupView() {
  const d = store.draft;
  const recent = store.sessions[0];
  return `<main class="narrow">
    <header class="brand"><h1>Picklematcher</h1>${langButton()}</header>
    ${store.sessions.length ? `<button class="link past" data-act="history">${t('pastSessions')}</button>` : ''}
    ${recent ? `<button class="resume" data-act="open" data-id="${recent.id}"><span><b>${t('backToRound', { n: recent.view + 1 })}</b><span>${esc(when(recent))}</span></span>${icon('next')}</button>` : ''}
    <fieldset class="modes" aria-label="${t('gameType')}">${MODES.map((k) => `<label><input type="radio" name="mode" value="${k}" ${d.mode === k ? 'checked' : ''}>${t(k)}</label>`).join('')}</fieldset>
    ${stepper('courts', t('courts'), t('fewerCourts'), t('moreCourts'), d.courts, MAX_COURTS)}
    ${stepper('players', t('players'), t('fewerPlayers'), t('morePlayers'), d.players.length, MAX_PLAYERS)}
    <button class="row" data-act="roster"><span><b>${t(d.mode === 'singles' ? 'names' : 'namesAndPairs')}</b><span id="named"></span></span>${icon('next')}</button>
    <div class="plan" id="plan" aria-live="polite"></div>
    <div class="start"><button class="btn primary" id="start" data-act="start">${t('start')}</button></div>
  </main>`;
}

/** Refresh the setup numbers without rebuilding, so press-and-hold on a stepper keeps working. */
function refreshSetup() {
  const d = store.draft;
  if (!$('#plan')) return;
  $('#courts').value = d.courts;
  $('#players').value = d.players.length;
  const named = d.players.filter((p) => p.name.trim()).length;
  const pairs = d.mode === 'singles' ? 0 : d.pairs.length;
  $('#named').textContent = t((named ? 'named' : 'numbered') + (pairs ? 'WithPairs' : ''), { named, total: d.players.length, n: pairs });
  $('#plan').innerHTML = plan(d);
  $('#start').disabled = !courtsInUse(d.players.length, d.courts, d.mode);
}

function historyView() {
  return `<main class="narrow">
    <header class="brand"><h1>${t('pastSessions')}</h1><button class="icon" data-act="home" aria-label="${t('home')}">${icon('home')}</button></header>
    ${store.sessions.length
      ? `<ul class="history">${store.sessions.map((s) => `<li><button class="row" data-act="open" data-id="${s.id}"><span><b>${esc(when(s))}</b><span>${summary(s)}</span></span>${icon('next')}</button></li>`).join('')}</ul>
        <button class="link danger" data-act="clear">${t('deleteAll')}</button>`
      : `<p class="muted">${t('noSessions')}</p>`}
  </main>`;
}

/**
 * Width of a name's longest word, in em, so it can be sized to fit its box unbroken.
 * A name may wrap at a space or after a hyphen, so only "François" counts in Jean-François.
 */
const ruler = document.createElement('canvas').getContext('2d');
function longestWord(name) {
  ruler.font = `650 100px ${getComputedStyle(document.body).fontFamily}`;
  const ems = (name.match(/[^\s-]+-?/g) ?? [name]).map((w) => Math.max(w.length * 0.64, (ruler.measureText(w).width / 100) * 1.05));
  return Math.max(...ems).toFixed(2);
}

function sessionView(s) {
  const round = s.rounds[s.view];
  const latest = s.view === s.rounds.length - 1;
  const names = labels(s);
  const person = (id, cls = '') => `<button class="${cls}" style="--em:${longestWord(names.get(id))}" data-act="pick" data-id="${id}" ${latest ? `aria-pressed="${selected === id}"` : 'disabled'}>${esc(names.get(id))}</button>`;
  const side = (team) => `<div class="side">${team.map((id) => person(id, 'player')).join('')}</div>`;
  const canPlay = courtsInUse(active(s).length, s.courts, s.mode) > 0;
  const hint = selected ? t('swapWith', { name: esc(names.get(selected)) })
    : !canPlay ? t('tooFew', { n: perCourt(s.mode) })
    : latest ? t('swapHint') : '';
  return `<main class="session">
    <header class="bar"><h1>${t('roundOf', { n: s.view + 1, total: s.rounds.length })}</h1>
      <nav aria-label="${t('roundActions')}">
        ${'speechSynthesis' in window ? `<button class="icon" data-act="speak" aria-label="${t('readRound')}" title="${t('readAloud')}">${icon('speak')}</button>` : ''}
        ${latest ? `<button class="icon" data-act="reshuffle" aria-label="${t('reshuffleRound')}" title="${t('reshuffle')}" ${canPlay ? '' : 'disabled'}>${icon('shuffle')}</button>` : ''}
        <button class="icon" data-act="home" aria-label="${t('home')}" title="${t('home')}">${icon('home')}</button>
      </nav></header>
    <div class="tools">
      <div class="sizes" role="group" aria-label="${t('textSize')}">${[['normal', 'textNormal'], ['large', 'textLarge'], ['xl', 'textXl']].map(([k, v]) => `<button data-act="text" data-id="${k}" aria-label="${t(v)}" aria-pressed="${store.text === k}">A</button>`).join('')}</div>
      <button class="btn" data-act="roster">${icon('people')}${t('players')}</button>
    </div>
    <ol class="courts">${round.matches.map((m, i) => `<li class="court">${side(m.teams[0])}<div class="kitchen l"></div><div class="kitchen r"></div>${side(m.teams[1])}<h2 aria-label="${t('courtNumber', { n: i + 1 })}">${i + 1}</h2></li>`).join('')}</ol>
    ${round.resting.length ? `<section class="rest"><h2>${t('resting')}</h2><ul>${round.resting.map((id) => `<li>${person(id)}</li>`).join('')}</ul></section>` : '<div class="rest"></div>'}
    ${hint ? `<p class="hint" role="status">${hint}</p>` : ''}
    <footer class="foot">
      ${s.view ? `<button class="btn" data-act="prev">${t('previous')}</button>` : ''}
      ${latest ? `<button class="btn primary" data-act="new" ${canPlay ? '' : 'disabled'}>${t('newRound')}</button>` : `<button class="btn primary" data-act="next">${t('next')}</button>`}
    </footer>
  </main>`;
}

function rosterView(owner) {
  const live = owner !== store.draft;
  const names = labels(owner);
  const { games } = live ? tally(owner.rounds) : { games: new Map() };
  const paired = new Set(owner.pairs.flat());
  const free = owner.players.filter((p) => !paired.has(p.id) && p.active);
  const options = (first) => `<option value="">${first}</option>${free.map((p) => `<option value="${p.id}">${esc(names.get(p.id))}</option>`).join('')}`;
  return `<div class="sheet-head"><h2 id="roster-title">${t('players')}</h2><span class="end">${langButton()}<button class="btn" data-act="close">${t('done')}</button></span></div>
  <div class="sheet">
    <section>
      ${live ? `<p class="muted">${t('changesApply')}</p>`
        : `<details><summary>${t('pasteList')}</summary>
            <label class="muted" for="paste">${t('pasteHelp')}</label>
            <textarea class="field" id="paste" placeholder="${esc(t('pasteExample'))}"></textarea>
            <button class="btn" data-act="paste">${t('useNames')}</button></details>`}
      <form class="addrow" data-form="add"><input class="field" name="name" placeholder="${t('addPlayer')}" aria-label="${t('newName')}" maxlength="30" autocomplete="off">
        <button class="btn">${t('add')}</button></form>
      <ul class="people">${owner.players.map((p) => {
        const label = esc(names.get(p.id));
        return `<li class="${p.active ? '' : 'out'}">
          <input class="field" data-name="${p.id}" value="${esc(p.name)}" placeholder="${label}" aria-label="${t('nameFor', { name: label })}" maxlength="30" autocomplete="off" enterkeyhint="next">
          ${live ? `<span class="end"><span class="played">${t('countGames', { n: games.get(p.id) ?? 0 })}</span><button class="chip" data-act="active" data-id="${p.id}" aria-pressed="${p.active}" aria-label="${t(p.active ? 'isHere' : 'isAway', { name: label })}">${t(p.active ? 'here' : 'away')}</button></span>`
            : `<button class="icon" data-act="remove" data-id="${p.id}" aria-label="${t('remove', { name: label })}">${icon('close')}</button>`}
        </li>`;
      }).join('')}</ul>
    </section>
    ${owner.mode === 'singles' ? '' : `<section><h3>${t('fixedPairs')}</h3><p class="muted">${t('pairsHelp')}</p>
      <ul class="pairs">${owner.pairs.map((pair) => ({ a: esc(names.get(pair[0])), b: esc(names.get(pair[1])) })).map((pair, i) => `<li><span>${t('twoNames', pair)}</span><button class="icon" data-act="unpair" data-id="${i}" aria-label="${t('separate', pair)}">${icon('close')}</button></li>`).join('')}</ul>
      ${free.length > 1 ? `<form class="pick" data-form="pair"><select class="field" name="a" aria-label="${t('firstPlayer')}" required>${options(t('player'))}</select><select class="field" name="b" aria-label="${t('secondPlayer')}" required>${options(t('partner'))}</select><button class="btn">${t('pair')}</button></form>` : ''}</section>`}
    ${live ? `<section>${stepper('live-courts', t('courts'), t('fewerCourts'), t('moreCourts'), owner.courts, MAX_COURTS).replace('min="0"', 'min="1"')}
      ${'speechSynthesis' in window ? `<label class="check"><input type="checkbox" data-auto ${store.autoRead ? 'checked' : ''}>${t('autoRead')}</label>` : ''}</section>` : ''}
  </div>`;
}

// ---------- Rendering ----------

/** Rebuild a container but keep keyboard focus on the equivalent control. */
function paint(root, html) {
  const el = root.contains(document.activeElement) ? document.activeElement : null;
  const sel = el?.id ? `#${el.id}` : el?.dataset?.act ? `[data-act="${el.dataset.act}"]${el.dataset.id ? `[data-id="${el.dataset.id}"]` : ''}` : null;
  root.innerHTML = html;
  if (sel) $(sel, root)?.focus({ preventScroll: true });
}
/**
 * How much the phone enlarges text on top of its font size setting. Names are
 * fitted to their box, and that fit has to allow for it.
 */
function measureBoost() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:20px';
  probe.innerHTML = '<span>Picklematcher</span><br><span style="-webkit-text-size-adjust:none;text-size-adjust:none">Picklematcher</span>';
  document.body.append(probe);
  const [drawn, plain] = [...probe.querySelectorAll('span')].map((el) => el.getBoundingClientRect().width);
  probe.remove();
  document.documentElement.style.setProperty('--boost', Math.max(1, drawn / plain || 1).toFixed(3));
}
function render() {
  measureBoost();
  const page = document.documentElement;
  page.dataset.text = store.text;
  page.lang = lang;
  $('meta[name=description]').content = t('description');
  $('link[rel=manifest]').href = lang === 'fr' ? 'manifest-fr.webmanifest' : 'manifest.webmanifest';
  const s = session();
  if (s) paint(app, sessionView(s));
  else if (route()[0] === 'history') paint(app, historyView());
  else {
    paint(app, setupView());
    refreshSetup();
  }
  paintToast();
}
/** Rebuild the page without losing typed text, choices, open sections or the scroll position. */
function keepFields(rebuild) {
  const fields = () => [...document.querySelectorAll('input:not([type=radio], [type=checkbox]), select, textarea, details')];
  const before = fields().map((el) => el.value ?? el.open);
  const scroll = [scrollY, roster.scrollTop];
  rebuild();
  fields().forEach((el, i) => { el[el.matches('details') ? 'open' : 'value'] = before[i]; });
  scrollTo(0, scroll[0]);
  roster.scrollTop = scroll[1];
}
const renderRoster = () => paint(roster, rosterView(session() ?? store.draft));

/** `message` is a function, so a message on screen follows a change of language. */
function toast(message, onUndo) {
  clearTimeout(toastTimer);
  undo = onUndo ?? null;
  toastText = message;
  toastEl.hidden = false;
  paintToast();
  toastTimer = setTimeout(hideToast, 5000);
}
function paintToast() {
  if (toastEl.hidden) return;
  const html = `<span>${esc(toastText())}</span>${undo ? `<button data-act="undo">${t('undo')}</button>` : '<span></span>'}`;
  if (toastEl.innerHTML !== html) paint(toastEl, html);
  // Sit just above the bottom buttons, however tall they have wrapped.
  const buttons = $('.foot, .start');
  toastEl.style.bottom = buttons ? `${buttons.offsetHeight + 14}px` : '';
}
function hideToast() {
  toastEl.hidden = true;
  undo = null;
}

// ---------- Actions ----------

function speak(s) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const names = labels(s);
  const say = (id) => {
    const name = names.get(id);
    const n = name.slice(1);
    return /^\d+$/.test(n) && name === t('playerShort', { n }) ? t('playerLong', { n }) : name;
  };
  const team = (ids) => (ids.length === 2 ? t('twoNames', { a: say(ids[0]), b: say(ids[1]) }) : say(ids[0]));
  const round = s.rounds[s.view];
  const lines = round.matches.map((m, i) => t('sayCourt', { n: i + 1, a: team(m.teams[0]), b: team(m.teams[1]) }));
  if (round.resting.length) lines.push(t('sayResting', { names: round.resting.map(say).join(', ') }));
  synth.cancel();
  // One utterance per line: some browsers cut long ones short.
  for (const line of lines) {
    const u = new SpeechSynthesisUtterance(line);
    u.lang = speechLang(synth.getVoices());
    u.rate = 0.95;
    synth.speak(u);
  }
}

function makeRound(s, rounds, previous) {
  const args = { players: active(s), courts: s.courts, mode: s.mode, pairs: s.pairs, rounds };
  let round = generateRound(args);
  for (let i = 0; previous && i < 8 && signature(round) === signature(previous); i++) round = generateRound(args);
  return round;
}

/** Apply a change to a session's rounds, with undo. */
function changeRounds(s, message, change) {
  const before = { rounds: s.rounds, view: s.view };
  change();
  selected = null;
  commit();
  toast(message, () => {
    Object.assign(s, before);
    selected = null;
    commit();
  });
}
function commit() {
  save();
  render();
}

const actions = {
  start() {
    const d = store.draft;
    const s = { ...structuredClone(d), id: Date.now().toString(36), created: Date.now(), rounds: [], view: 0 };
    s.rounds = [makeRound(s, [])];
    store.sessions.unshift(s);
    store.sessions.length = Math.min(store.sessions.length, 50);
    save();
    location.hash = `session/${s.id}`;
    if (store.autoRead) speak(s);
  },
  open(id) { location.hash = `session/${id}`; },
  history() { location.hash = 'history'; },
  home() { location.hash = ''; },
  clear() {
    if (!confirm(t('confirmDelete'))) return;
    localStorage.removeItem(KEY);
    Object.assign(store, load()); // keeps store.lang
    save();
    location.hash = '';
  },
  new() {
    const s = session();
    const n = s.rounds.length + 1;
    changeRounds(s, () => t('roundReady', { n }), () => {
      s.rounds = [...s.rounds, makeRound(s, s.rounds)];
      s.view = s.rounds.length - 1;
    });
    scrollTo(0, 0);
    if (store.autoRead) speak(s);
  },
  reshuffle() {
    const s = session();
    changeRounds(s, () => t('reshuffled'), () => {
      const past = s.rounds.slice(0, -1);
      s.rounds = [...past, makeRound(s, past, s.rounds.at(-1))];
    });
    if (store.autoRead) speak(s);
  },
  prev() { move(-1); },
  next() { move(1); },
  speak() {
    if (speechSynthesis.speaking) speechSynthesis.cancel();
    else speak(session());
  },
  text(size) {
    store.text = size;
    commit();
  },
  lang() {
    store.lang = lang === 'fr' ? 'en' : 'fr';
    setLang(store.lang);
    window.speechSynthesis?.cancel();
    save();
    keepFields(() => {
      render();
      if (roster.open) renderRoster();
    });
  },
  pick(id) {
    const s = session();
    if (!selected || selected === id) {
      selected = selected ? null : id;
      return render();
    }
    const other = selected;
    changeRounds(s, () => t('swapped', { a: labels(s).get(other), b: labels(s).get(id) }), () => {
      s.rounds = [...s.rounds.slice(0, -1), swapPlayers(s.rounds.at(-1), other, id)];
    });
  },
  undo() {
    const run = undo;
    hideToast();
    run?.();
  },

  roster() {
    hideToast();
    renderRoster();
    roster.showModal();
    roster.scrollTop = 0;
  },
  close() { roster.close(); },
  paste() {
    const names = parseNames($('#paste').value).slice(0, MAX_PLAYERS);
    if (!names.length) return $('#paste').focus();
    const d = store.draft;
    d.players = [];
    d.pairs = [];
    names.forEach((name) => addPlayer(d, { name }));
    save();
    renderRoster();
  },
  remove(id) {
    dropPlayer(store.draft, id);
    save();
    renderRoster();
  },
  active(id) {
    const s = session();
    const p = s.players.find((x) => x.id === id);
    if (!p.active) p.credit = joinCredit(p, active(s), s.rounds);
    p.active = !p.active;
    save();
    renderRoster();
  },
  unpair(i) {
    (session() ?? store.draft).pairs.splice(Number(i), 1);
    save();
    renderRoster();
  },
};

function move(by) {
  const s = session();
  s.view = Math.min(s.rounds.length - 1, Math.max(0, s.view + by));
  selected = null;
  hideToast();
  commit();
}

function setNumber(id, raw) {
  const max = id.endsWith('courts') ? MAX_COURTS : MAX_PLAYERS;
  const min = id.endsWith('courts') ? 1 : 0;
  const n = Math.min(max, Math.max(min, Math.round(Number(raw)) || 0));
  if (id === 'live-courts') {
    session().courts = n;
    $('#live-courts').value = n;
  } else if (id === 'courts') store.draft.courts = n;
  else setCount(store.draft, n);
  save();
  refreshSetup();
}

// ---------- Events ----------

document.addEventListener('click', (e) => {
  if (e.target === roster) return roster.close(); // tap outside the sheet
  const btn = e.target.closest('[data-act]');
  if (btn) actions[btn.dataset.act](btn.dataset.id);
});

// Steppers: tap for one, hold to run.
let hold;
let held = false;
const step = (btn) => setNumber(btn.dataset.for, Number($(`#${btn.dataset.for}`).value) + Number(btn.dataset.step));
const release = () => clearTimeout(hold);
document.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('[data-step]');
  held = false;
  if (!btn || e.button) return;
  const run = () => {
    held = true;
    step(btn);
    hold = setTimeout(run, 90);
  };
  hold = setTimeout(run, 400);
});
for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, release);
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-step]');
  if (btn && !held) step(btn);
  held = false;
});
document.addEventListener('contextmenu', (e) => e.target.closest('[data-step]') && e.preventDefault());

document.addEventListener('focusin', (e) => e.target.matches('[data-count]') && e.target.select());
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('[data-count]')) setNumber(t.id, t.value);
  else if (t.name === 'mode') {
    store.draft.mode = t.value;
    commit();
    $(`input[value="${t.value}"]`).focus();
  } else if (t.matches('[data-auto]')) {
    store.autoRead = t.checked;
    save();
  }
});
document.addEventListener('input', (e) => {
  const id = e.target.dataset.name;
  if (!id) return;
  (session() ?? store.draft).players.find((p) => p.id === id).name = e.target.value;
  save();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  if (e.target.matches('[data-count]')) e.target.blur();
  if (e.target.dataset.name) (e.target.closest('li').nextElementSibling?.querySelector('input') ?? $('[data-form="add"] input')).focus();
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const owner = session() ?? store.draft;
  const data = new FormData(e.target);
  if (e.target.dataset.form === 'add') {
    if (owner.players.length >= MAX_PLAYERS) return;
    const others = active(owner);
    const p = addPlayer(owner, { name: data.get('name').trim() });
    if (owner.rounds) p.credit = joinCredit(p, others, owner.rounds);
    save();
    renderRoster();
    $('[data-form="add"] input').focus();
  } else {
    const [a, b] = [data.get('a'), data.get('b')];
    if (a === b) return;
    owner.pairs.push([a, b]);
    save();
    renderRoster();
  }
});

// The browser's own "choose something" bubble follows the device, not the app.
document.addEventListener('invalid', (e) => e.target.setCustomValidity(t('choosePlayer')), true);
document.addEventListener('change', (e) => e.target.matches('select') && e.target.setCustomValidity(''));

roster.addEventListener('close', render);
addEventListener('resize', paintToast);
addEventListener('hashchange', () => {
  selected = null;
  hideToast();
  window.speechSynthesis?.cancel();
  if (roster.open) roster.close();
  render();
  scrollTo(0, 0);
});

window.speechSynthesis?.getVoices(); // browsers load the list on first ask
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
