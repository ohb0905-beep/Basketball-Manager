import type { Stats } from '../match/engine';

export type PlayerLine = Stats & { playerId: string; secs: number };
export type TeamBox = { teamId: string; pts: number; lines: PlayerLine[] };
export type BoxScore = { home: TeamBox; away: TeamBox; ot: number };

export const emptyLine = (playerId: string): PlayerLine => ({
  playerId,
  secs: 0,
  pts: 0,
  reb: 0,
  ast: 0,
  fgm: 0,
  fga: 0,
  tpm: 0,
  tpa: 0,
  stl: 0,
  tov: 0,
  ftm: 0,
  fta: 0,
  pf: 0,
});

export const winnerId = (b: BoxScore) => (b.home.pts > b.away.pts ? b.home.teamId : b.away.teamId);
