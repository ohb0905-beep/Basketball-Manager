// SPIKE: placeholder rosters. Names are fictional; edit this file to put in real players.
// Ratings are 0-100.

export type Ratings = {
  three: number;
  mid: number;
  inside: number;
  pass: number;
  reb: number;
  speed: number;
  def: number;
};

export type Position = 'PG' | 'SG' | 'SF' | 'PF' | 'C';

export type PlayerDef = {
  name: string;
  num: number;
  pos: Position;
  heightM: number;
  /** 0 = light .. 1 = dark skin tint. */
  skin: number;
  r: Ratings;
};

export type TeamDef = {
  name: string;
  abbr: string;
  /** Jersey and shorts colour, and the trim colour. */
  color: string;
  trim: string;
  starters: PlayerDef[]; // PG, SG, SF, PF, C order
};

const p = (name: string, num: number, pos: Position, heightM: number, skin: number, r: Ratings): PlayerDef => ({ name, num, pos, heightM, skin, r });

export const HOME: TeamDef = {
  name: 'Golden State',
  abbr: 'GSW',
  color: '#1d428a',
  trim: '#ffc72c',
  starters: [
    p('J. Carter', 3, 'PG', 1.88, 0.3, { three: 90, mid: 82, inside: 70, pass: 85, reb: 40, speed: 85, def: 60 }),
    p('M. Ellis', 11, 'SG', 1.98, 0.7, { three: 82, mid: 78, inside: 66, pass: 62, reb: 45, speed: 78, def: 70 }),
    p('D. Brooks', 22, 'SF', 2.01, 0.8, { three: 70, mid: 80, inside: 80, pass: 70, reb: 60, speed: 74, def: 82 }),
    p('T. Hale', 23, 'PF', 2.03, 0.6, { three: 55, mid: 60, inside: 72, pass: 82, reb: 75, speed: 66, def: 88 }),
    p('K. Moreno', 21, 'C', 2.13, 0.2, { three: 64, mid: 62, inside: 78, pass: 60, reb: 84, speed: 55, def: 72 }),
  ],
};

export const AWAY: TeamDef = {
  name: 'Visitors',
  abbr: 'VIS',
  color: '#f2f2f2',
  trim: '#7a1f3d',
  starters: [
    p('L. Novak', 77, 'PG', 2.01, 0.15, { three: 84, mid: 86, inside: 80, pass: 90, reb: 62, speed: 72, def: 55 }),
    p('A. Reyes', 15, 'SG', 1.96, 0.25, { three: 80, mid: 76, inside: 74, pass: 72, reb: 45, speed: 76, def: 60 }),
    p('R. Okafor', 28, 'SF', 2.03, 0.85, { three: 72, mid: 70, inside: 70, pass: 55, reb: 58, speed: 70, def: 70 }),
    p('G. Wallace', 6, 'PF', 2.06, 0.75, { three: 65, mid: 74, inside: 84, pass: 76, reb: 74, speed: 70, def: 72 }),
    p('B. Duval', 5, 'C', 2.11, 0.9, { three: 30, mid: 52, inside: 82, pass: 50, reb: 86, speed: 58, def: 78 }),
  ],
};
