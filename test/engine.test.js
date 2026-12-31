import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRound, joinCredit, parseNames, signature, swapPlayers, tally } from '../public/engine.js';

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const roster = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}` }));
function play(opts, count, seed = 1) {
  const rounds = [];
  const rng = seeded(seed);
  for (let i = 0; i < count; i++) rounds.push(generateRound({ ...opts, rounds, rng }));
  return rounds;
}
const spread = (rounds, players) => {
  const { games } = tally(rounds);
  const g = players.map((p) => games.get(p.id) ?? 0);
  return Math.max(...g) - Math.min(...g);
};

test('every player appears exactly once per round, at every group size', () => {
  for (const mode of ['singles', 'doubles']) {
    for (let n = mode === 'singles' ? 2 : 4; n <= 30; n++) {
      const players = roster(n);
      for (const r of play({ players, courts: 5, mode }, 3, n)) {
        const ids = [...r.matches.flatMap((m) => m.teams.flat()), ...r.resting];
        assert.deepEqual(ids.sort(), players.map((p) => p.id).sort());
      }
    }
  }
});

test('games stay within one of each other', () => {
  for (const [n, courts] of [[26, 5], [9, 2], [13, 3], [7, 1], [12, 1], [21, 4]]) {
    const players = roster(n);
    for (let k = 1; k <= 12; k++) {
      assert.ok(spread(play({ players, courts, mode: 'doubles' }, k, n), players) <= 1, `${n} players, ${k} rounds`);
    }
  }
});

test('nobody rests twice in a row when there is room', () => {
  const rounds = play({ players: roster(26), courts: 5, mode: 'doubles' }, 12);
  for (let i = 1; i < rounds.length; i++) {
    assert.deepEqual(rounds[i].resting.filter((id) => rounds[i - 1].resting.includes(id)), []);
  }
});

test('partners do not repeat over a two-hour session', () => {
  for (const [n, courts] of [[26, 5], [16, 4], [20, 5], [12, 3]]) {
    for (let seed = 1; seed <= 5; seed++) {
      const { partners } = tally(play({ players: roster(n), courts, mode: 'doubles' }, 8, seed));
      assert.equal(Math.max(...partners.values()), 1, `${n} players, seed ${seed}`);
    }
  }
});

test('four players rotate through all three partnerships', () => {
  assert.equal(new Set(play({ players: roster(4), courts: 1, mode: 'doubles' }, 3).map(signature)).size, 3);
});

test('fixed pairs always play together and share rests fairly', () => {
  for (const [n, count] of [[11, 2], [10, 5], [13, 4], [6, 2]]) {
    const players = roster(n);
    const pairs = Array.from({ length: count }, (_, i) => [`p${i * 2 + 1}`, `p${i * 2 + 2}`]);
    const rounds = play({ players, courts: 2, mode: 'doubles', pairs }, 10, n);
    for (const r of rounds) {
      const teams = r.matches.flatMap((m) => m.teams);
      assert.equal(teams.length, Math.min(2, Math.floor(n / 4)) * 2);
      for (const [a, b] of pairs) {
        assert.equal(r.resting.includes(a), r.resting.includes(b));
        assert.ok(r.resting.includes(a) || teams.some((t) => t.includes(a) && t.includes(b)));
      }
    }
    assert.ok(spread(rounds, players) <= 2, `${n} players, ${count} pairs: ${spread(rounds, players)}`);
  }
});

test('one person left without a pair still gets to play', () => {
  for (const [n, courts] of [[9, 2], [5, 1], [13, 2]]) {
    const players = roster(n);
    const pairs = Array.from({ length: (n - 1) / 2 }, (_, i) => [`p${i * 2 + 1}`, `p${i * 2 + 2}`]);
    const rounds = play({ players, courts, mode: 'doubles', pairs }, 12, n);
    assert.ok(spread(rounds, players) <= 2, `${n} players: ${spread(rounds, players)}`);
    const kept = rounds.flatMap((r) => r.matches.flatMap((m) => m.teams)).filter((t) => pairs.some((p) => p.every((id) => t.includes(id))));
    assert.ok(kept.length >= rounds.length * courts, 'pairs mostly stay together');
  }
});

test('a fixed pair is ignored while one of them is out', () => {
  const r = generateRound({ players: roster(5).slice(1), courts: 1, mode: 'doubles', pairs: [['p1', 'p2']] });
  assert.equal(r.matches.length, 1);
});

test('a late arrival joins level with the group', () => {
  const players = roster(10);
  const rounds = play({ players, courts: 2, mode: 'doubles' }, 5);
  const late = { id: 'late' };
  late.credit = joinCredit(late, players, rounds);
  assert.equal(late.credit, 4);
  const all = [...players, late];
  const rng = seeded(3);
  for (let i = 0; i < 11; i++) rounds.push(generateRound({ players: all, courts: 2, mode: 'doubles', rounds, rng }));
  assert.ok(rounds.slice(5).some((r) => r.resting.includes('late')));
});

test('swap exchanges court and bench', () => {
  const r = { matches: [{ teams: [['a', 'b'], ['c', 'd']] }], resting: ['e'] };
  assert.deepEqual(swapPlayers(r, 'a', 'e'), { matches: [{ teams: [['e', 'b'], ['c', 'd']] }], resting: ['a'] });
});

test('parses pasted sign-up lists', () => {
  assert.deepEqual(parseNames('1. Ana ✅\n2) Ben\n- Cy\n\n• Dee, Eli\n10 - Flo'), ['Ana', 'Ben', 'Cy', 'Dee', 'Eli', 'Flo']);
});

test('a large group generates quickly', () => {
  const start = performance.now();
  play({ players: roster(60), courts: 12, mode: 'doubles' }, 5);
  assert.ok((performance.now() - start) / 5 < 400);
});
