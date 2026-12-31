// Pairing engine. Pure functions, no DOM.
//
// Player: { id, credit?: number }
// Round:  { matches: [{ teams: [[id, id], [id, id]] }], resting: [id] }
//
// A round is built in two steps:
//  1. Who plays: fewest games first, then whoever has waited longest.
//  2. Who plays with whom: a randomised search that avoids repeating partners
//     first and opponents second.

export const teamSize = (mode) => (mode === 'singles' ? 1 : 2);
export const perCourt = (mode) => teamSize(mode) * 2;
export const courtsInUse = (count, courts, mode) => Math.min(courts, Math.floor(count / perCourt(mode)));

const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const bump = (map, k) => map.set(k, (map.get(k) ?? 0) + 1);

export function tally(rounds) {
  const t = { games: new Map(), last: new Map(), partners: new Map(), opponents: new Map(), recent: new Set() };
  rounds.forEach((round, r) => {
    for (const { teams: [a, b] } of round.matches) {
      for (const id of [...a, ...b]) {
        bump(t.games, id);
        t.last.set(id, r);
      }
      const met = [];
      for (const team of [a, b]) if (team.length === 2) met.push([t.partners, key(...team)]);
      for (const x of a) for (const y of b) met.push([t.opponents, key(x, y)]);
      for (const [map, k] of met) {
        bump(map, k);
        if (r === rounds.length - 1) t.recent.add(k);
      }
    }
  });
  return t;
}

/**
 * Credit for someone arriving (or returning) mid-session, so they slot in level
 * with the group instead of playing every round until they catch up.
 */
export function joinCredit(player, activeOthers, rounds) {
  const { games } = tally(rounds);
  if (!activeOthers.length) return player.credit ?? 0;
  const floor = Math.min(...activeOthers.map((p) => (games.get(p.id) ?? 0) + (p.credit ?? 0)));
  return Math.max(player.credit ?? 0, floor - (games.get(player.id) ?? 0));
}

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Split into fixed pairs and individuals, then take the most deserving `slots` players. */
function choosePlayers(players, pairs, slots, stats, rng) {
  const games = (p) => (stats.games.get(p.id) ?? 0) + (p.credit ?? 0);
  const last = (p) => stats.last.get(p.id) ?? -1;
  const byId = new Map(players.map((p) => [p.id, p]));
  const used = new Set();
  const units = [];
  for (const ids of pairs) {
    if (ids.some((id) => !byId.has(id) || used.has(id))) continue;
    ids.forEach((id) => used.add(id));
    const both = ids.map((id) => byId.get(id));
    units.push({ ids, games: (games(both[0]) + games(both[1])) / 2, last: Math.max(...both.map(last)) });
  }
  for (const p of players) if (!used.has(p.id)) units.push({ ids: [p.id], games: games(p), last: last(p) });

  // A lone individual has nobody to partner and would never play. When they are
  // due a game, split one pair for the round so everyone gets on court.
  const alone = units.filter((u) => u.ids.length === 1);
  const paired = shuffle(units.filter((u) => u.ids.length === 2), rng).sort((a, b) => b.games - a.games);
  if (alone.length === 1 && paired.length && alone[0].games <= paired.at(-1).games) {
    units.splice(units.indexOf(paired[0]), 1, ...paired[0].ids.map((id) => ({ ids: [id], games: games(byId.get(id)), last: last(byId.get(id)) })));
  }

  const queue = shuffle(units, rng).sort((a, b) => a.games - b.games || a.last - b.last);
  const playing = [];
  let left = slots;
  for (const u of queue) {
    if (u.ids.length <= left) {
      playing.push(u);
      left -= u.ids.length;
    }
  }
  if (left === 1) {
    // One seat left but only fixed pairs waiting: trade the last individual for a pair.
    const single = playing.findLastIndex((u) => u.ids.length === 1);
    playing.splice(single, 1);
    playing.push(queue.find((u) => u.ids.length === 2 && !playing.includes(u)));
  }
  return { playing, resting: queue.filter((u) => !playing.includes(u)) };
}

export function generateRound({ players, courts, mode, pairs = [], rounds = [], rng = Math.random }) {
  const size = teamSize(mode);
  const matchCount = courtsInUse(players.length, courts, mode);
  if (matchCount < 1) throw new Error('Not enough players');

  const stats = tally(rounds);
  const chosen = choosePlayers(players, size === 2 ? pairs : [], matchCount * size * 2, stats, rng);
  // Equally deserving individuals may trade places between court and bench.
  const standing = new Map();
  for (const u of [...chosen.playing, ...chosen.resting]) {
    if (u.ids.length === 1) standing.set(u.ids[0], `${u.games}/${u.last}`);
  }

  const partnerCost = (a, b) => {
    const k = key(a, b);
    const n = stats.partners.get(k) ?? 0;
    return 60 * n * n + 2 * (stats.opponents.get(k) ?? 0) + (stats.recent.has(k) ? 6 : 0);
  };
  const opponentCost = (a, b) => {
    const k = key(a, b);
    const n = stats.opponents.get(k) ?? 0;
    return 4 * n * n + 2 * (stats.partners.get(k) ?? 0) + (stats.recent.has(k) ? 4 : 0);
  };
  const matchCost = (A, B) => {
    let c = 0;
    if (size === 2) {
      c += partnerCost(A.ids[0], A.ids[1]) + partnerCost(B.ids[0], B.ids[1]);
    }
    for (const x of A.ids) for (const y of B.ids) c += opponentCost(x, y);
    return c;
  };

  let best = null;
  for (let attempt = 0; attempt < 12 && best?.cost !== 0; attempt++) {
    const locked = chosen.playing.filter((u) => u.ids.length === 2).map((u) => ({ ids: [...u.ids], locked: true }));
    const singles = shuffle(chosen.playing.filter((u) => u.ids.length === 1).map((u) => u.ids[0]), rng);
    const loose = [];
    for (let i = 0; i < singles.length; i += size) loose.push({ ids: singles.slice(i, i + size), locked: false });
    const teams = shuffle([...locked, ...loose], rng);
    const bench = chosen.resting.filter((u) => u.ids.length === 1).map((u) => u.ids[0]);
    const costAt = (m) => matchCost(teams[m * 2], teams[m * 2 + 1]);
    const costs = Array.from({ length: matchCount }, (_, m) => costAt(m));
    const pick = (n) => Math.floor(rng() * n);

    for (let i = 0; i < 400 * matchCount; i++) {
      const t1 = pick(teams.length);
      const s1 = pick(size);
      let swap;
      let touched = [t1 >> 1];
      const roll = rng();
      if (roll < 0.2 && bench.length) {
        const b = pick(bench.length);
        if (teams[t1].locked || standing.get(bench[b]) !== standing.get(teams[t1].ids[s1])) continue;
        swap = () => ([teams[t1].ids[s1], bench[b]] = [bench[b], teams[t1].ids[s1]]);
      } else {
        const t2 = pick(teams.length);
        if (t1 === t2) continue;
        if (t1 >> 1 !== t2 >> 1) touched.push(t2 >> 1);
        if (roll < 0.4) {
          swap = () => ([teams[t1], teams[t2]] = [teams[t2], teams[t1]]);
        } else {
          if (teams[t1].locked || teams[t2].locked) continue;
          const s2 = pick(size);
          swap = () => ([teams[t1].ids[s1], teams[t2].ids[s2]] = [teams[t2].ids[s2], teams[t1].ids[s1]]);
        }
      }
      const before = touched.reduce((sum, m) => sum + costs[m], 0);
      swap();
      const after = touched.map(costAt);
      if (after.reduce((a, b) => a + b, 0) <= before) touched.forEach((m, n) => (costs[m] = after[n]));
      else swap(); // each swap is its own inverse
    }
    const cost = costs.reduce((a, b) => a + b, 0);
    if (!best || cost < best.cost) best = { cost, teams: teams.map((t) => t.ids) };
  }

  const matches = Array.from({ length: matchCount }, (_, m) => ({ teams: [best.teams[m * 2], best.teams[m * 2 + 1]] }));
  const onCourt = new Set(best.teams.flat());
  return { matches, resting: players.filter((p) => !onCourt.has(p.id)).map((p) => p.id) };
}

/** Same games regardless of court order or side, so a reshuffle can avoid handing back the same round. */
export function signature(round) {
  return round.matches
    .map((m) => m.teams.map((t) => [...t].sort().join('+')).sort().join(' v '))
    .sort()
    .join(' / ');
}

/** Exchange two people's places in a round, on court or resting. */
export function swapPlayers(round, a, b) {
  const sub = (id) => (id === a ? b : id === b ? a : id);
  return {
    matches: round.matches.map((m) => ({ teams: m.teams.map((t) => t.map(sub)) })),
    resting: round.resting.map(sub),
  };
}

/** Turn a pasted sign-up list ("1. Ana ✅") into names. */
export function parseNames(text) {
  return text
    .split(/[\n,;]+/)
    .map((s) => s.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '').replace(/^\s*(?:\d+\s*[.):-]|[-*•])\s*/, '').trim().slice(0, 30))
    .filter(Boolean);
}
