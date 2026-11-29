import type { Ratings } from '../../src/match/roster';
import type { Stats } from '../../src/match/engine';
import { winnerId } from '../../src/manager/box';
import { createDefaultPack } from '../../src/manager/defaultPack';
import { quickSim } from '../../src/manager/quicksim';
import { makeRng } from '../../src/manager/rng';

const P = createDefaultPack(1);
const sims = (n: number, a = P.teams[0], b = P.teams[1]) => Array.from({ length: n }, (_, i) => quickSim(a, b, makeRng(100 + i)));

test('box adds up: pts = sum of lines = 2*fgm + tpm + ftm, minutes = 5 x game length', () => {
  for (const b of sims(50)) {
    for (const [t, team] of [[b.home, P.teams[0]], [b.away, P.teams[1]]] as const) {
      expect(t.teamId).toBe(team.id);
      expect(t.lines.map((l) => l.playerId)).toEqual(team.players.map((p) => p.id));
      const sum = (k: keyof Stats) => t.lines.reduce((s, l) => s + l[k], 0);
      expect(sum('pts')).toBe(t.pts);
      expect(2 * sum('fgm') + sum('tpm') + sum('ftm')).toBe(t.pts);
      expect(t.lines.reduce((s, l) => s + l.secs, 0)).toBe(5 * (48 + 5 * b.ot) * 60);
      for (const l of t.lines) {
        expect(l.fgm <= l.fga && l.tpm <= l.tpa && l.tpm <= l.fgm && l.ftm <= l.fta && l.pf <= 6).toBe(true);
        expect(l.pts).toBe(2 * l.fgm + l.tpm + l.ftm);
      }
    }
  }
});

test('no ties: overtime until someone wins', () => {
  const bs = sims(300);
  for (const b of bs) expect(b.home.pts).not.toBe(b.away.pts);
  expect(bs.some((b) => b.ot > 0)).toBe(true);
});

test('scores, shot mix and minutes look like a modern NBA game over 200 games', () => {
  const bs = sims(200);
  const pts = bs.flatMap((b) => [b.home.pts, b.away.pts]);
  const avg = pts.reduce((a, b) => a + b, 0) / pts.length;
  expect(avg).toBeGreaterThan(105);
  expect(avg).toBeLessThan(122);
  const lines = bs.flatMap((b) => [...b.home.lines, ...b.away.lines]);
  const tot = (k: keyof Stats) => lines.reduce((s, l) => s + l[k], 0);
  expect(tot('tpa') / tot('fga')).toBeGreaterThan(0.35);
  expect(tot('tpa') / tot('fga')).toBeLessThan(0.45);
  expect(tot('fgm') / tot('fga')).toBeGreaterThan(0.43);
  expect(tot('fgm') / tot('fga')).toBeLessThan(0.52);
  const perTeamGame = (k: keyof Stats) => tot(k) / (bs.length * 2);
  expect(perTeamGame('reb')).toBeGreaterThan(38);
  expect(perTeamGame('reb')).toBeLessThan(50);
  expect(perTeamGame('ast')).toBeGreaterThan(20);
  expect(perTeamGame('ast')).toBeLessThan(30);
  expect(perTeamGame('tov')).toBeGreaterThan(10);
  expect(perTeamGame('tov')).toBeLessThan(17);
  expect(perTeamGame('fta')).toBeGreaterThan(16);
  expect(perTeamGame('fta')).toBeLessThan(28);
  // Starters play most; the end of the bench barely plays.
  const mins = (i: number) => bs.reduce((s, b) => s + b.home.lines[i].secs, 0) / bs.length / 60;
  for (let i = 0; i < 5; i++) expect(mins(i)).toBeGreaterThan(26);
  expect(mins(14)).toBeLessThan(6);
});

test('a much better team wins most games, but not all', () => {
  const strong = structuredClone(P.teams[0]);
  for (const p of strong.players) for (const k of Object.keys(p.r) as (keyof Ratings)[]) p.r[k] = Math.min(100, p.r[k] + 15);
  const wins = sims(200, strong, P.teams[1]).filter((b) => winnerId(b) === strong.id).length;
  expect(wins).toBeGreaterThan(140);
  expect(wins).toBeLessThan(200);
});

test('same rng state, same box', () => {
  expect(quickSim(P.teams[2], P.teams[3], makeRng(7))).toEqual(quickSim(P.teams[2], P.teams[3], makeRng(7)));
});

test('a full 1,230-game season sims in under 10 s', () => {
  const t0 = performance.now();
  const rng = makeRng(1);
  for (let i = 0; i < 1230; i++) quickSim(P.teams[i % 30], P.teams[(i % 30 + 1 + (i % 29)) % 30], rng);
  expect(performance.now() - t0).toBeLessThan(10_000);
});

test('the star scores like a star, not like the whole team; rebounds and assists spread out', () => {
  for (const [a, b] of [[0, 1], [16, 17]] as const) {
    const bs = sims(200, P.teams[a], P.teams[b]);
    const per = (i: number, k: 'pts' | 'reb' | 'ast') => bs.reduce((s, x) => s + x.home.lines[i][k], 0) / bs.length;
    const ppg = P.teams[a].players.map((_, i) => per(i, 'pts'));
    expect(Math.max(...ppg)).toBeGreaterThan(18);
    expect(Math.max(...ppg)).toBeLessThan(38);
    expect(Math.max(...P.teams[a].players.map((_, i) => per(i, 'reb')))).toBeLessThan(18);
    expect(Math.max(...P.teams[a].players.map((_, i) => per(i, 'ast')))).toBeLessThan(12);
  }
});
