import { Match } from '../../src/match/engine';
import { createDefaultPack } from '../../src/manager/defaultPack';
import { boxFromMatch, linkSeasonGame, matchTeamsFor } from '../../src/manager/fromMatch';
import { teamDef } from '../../src/manager/pack';
import { loadSeason, saveSeason, type Store } from '../../src/manager/save';
import { advanceDay, newSeason, userGameToday } from '../../src/manager/season';
import { simpleBall } from '../helpers/simpleBall';

const P = createDefaultPack(1);
const mem = (): Store => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const play = (m: Match) => {
  for (let i = 0; i < 120 * 60 * 15 && m.phase !== 'final'; i++) m.step(1 / 120);
  expect(m.phase).toBe('final');
};

test('boxFromMatch: team points equal the match score and every player has a line', () => {
  const [h, a] = P.teams;
  const m = new Match(teamDef(h), teamDef(a), simpleBall(), { quarterSec: 60, seed: 3 });
  play(m);
  const b = boxFromMatch(m, h, a);
  expect(b.home.pts).toBe(m.score[0]);
  expect(b.away.pts).toBe(m.score[1]);
  expect(b.home.lines.map((l) => l.playerId)).toEqual(h.players.map((p) => p.id));
  expect(b.home.lines.reduce((s, l) => s + l.pts, 0)).toBe(m.score[0]);
  expect(b.ot).toBe(Math.max(0, m.quarter - 4));
});

test('matchTeamsFor refuses unknown or finished games', () => {
  const s = newSeason(P, P.teams[0].id, 1);
  const g = userGameToday(s)!;
  expect(matchTeamsFor(s, g.id)!.home.id).toBe(g.homeId);
  expect(matchTeamsFor(s, 'nope')).toBeNull();
  advanceDay(s);
  expect(matchTeamsFor(s, g.id)).toBeNull();
});

test('linkSeasonGame: watch, finish once, result saved; leaving early saves nothing', () => {
  const st = mem();
  const s = newSeason(P, P.teams[0].id, 2);
  saveSeason(st, s);
  const g = userGameToday(s)!;
  expect(linkSeasonGame(st, null)).toBeNull();
  expect(linkSeasonGame(st, 'nope')).toBeNull();

  // Left before the end: nothing is recorded.
  const early = linkSeasonGame(st, g.id)!;
  expect(early.home.name).toContain(P.teams.find((t) => t.id === g.homeId)!.city);
  expect(loadSeason(st)!.results[g.id]).toBeUndefined();

  const link = linkSeasonGame(st, g.id)!;
  const m = new Match(link.home, link.away, simpleBall(), { quarterSec: 60, seed: 4 });
  play(m);
  expect(link.finish(m)).toBe(true);
  expect(link.finish(m)).toBe(false); // only once
  const after = loadSeason(st)!;
  expect(after.results[g.id].homePts).toBe(m.score[0]);
  expect(after.results[g.id].box).not.toBeNull();
  expect(linkSeasonGame(st, g.id)).toBeNull(); // already played
});
