// The bridge between a season and the 3D match view: which teams a season game needs,
// and the box score of a finished Match in the season's format.
import type { Match } from '../match/engine';
import type { TeamDef } from '../match/roster';
import { emptyLine, type BoxScore, type TeamBox } from './box';
import { teamDef, type PackTeam } from './pack';
import { loadSeason, saveSeason, type Store } from './save';
import { recordResult, teamById, type SeasonState } from './season';

export function boxFromMatch(m: Match, home: PackTeam, away: PackTeam): BoxScore {
  const side = (team: 0 | 1, t: PackTeam): TeamBox => {
    const defs = m.roster(team);
    const lines = t.players.map((p, i) => {
      const st = m.state(defs[i]);
      return { ...emptyLine(p.id), ...st.stats, playerId: p.id, secs: Math.round(st.secs) };
    });
    return { teamId: t.id, pts: m.score[team], lines };
  };
  return { home: side(0, home), away: side(1, away), ot: Math.max(0, m.quarter - 4) };
}

export function matchTeamsFor(s: SeasonState, gameId: string): { home: PackTeam; away: PackTeam } | null {
  const g = s.games.find((x) => x.id === gameId);
  if (!g || s.results[gameId]) return null;
  return { home: teamById(s, g.homeId), away: teamById(s, g.awayId) };
}

export type SeasonLink = {
  gameId: string;
  home: TeamDef;
  away: TeamDef;
  /** Record the finished match in the saved season. True the first time only. */
  finish(m: Match): boolean;
};

/** For match.html?game=<id>: the two teams of an unplayed season game, or null. */
export function linkSeasonGame(store: Store, gameId: string | null): SeasonLink | null {
  if (!gameId) return null;
  const s = loadSeason(store);
  const teams = s && matchTeamsFor(s, gameId);
  if (!teams) return null;
  let done = false;
  return {
    gameId,
    home: teamDef(teams.home),
    away: teamDef(teams.away),
    finish(m) {
      if (done || m.phase !== 'final') return false;
      // Read the save again: it is the newest copy (the hub may have saved since).
      const now = loadSeason(store);
      if (!now || now.results[gameId]) return false;
      recordResult(now, gameId, boxFromMatch(m, teams.home, teams.away));
      done = saveSeason(store, now);
      return done;
    },
  };
}
