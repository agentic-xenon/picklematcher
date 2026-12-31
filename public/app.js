import { courtsInUse, generateRound, joinCredit, parseNames, perCourt, signature, swapPlayers, tally } from './engine.js';

const KEY = 'picklematcher.v1';
const MODES = { doubles: 'Doubles', singles: 'Singles' };
const MAX_PLAYERS = 80;
const MAX_COURTS = 20;
const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const roster = $('#roster');
const toastEl = $('#toast');

// ---------- State ----------

const store = load();
let selected = null; // player picked for a manual swap
let toastTimer;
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
    if (!warned) toast('This browser is not saving. Keep this tab open.');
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
/** Unnamed players are P1, P2… */
const labels = (owner) => new Map(owner.players.map((p, i) => [p.id, p.name.trim() || `P${i + 1}`]));

const route = () => location.hash.slice(1).split('/');
const session = () => (route()[0] === 'session' ? store.sessions.find((s) => s.id === route()[1]) : undefined);
const active = (s) => s.players.filter((p) => p.active);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- Views ----------

const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', minus: 'M5 12h14', plus: 'M5 12h14M12 5v14', close: 'M6 6l12 12M18 6L6 18',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', shuffle: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c5 0 5-10 10-10h3M17 4l3 3-3 3M17 14l3 3-3 3',
  speak: 'M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11', people: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M18 8v6M15 11h6',
};
const icon = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

const when = (s) => new Date(s.created).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const summary = (s) => `${MODES[s.mode]}, ${plural(s.players.length, 'player')}, ${plural(s.rounds.length, 'round')}`;

const stepper = (id, label, value, max) => `
  <div class="count"><label for="${id}">${label}</label>
    <div class="stepper">
      <button type="button" data-step="-1" data-for="${id}" aria-label="Fewer ${label.toLowerCase()}">${icon('minus')}</button>
      <input id="${id}" data-count type="number" inputmode="numeric" min="${id === 'courts' ? 1 : 0}" max="${max}" value="${value}">
      <button type="button" data-step="1" data-for="${id}" aria-label="More ${label.toLowerCase()}">${icon('plus')}</button>
    </div></div>`;

function plan(owner) {
  const n = active(owner).length;
  const used = courtsInUse(n, owner.courts, owner.mode);
  const need = perCourt(owner.mode);
  if (!used) return `<strong>Add ${plural(need - n, 'more player')}</strong><span class="muted">${MODES[owner.mode]} needs at least ${need}.</span>`;
  const resting = n - used * need;
  const idle = owner.courts - used;
  return `<strong>${used * need} playing, ${resting} resting each round</strong>
    <span class="muted">${idle ? `Enough players for ${used} of ${owner.courts} courts.` : resting ? 'Everyone takes turns resting.' : 'Everyone plays every round.'}</span>`;
}

function setupView() {
  const d = store.draft;
  const recent = store.sessions[0];
  return `<main class="narrow">
    <header class="brand"><h1>Picklematcher</h1>${store.sessions.length ? '<button class="link" data-act="history">Past sessions</button>' : ''}</header>
    ${recent ? `<button class="resume" data-act="open" data-id="${recent.id}"><span><b>Back to round ${recent.view + 1}</b><span>${esc(when(recent))}</span></span>${icon('next')}</button>` : ''}
    <fieldset class="modes" aria-label="Game type">${Object.entries(MODES).map(([k, v]) => `<label><input type="radio" name="mode" value="${k}" ${d.mode === k ? 'checked' : ''}>${v}</label>`).join('')}</fieldset>
    ${stepper('courts', 'Courts', d.courts, MAX_COURTS)}
    ${stepper('players', 'Players', d.players.length, MAX_PLAYERS)}
    <button class="row" data-act="roster"><span><b>${d.mode === 'singles' ? 'Names' : 'Names and fixed pairs'}</b><span id="named"></span></span>${icon('next')}</button>
    <div class="plan" id="plan" aria-live="polite"></div>
    <div class="start"><button class="btn primary" id="start" data-act="start">Start round 1</button></div>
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
  $('#named').textContent = (named ? `${named} of ${d.players.length} named` : 'Optional. Players are numbered for now.') + (pairs ? `, ${plural(pairs, 'fixed pair')}` : '');
  $('#plan').innerHTML = plan(d);
  $('#start').disabled = !courtsInUse(d.players.length, d.courts, d.mode);
}

function historyView() {
  return `<main class="narrow">
    <header class="brand"><h1>Past sessions</h1><button class="icon" data-act="home" aria-label="Home">${icon('home')}</button></header>
    ${store.sessions.length
      ? `<ul class="history">${store.sessions.map((s) => `<li><button class="row" data-act="open" data-id="${s.id}"><span><b>${esc(when(s))}</b><span>${summary(s)}</span></span>${icon('next')}</button></li>`).join('')}</ul>
        <button class="link danger" data-act="clear">Delete all sessions and names</button>`
      : '<p class="muted">Sessions you start will be listed here.</p>'}
  </main>`;
}

function sessionView(s) {
  const round = s.rounds[s.view];
  const latest = s.view === s.rounds.length - 1;
  const names = labels(s);
  const longest = (id) => Math.max(...names.get(id).split(/\s+/).map((w) => w.length));
  const person = (id, cls = '') => `<button class="${cls}" style="--len:${longest(id)}" data-act="pick" data-id="${id}" ${latest ? `aria-pressed="${selected === id}"` : 'disabled'}>${esc(names.get(id))}</button>`;
  const side = (team) => `<div class="side">${team.map((id) => person(id, 'player')).join('')}</div>`;
  const canPlay = courtsInUse(active(s).length, s.courts, s.mode) > 0;
  const hint = selected ? `Tap who should trade places with ${esc(names.get(selected))}.`
    : !canPlay ? `At least ${perCourt(s.mode)} players are needed for another round.`
    : latest ? 'Tap two players to swap them.' : '';
  return `<main class="session">
    <header class="bar"><h1>Round ${s.view + 1} <small>of ${s.rounds.length}</small></h1>
      <nav aria-label="Round actions">
        ${'speechSynthesis' in window ? `<button class="icon" data-act="speak" aria-label="Read this round aloud" title="Read aloud">${icon('speak')}</button>` : ''}
        ${latest ? `<button class="icon" data-act="reshuffle" aria-label="Reshuffle this round" title="Reshuffle" ${canPlay ? '' : 'disabled'}>${icon('shuffle')}</button>` : ''}
        <button class="icon" data-act="home" aria-label="Home" title="Home">${icon('home')}</button>
      </nav></header>
    <div class="tools">
      <div class="sizes" role="group" aria-label="Text size">${[['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']].map(([k, v]) => `<button data-act="text" data-id="${k}" aria-label="${v} text" aria-pressed="${store.text === k}">A</button>`).join('')}</div>
      <button class="btn" data-act="roster">${icon('people')}Players</button>
    </div>
    <ol class="courts">${round.matches.map((m, i) => `<li class="court">${side(m.teams[0])}<div class="kitchen l"></div><div class="kitchen r"></div>${side(m.teams[1])}<h2 aria-label="Court ${i + 1}">${i + 1}</h2></li>`).join('')}</ol>
    ${round.resting.length ? `<section class="rest"><h2>Resting</h2><ul>${round.resting.map((id) => `<li>${person(id)}</li>`).join('')}</ul></section>` : '<div class="rest"></div>'}
    ${hint ? `<p class="hint" role="status">${hint}</p>` : ''}
    <footer class="foot">
      ${s.view ? '<button class="btn" data-act="prev">Previous</button>' : ''}
      ${latest ? `<button class="btn primary" data-act="new" ${canPlay ? '' : 'disabled'}>New round</button>` : '<button class="btn primary" data-act="next">Next</button>'}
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
  return `<div class="sheet-head"><h2 id="roster-title">Players</h2><button class="btn" data-act="close">Done</button></div>
  <div class="sheet">
    <section>
      ${live ? '<p class="muted">Changes apply from the next round. Reshuffle to use them now.</p>'
        : `<details><summary>Paste a list of names</summary>
            <label class="muted" for="paste">One name per line. This replaces the current players.</label>
            <textarea class="field" id="paste" placeholder="Ana&#10;Ben&#10;Chris"></textarea>
            <button class="btn" data-act="paste">Use these names</button></details>`}
      <form class="addrow" data-form="add"><input class="field" name="name" placeholder="Add a player" aria-label="New player name" maxlength="30" autocomplete="off">
        <button class="btn">Add</button></form>
      <ul class="people">${owner.players.map((p) => {
        const label = esc(names.get(p.id));
        return `<li class="${p.active ? '' : 'out'}">
          <input class="field" data-name="${p.id}" value="${esc(p.name)}" placeholder="${label}" aria-label="Name for ${label}" maxlength="30" autocomplete="off" enterkeyhint="next">
          ${live ? `<span class="played">${plural(games.get(p.id) ?? 0, 'game')}</span>` : ''}
          ${live ? `<button class="chip" data-act="active" data-id="${p.id}" aria-pressed="${p.active}" aria-label="${label} is ${p.active ? 'in' : 'out'}. Change">${p.active ? 'In' : 'Out'}</button>`
            : `<button class="icon" data-act="remove" data-id="${p.id}" aria-label="Remove ${label}">${icon('close')}</button>`}
        </li>`;
      }).join('')}</ul>
    </section>
    ${owner.mode === 'singles' ? '' : `<section><h3>Fixed pairs</h3><p class="muted">These two always play on the same team.</p>
      <ul class="pairs">${owner.pairs.map((pair, i) => `<li><span>${pair.map((id) => esc(names.get(id))).join(' and ')}</span><button class="icon" data-act="unpair" data-id="${i}" aria-label="Separate ${pair.map((id) => esc(names.get(id))).join(' and ')}">${icon('close')}</button></li>`).join('')}</ul>
      ${free.length > 1 ? `<form class="pick" data-form="pair"><select class="field" name="a" aria-label="First player" required>${options('Player')}</select><select class="field" name="b" aria-label="Second player" required>${options('Partner')}</select><button class="btn">Pair</button></form>` : ''}</section>`}
    ${live ? `<section>${stepper('live-courts', 'Courts', owner.courts, MAX_COURTS).replace('min="0"', 'min="1"')}
      ${'speechSynthesis' in window ? `<label class="check"><input type="checkbox" data-auto ${store.autoRead ? 'checked' : ''}>Read new rounds aloud</label>` : ''}</section>` : ''}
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
function render() {
  document.documentElement.dataset.text = store.text;
  const s = session();
  if (s) paint(app, sessionView(s));
  else if (route()[0] === 'history') paint(app, historyView());
  else {
    paint(app, setupView());
    refreshSetup();
  }
}
const renderRoster = () => paint(roster, rosterView(session() ?? store.draft));

function toast(text, onUndo) {
  clearTimeout(toastTimer);
  undo = onUndo ?? null;
  toastEl.innerHTML = `<span>${esc(text)}</span>${undo ? '<button data-act="undo">Undo</button>' : '<span></span>'}`;
  toastEl.hidden = false;
  toastTimer = setTimeout(hideToast, 5000);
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
  const say = (id) => names.get(id).replace(/^P(\d+)$/, 'Player $1');
  const round = s.rounds[s.view];
  const lines = round.matches.map((m, i) => `Court ${i + 1}. ${m.teams.map((t) => t.map(say).join(' and ')).join(', versus ')}.`);
  if (round.resting.length) lines.push(`Resting: ${round.resting.map(say).join(', ')}.`);
  synth.cancel();
  // One utterance per line: some browsers cut long ones short.
  for (const line of lines) {
    const u = new SpeechSynthesisUtterance(line);
    u.lang = 'en-US';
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
    if (!confirm('Delete all sessions and saved names? This cannot be undone.')) return;
    localStorage.removeItem(KEY);
    Object.assign(store, load());
    location.hash = '';
  },
  new() {
    const s = session();
    changeRounds(s, `Round ${s.rounds.length + 1} is ready`, () => {
      s.rounds = [...s.rounds, makeRound(s, s.rounds)];
      s.view = s.rounds.length - 1;
    });
    scrollTo(0, 0);
    if (store.autoRead) speak(s);
  },
  reshuffle() {
    const s = session();
    changeRounds(s, 'Round reshuffled', () => {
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
  pick(id) {
    const s = session();
    if (!selected || selected === id) {
      selected = selected ? null : id;
      return render();
    }
    const names = labels(s);
    const other = selected;
    changeRounds(s, `Swapped ${names.get(other)} and ${names.get(id)}`, () => {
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

roster.addEventListener('close', render);
addEventListener('hashchange', () => {
  selected = null;
  hideToast();
  window.speechSynthesis?.cancel();
  if (roster.open) roster.close();
  render();
  scrollTo(0, 0);
});

render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
