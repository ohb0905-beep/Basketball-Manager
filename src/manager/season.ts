// A season in progress: the pack it was started from, the schedule, results so far,
// season totals per player and the random state. Everything here is plain JSON so the
// whole state can be saved as it is.
import { emptyLine, type BoxScore, type PlayerLine } from './box';
import type { Conference, LeaguePack, PackTeam } from './pack';
import { quickSim } from './quicksim';
import { makeRng, restoreRng } from './rng';
import { makeSchedule, type Game } from './schedule';

export type GameResult = { homePts: number; awayPts: number; ot: number; box: BoxScore | null };
export type SeasonLine = PlayerLine & { gp: number };
export type Totals = Record<string, SeasonLine>;

export type SeasonState = {
  version: 1;
  pack: LeaguePack;
  userTeamId: string;
  games: Game[];
  results: Record<string, GameResult>;
  totals: Totals;
  day: number;
  rngState: number;
};

export type Standing = { teamId: string; conference: Conference; w: number; l: number; pct: number; gb: number; pf: number; pa: number };

export function newSeason(pack: LeaguePack, userTeamId: string, seed: number): SeasonState {
  if (!pack.teams.some((t) => t.id === userTeamId)) throw new Error(`unknown team ${userTeamId}`);
  const rng = makeRng(seed);
  const games = makeSchedule(
    pack.teams.map((t) => t.id),
    pack.gamesPerTeam,
    rng,
  );
  return { version: 1, pack, userTeamId, games, results: {}, totals: {}, day: 0, rngState: rng.state() };
}

export function teamById(s: SeasonState, id: string): PackTeam {
  const t = s.pack.teams.find((x) => x.id === id);
  if (!t) throw new Error(`unknown team ${id}`);
  return t;
}

const lastDay = (s: SeasonState) => (s.games.length ? s.games[s.games.length - 1].day : -1);
export const isOver = (s: SeasonState) => s.day > lastDay(s);
export const isUserGame = (s: SeasonState, g: Game) => g.homeId === s.userTeamId || g.awayId === s.userTeamId;
export const gamesOn = (s: SeasonState, day: number) => s.games.filter((g) => g.day === day);

export function userGameToday(s: SeasonState): Game | null {
  return gamesOn(s, s.day).find((g) => isUserGame(s, g) && !s.results[g.id]) ?? null;
}

const STAT_KEYS = ['secs', 'pts', 'reb', 'ast', 'fgm', 'fga', 'tpm', 'tpa', 'stl', 'tov', 'ftm', 'fta', 'pf'] as const;

function addTotals(s: SeasonState, box: BoxScore) {
  for (const l of [...box.home.lines, ...box.away.lines]) {
    if (l.secs <= 0) continue;
    const t = (s.totals[l.playerId] ??= { ...emptyLine(l.playerId), gp: 0 });
    t.gp++;
    for (const k of STAT_KEYS) t[k] += l[k];
  }
}

export function recordResult(s: SeasonState, gameId: string, box: BoxScore): void {
  const g = s.games.find((x) => x.id === gameId);
  if (!g) throw new Error(`unknown game ${gameId}`);
  if (s.results[gameId]) throw new Error(`game ${gameId} already has a result`);
  if (box.home.teamId !== g.homeId || box.away.teamId !== g.awayId) throw new Error(`box score teams do not match game ${gameId}`);
  s.results[gameId] = { homePts: box.home.pts, awayPts: box.away.pts, ot: box.ot, box: isUserGame(s, g) ? box : null };
  addTotals(s, box);
}

/** Plays every game left today (the user's too, if not watched) and moves to the next day. */
export function advanceDay(s: SeasonState): Game[] {
  if (isOver(s)) return [];
  const rng = restoreRng(s.rngState);
  const played = gamesOn(s, s.day).filter((g) => !s.results[g.id]);
  for (const g of played) recordResult(s, g.id, quickSim(teamById(s, g.homeId), teamById(s, g.awayId), rng));
  s.rngState = rng.state();
  s.day++;
  return played;
}

export function standings(s: SeasonState, conference?: Conference): Standing[] {
  const rows = new Map<string, Standing>();
  for (const t of s.pack.teams)
    if (!conference || t.conference === conference) rows.set(t.id, { teamId: t.id, conference: t.conference, w: 0, l: 0, pct: 0, gb: 0, pf: 0, pa: 0 });
  for (const g of s.games) {
    const r = s.results[g.id];
    if (!r) continue;
    const h = rows.get(g.homeId);
    const a = rows.get(g.awayId);
    const homeWon = r.homePts > r.awayPts;
    if (h) {
      h.pf += r.homePts;
      h.pa += r.awayPts;
      if (homeWon) h.w++;
      else h.l++;
    }
    if (a) {
      a.pf += r.awayPts;
      a.pa += r.homePts;
      if (homeWon) a.l++;
      else a.w++;
    }
  }
  const list = [...rows.values()];
  for (const x of list) x.pct = x.w + x.l ? x.w / (x.w + x.l) : 0;
  list.sort((a, b) => b.pct - a.pct || b.pf - b.pa - (a.pf - a.pa) || a.teamId.localeCompare(b.teamId));
  // Games behind the team with the best win-loss margin (never negative, even when an
  // unbeaten team with fewer games sorts above it on point difference).
  const best = list.reduce((m, x) => Math.max(m, x.w - x.l), -Infinity);
  for (const x of list) x.gb = (best - (x.w - x.l)) / 2;
  return list;
}

/** Plays day after day until the user team has a game today (not played) or the season ends. */
export function advanceToNextUserGame(s: SeasonState): Game[] {
  const played: Game[] = [];
  while (!isOver(s) && !userGameToday(s)) played.push(...advanceDay(s));
  return played;
}
