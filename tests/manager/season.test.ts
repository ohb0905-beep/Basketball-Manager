import { createDefaultPack } from '../../src/manager/defaultPack';
import { quickSim } from '../../src/manager/quicksim';
import { makeRng } from '../../src/manager/rng';
import { advanceDay, advanceToNextUserGame, isOver, newSeason, recordResult, standings, teamById, userGameToday } from '../../src/manager/season';

const P = createDefaultPack(1);
const fresh = (seed = 1) => newSeason(P, P.teams[0].id, seed);

test('advancing every day plays all 1,230 games once and ends the season', () => {
  const s = fresh();
  let n = 0;
  while (!isOver(s)) n += advanceDay(s).length;
  expect(n).toBe(1230);
  expect(Object.keys(s.results)).toHaveLength(1230);
  expect(advanceDay(s)).toEqual([]);
  expect(isOver(s)).toBe(true);
  for (const x of standings(s)) expect(x.w + x.l).toBe(82);
});

test('only the user team keeps full box scores', () => {
  const s = fresh(2);
  for (let i = 0; i < 5; i++) advanceDay(s);
  const done = s.games.filter((g) => s.results[g.id]);
  expect(done.length).toBe(75);
  for (const g of done) {
    const mine = g.homeId === s.userTeamId || g.awayId === s.userTeamId;
    expect(s.results[g.id].box === null).toBe(!mine);
  }
});

test('standings: wins = losses overall, conference lists of 15, sorted, leader 0 GB', () => {
  const s = fresh(3);
  for (let i = 0; i < 20; i++) advanceDay(s);
  const all = standings(s);
  expect(all).toHaveLength(30);
  expect(all.reduce((a, x) => a + x.w, 0)).toBe(all.reduce((a, x) => a + x.l, 0));
  for (const c of ['East', 'West'] as const) {
    const st = standings(s, c);
    expect(st).toHaveLength(15);
    expect(st.every((x) => x.conference === c)).toBe(true);
    for (let i = 1; i < st.length; i++) expect(st[i - 1].pct).toBeGreaterThanOrEqual(st[i].pct);
    expect(st[0].gb).toBe(0);
    for (const x of st) expect(x.gb).toBe((st[0].w - x.w + (x.l - st[0].l)) / 2);
  }
});

test('a recorded (watched) result is kept, counted, and not re-simulated', () => {
  const s = fresh(4);
  const g = userGameToday(s)!;
  expect(g).not.toBeNull();
  const box = quickSim(teamById(s, g.homeId), teamById(s, g.awayId), makeRng(999));
  recordResult(s, g.id, box);
  expect(userGameToday(s)).toBeNull();
  advanceDay(s);
  expect(s.results[g.id].box).toEqual(box);
  expect(s.results[g.id].homePts).toBe(box.home.pts);
  expect(() => recordResult(s, g.id, box)).toThrow();
  expect(() => recordResult(s, 'nope', box)).toThrow();
});

test('season totals add up to team points, games played counted for those who played', () => {
  const s = fresh(5);
  for (let i = 0; i < 5; i++) advanceDay(s);
  const t = teamById(s, s.userTeamId);
  const pf = standings(s).find((x) => x.teamId === t.id)!.pf;
  expect(t.players.reduce((a, p) => a + (s.totals[p.id]?.pts ?? 0), 0)).toBe(pf);
  expect(s.totals[t.players[0].id].gp).toBe(5);
  expect(s.totals[t.players[14].id]?.gp ?? 0).toBe(0);
});

test('same seed, same season', () => {
  const a = fresh(6);
  const b = fresh(6);
  for (let i = 0; i < 3; i++) {
    advanceDay(a);
    advanceDay(b);
  }
  expect(b).toEqual(a);
});

test('advanceToNextUserGame stops on the next day the user team plays, and at the end', () => {
  const s = fresh(7);
  const g = userGameToday(s)!;
  advanceDay(s); // play today
  const played = advanceToNextUserGame(s);
  expect(userGameToday(s)).not.toBeNull();
  expect(played.every((x) => x.homeId !== s.userTeamId && x.awayId !== s.userTeamId)).toBe(true);
  expect(g).not.toBeNull();
  while (!isOver(s)) advanceDay(s);
  expect(advanceToNextUserGame(s)).toEqual([]);
});

test('games behind is never negative, even after a watched game before the day ends', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = fresh(seed);
    advanceDay(s);
    const g = userGameToday(s)!;
    recordResult(s, g.id, quickSim(teamById(s, g.homeId), teamById(s, g.awayId), makeRng(seed)));
    for (const x of standings(s)) expect(x.gb).toBeGreaterThanOrEqual(0);
    expect(Math.min(...standings(s).map((x) => x.gb))).toBe(0);
  }
});
