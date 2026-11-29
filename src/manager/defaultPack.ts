// The fictional league that ships with the game. Each team stands in for a real club:
// same home city, conference and colour family, but its own nickname, abbreviation and
// players. Never put real nicknames, player names or logos here; those only come in
// through a league pack the player loads themselves.
import type { Position, Ratings } from '../match/roster';
import type { Conference, LeaguePack, PackPlayer, PackTeam } from './pack';
import { RATING_KEYS, overall } from './pack';
import { makeRng, pick, randInt, randNorm, type Rng } from './rng';

type Frame = { city: string; name: string; abbr: string; conference: Conference; color: string; trim: string };
const f = (city: string, name: string, abbr: string, conference: Conference, color: string, trim: string): Frame => ({ city, name, abbr, conference, color, trim });

/** The 30 teams. Fixed (not seeded) so a team is the same in every new save. */
export const TEAM_FRAMES: readonly Frame[] = [
  f('Boston', 'Clovers', 'BCL', 'East', '#0b6e3a', '#f4f1e6'),
  f('Brooklyn', 'Bridges', 'BKB', 'East', '#1a1a1a', '#e8e8e8'),
  f('New York', 'Knights', 'NYN', 'East', '#1e5bb8', '#f37a21'),
  f('Philadelphia', 'Liberty', 'PHL', 'East', '#1453a8', '#d7263d'),
  f('Toronto', 'Talons', 'TOT', 'East', '#c8102e', '#222222'),
  f('Chicago', 'Stampede', 'CHS', 'East', '#c60c30', '#111111'),
  f('Cleveland', 'Forge', 'CLF', 'East', '#7a1f3d', '#e3a72f'),
  f('Detroit', 'Motors', 'DTM', 'East', '#d01f3c', '#1a4b9c'),
  f('Indiana', 'Racers', 'INR', 'East', '#0f2a55', '#f6b81a'),
  f('Milwaukee', 'Stags', 'MWS', 'East', '#13472d', '#eadfc2'),
  f('Atlanta', 'Firebirds', 'ATF', 'East', '#d1263b', '#c8d62b'),
  f('Charlotte', 'Stingers', 'CHT', 'East', '#14808c', '#3b2a7a'),
  f('Miami', 'Blaze', 'MIB', 'East', '#a3122a', '#f5a300'),
  f('Orlando', 'Comets', 'ORC', 'East', '#0a6ac0', '#b8c4cc'),
  f('Washington', 'Federals', 'WAF', 'East', '#0b2a5b', '#d22f3c'),
  f('San Francisco', 'Sentinels', 'SFS', 'West', '#1b4a9a', '#f9c23c'),
  f('Los Angeles', 'Monarchs', 'LAM', 'West', '#56298a', '#f2b632'),
  f('Los Angeles', 'Surf', 'LAS', 'West', '#1662c4', '#d3202f'),
  f('Phoenix', 'Scorch', 'PHS', 'West', '#2a1a63', '#ec6d1c'),
  f('Sacramento', 'Crowns', 'SCR', 'West', '#5a2d82', '#9ea2a3'),
  f('Denver', 'Peaks', 'DEP', 'West', '#0e2240', '#f2b33d'),
  f('Utah', 'Summit', 'UTS', 'West', '#2b2340', '#f5d130'),
  f('Portland', 'Pioneers', 'POP', 'West', '#c8102e', '#101010'),
  f('Oklahoma City', 'Storm', 'OKS', 'West', '#0a74c9', '#ef6b2d'),
  f('Minnesota', 'Howlers', 'MNH', 'West', '#0f2346', '#5fa53d'),
  f('Dallas', 'Stallions', 'DAS', 'West', '#0060b6', '#b8c2cc'),
  f('Houston', 'Orbit', 'HOO', 'West', '#c8102e', '#b9bcbf'),
  f('San Antonio', 'Lone Stars', 'SAL', 'West', '#141414', '#c4ced4'),
  f('Memphis', 'Kodiaks', 'MEK', 'West', '#13284c', '#6d8fbd'),
  f('New Orleans', 'Herons', 'NOH', 'West', '#0c2447', '#b5965b'),
];

const FIRST = ['Adrian', 'Andre', 'Bastien', 'Bram', 'Caleb', 'Cyrus', 'Dario', 'Desmond', 'Elias', 'Emeka', 'Fabian', 'Gideon', 'Hollis', 'Idris', 'Ilan', 'Jalen', 'Joaquin', 'Kaden', 'Kofi', 'Lazar', 'Linus', 'Malik', 'Marek', 'Nico', 'Oren', 'Quincy', 'Rafael', 'Rashad', 'Silas', 'Soren', 'Tariq', 'Teo', 'Tobias', 'Ulrich', 'Vance', 'Wendell', 'Xavier', 'Yannick', 'Zane', 'Ezra', 'Darnell', 'Mateo', 'Luka', 'Omari', 'Pascal', 'Reggie', 'Terrence', 'Isaiah', 'Callum', 'Dmitri'];
const LAST = ['Abernathy', 'Achebe', 'Albrecht', 'Arceneaux', 'Baptiste', 'Barrow', 'Bellweather', 'Brandt', 'Castellanos', 'Cobb', 'Dalrymple', 'Delacroix', 'Draper', 'Eastman', 'Ekwueme', 'Fairbanks', 'Falk', 'Galloway', 'Haddix', 'Halvorsen', 'Ibarra', 'Jankovic', 'Kaminski', 'Kettering', 'Lacroix', 'Lindqvist', 'Mabry', 'Marchetti', 'Nwosu', 'Oakes', 'Ostrowski', 'Pendergast', 'Quarles', 'Radford', 'Renaud', 'Saldana', 'Stroud', 'Tavares', 'Thorne', 'Underhill', 'Valcourt', 'Varga', 'Whitlock', 'Winslow', 'Yeboah', 'Zielinski', 'Okonkwo', 'Brannigan', 'Coltrane', 'Mbatha', 'Sorensen', 'Fontaine', 'Gutierrez', 'Holloway', 'Ivers', 'Lockhart', 'Moreau', 'Petrakis', 'Rasmussen', 'Strickland'];

/** Height range (m) and rating lean by position (added to the player's level). */
const POS: Record<Position, { h: [number, number]; lean: Ratings }> = {
  PG: { h: [1.83, 1.93], lean: { three: 6, mid: 4, inside: -6, pass: 12, reb: -16, speed: 10, def: -4 } },
  SG: { h: [1.91, 1.99], lean: { three: 9, mid: 5, inside: -3, pass: 1, reb: -11, speed: 6, def: -2 } },
  SF: { h: [1.98, 2.06], lean: { three: 2, mid: 3, inside: 2, pass: -2, reb: -2, speed: 2, def: 3 } },
  PF: { h: [2.03, 2.1], lean: { three: -6, mid: -2, inside: 7, pass: -6, reb: 9, speed: -4, def: 5 } },
  C: { h: [2.08, 2.18], lean: { three: -16, mid: -8, inside: 12, pass: -9, reb: 16, speed: -10, def: 8 } },
};
const ORDER: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
/** Bench positions in rotation order (two per spot, guards first). */
const BENCH: Position[] = ['PG', 'SF', 'C', 'SG', 'PF', 'PG', 'SG', 'SF', 'PF', 'C'];
/** Level of each roster spot before the team's offset (starters, then bench in order). */
const SPOT_LEVEL = [76, 75, 74, 73, 73, 70, 69, 68, 67, 66, 62, 61, 60, 59, 58];

const clamp = (v: number) => Math.max(25, Math.min(99, Math.round(v)));

function makePlayer(rng: Rng, id: string, pos: Position, level: number, num: number, used: Set<string>): PackPlayer {
  let name: string;
  do name = `${pick(rng, FIRST)} ${pick(rng, LAST)}`;
  while (used.has(name));
  used.add(name);
  const { h, lean } = POS[pos];
  const r = Object.fromEntries(RATING_KEYS.map((k) => [k, clamp(level + lean[k] + randNorm(rng) * 6)])) as Ratings;
  return {
    id,
    name,
    num,
    pos,
    heightM: Math.round((h[0] + rng.next() * (h[1] - h[0])) * 100) / 100,
    age: randInt(rng, 20, 34),
    skin: Math.round(rng.next() * 100) / 100,
    r,
  };
}

/** Raise every rating until the player's overall reaches `target`. */
function lift(p: PackPlayer, target: number) {
  for (let i = 0; i < 40 && overall(p) < target; i++) for (const k of RATING_KEYS) p.r[k] = clamp(p.r[k] + 1);
}

export function createDefaultPack(seed: number): LeaguePack {
  const rng = makeRng(seed);
  const used = new Set<string>();
  const teams: PackTeam[] = TEAM_FRAMES.map((fr) => {
    const id = fr.abbr.toLowerCase();
    const offset = randNorm(rng) * 2.5;
    const nums = new Set<number>();
    const num = () => {
      let n: number;
      do n = randInt(rng, 0, 55);
      while (nums.has(n));
      nums.add(n);
      return n;
    };
    const players = [...ORDER, ...BENCH].map((pos, i) => makePlayer(rng, `${id}-${i + 1}`, pos, SPOT_LEVEL[i] + offset, num(), used));
    // One or two stars among the starters.
    const stars = rng.next() < 0.4 ? 2 : 1;
    const order = [0, 1, 2, 3, 4];
    for (let i = order.length - 1; i > 0; i--) {
      const j = randInt(rng, 0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    lift(players[order[0]], 86 + randInt(rng, 0, 5));
    if (stars === 2) lift(players[order[1]], 82 + randInt(rng, 0, 3));
    return { id, city: fr.city, name: fr.name, abbr: fr.abbr, color: fr.color, trim: fr.trim, conference: fr.conference, logo: null, arenaId: null, players };
  });
  return { format: 1, id: 'default', name: '기본 리그 (가상)', gamesPerTeam: 82, teams };
}
