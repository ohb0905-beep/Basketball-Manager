import { createDefaultPack } from '../../src/manager/defaultPack';
import { overall, teamDef, validatePack } from '../../src/manager/pack';
import { makeRng, restoreRng } from '../../src/manager/rng';

test('default pack: 30 teams, 15 per conference, 15 players, valid, 82 games', () => {
  const p = createDefaultPack(1);
  expect(validatePack(p)).toEqual({ ok: true, pack: p });
  expect(p.teams).toHaveLength(30);
  expect(p.teams.filter((t) => t.conference === 'East')).toHaveLength(15);
  expect(p.gamesPerTeam).toBe(82);
  for (const t of p.teams) {
    expect(t.players).toHaveLength(15);
    expect(t.players.slice(0, 5).map((x) => x.pos)).toEqual(['PG', 'SG', 'SF', 'PF', 'C']);
    expect(new Set(t.players.map((x) => x.num)).size).toBe(15);
  }
  expect(new Set(p.teams.map((t) => t.abbr)).size).toBe(30);
});

test('team frames are fixed: 30 distinct nicknames, the same for every seed, no logos', () => {
  const t = createDefaultPack(1).teams;
  expect(new Set(t.map((x) => x.name)).size).toBe(30);
  expect(t.map((x) => x.name)).toEqual(createDefaultPack(2).teams.map((x) => x.name));
  expect(t.every((x) => x.logo === null && x.arenaId === null)).toBe(true);
});

test('same seed same pack; teams are close but not equal; every team has an ace', () => {
  expect(createDefaultPack(4)).toEqual(createDefaultPack(4));
  expect(createDefaultPack(4)).not.toEqual(createDefaultPack(5));
  const p = createDefaultPack(2);
  const ovr = p.teams.map((t) => t.players.slice(0, 5).reduce((s, x) => s + overall(x), 0) / 5);
  expect(Math.max(...ovr) - Math.min(...ovr)).toBeGreaterThan(3);
  expect(Math.max(...ovr) - Math.min(...ovr)).toBeLessThan(15);
  for (const t of p.teams) expect(Math.max(...t.players.slice(0, 5).map(overall))).toBeGreaterThanOrEqual(85);
  for (const t of p.teams) for (const x of t.players) for (const v of Object.values(x.r)) expect(v >= 0 && v <= 100).toBe(true);
});

test('validatePack reports broken packs in Korean instead of throwing', () => {
  const p = createDefaultPack(1);
  const short = structuredClone(p);
  short.teams[3].players.length = 4;
  const dup = structuredClone(p);
  dup.teams[1].players[0].id = dup.teams[0].players[0].id;
  const odd = structuredClone(p);
  odd.gamesPerTeam = 81;
  const huge = structuredClone(p);
  huge.gamesPerTeam = 1e9;
  const css = structuredClone(p);
  css.teams[0].color = 'red;background:url(https://x)';
  for (const bad of [null, 'x', { format: 2 }, short, dup, odd, huge, css]) {
    const r = validatePack(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThan(0);
  }
  const r = validatePack(short);
  expect(!r.ok && r.errors.some((e) => e.includes('5명'))).toBe(true);
  const d = validatePack(dup);
  expect(!d.ok && d.errors.some((e) => e.includes('중복'))).toBe(true);
});

test('teamDef splits starters and bench for Match', () => {
  const src = createDefaultPack(1).teams[0];
  const t = teamDef(src);
  expect(t.id).toBe(src.id);
  expect(t.starters).toHaveLength(5);
  expect(t.bench).toHaveLength(10);
  expect(t.starters[0].name).toBe(src.players[0].name);
});

test('restoreRng continues the same sequence', () => {
  const a = makeRng(9);
  a.next();
  const b = restoreRng(a.state());
  expect(b.next()).toBe(a.next());
});
