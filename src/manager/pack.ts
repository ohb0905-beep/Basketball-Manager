// A league pack: every team, player, logo and arena the manager mode knows about comes
// from one of these JSON files. The public build ships a fictional default pack; other
// packs are loaded by the player on their own machine.
import type { PlayerDef, Position, Ratings, TeamDef } from '../match/roster';

export type Conference = 'East' | 'West';

export type PackPlayer = {
  id: string;
  name: string;
  num: number;
  pos: Position;
  heightM: number;
  age: number;
  /** 0 = light .. 1 = dark skin tint. */
  skin: number;
  r: Ratings;
};

export type PackTeam = {
  id: string;
  city: string;
  name: string;
  abbr: string;
  color: string;
  trim: string;
  conference: Conference;
  /** Path or URL of the team logo, or null (an abbreviation badge is drawn instead). */
  logo: string | null;
  /** Arena to load for home games, or null (the default arena). */
  arenaId: string | null;
  /** Starters PG, SG, SF, PF, C first, then the bench in rotation order. */
  players: PackPlayer[];
};

export type LeaguePack = {
  format: 1;
  id: string;
  name: string;
  gamesPerTeam: number;
  teams: PackTeam[];
};

export const RATING_KEYS = ['three', 'mid', 'inside', 'pass', 'reb', 'speed', 'def'] as const satisfies readonly (keyof Ratings)[];
const POSITIONS: readonly Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

export const overall = (p: { r: Ratings }) => Math.round(RATING_KEYS.reduce((s, k) => s + p.r[k], 0) / RATING_KEYS.length);

export const teamLabel = (t: PackTeam) => `${t.city} ${t.name}`;

/** The team in the shape the match engine takes (players keep their pack order). */
export function teamDef(t: PackTeam): TeamDef & { id: string } {
  const def = (p: PackPlayer): PlayerDef => ({ name: p.name, num: p.num, pos: p.pos, heightM: p.heightM, skin: p.skin, r: { ...p.r } });
  return {
    id: t.id,
    name: teamLabel(t),
    abbr: t.abbr,
    color: t.color,
    trim: t.trim,
    starters: t.players.slice(0, 5).map(def),
    bench: t.players.slice(5).map(def),
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const isNum = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;

/** Checks a pack read from a file. Never throws; errors are in Korean for the player. */
export function validatePack(raw: unknown): { ok: true; pack: LeaguePack } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  if (!isObj(raw)) return { ok: false, errors: ['리그 팩 파일이 올바른 JSON 객체가 아니에요'] };
  if (raw.format !== 1) errors.push(`지원하지 않는 팩 형식이에요 (format: ${String(raw.format)})`);
  if (!isStr(raw.id)) errors.push('팩 id가 없어요');
  if (!isStr(raw.name)) errors.push('팩 이름이 없어요');
  const g = raw.gamesPerTeam;
  if (!Number.isInteger(g) || (g as number) < 2) errors.push('gamesPerTeam이 2 이상의 정수가 아니에요');
  else if ((g as number) % 2 !== 0) errors.push('gamesPerTeam이 짝수가 아니에요');
  else if ((g as number) > 200) errors.push('gamesPerTeam이 너무 커요 (최대 200)');
  if (!Array.isArray(raw.teams) || raw.teams.length < 2) {
    errors.push('팀이 2개 이상 있어야 해요');
    return { ok: false, errors };
  }
  if (raw.teams.length % 2 !== 0) errors.push(`팀 수가 짝수여야 해요 (지금 ${raw.teams.length}개)`);
  const teamIds = new Set<string>();
  const abbrs = new Set<string>();
  const playerIds = new Set<string>();
  raw.teams.forEach((t: unknown, i: number) => {
    if (!isObj(t)) {
      errors.push(`팀 ${i + 1}: 올바른 객체가 아니에요`);
      return;
    }
    const who = `팀 ${i + 1}(${isStr(t.abbr) ? t.abbr : '?'})`;
    for (const k of ['id', 'city', 'name', 'abbr', 'color', 'trim'] as const) if (!isStr(t[k])) errors.push(`${who}: ${k}가 없어요`);
    for (const k of ['color', 'trim'] as const) if (isStr(t[k]) && !/^#[0-9a-f]{3,8}$/i.test(t[k] as string)) errors.push(`${who}: ${k}는 #RRGGBB 형식의 색이어야 해요`);
    if (t.conference !== 'East' && t.conference !== 'West') errors.push(`${who}: conference는 East 또는 West여야 해요`);
    if (t.logo !== null && !isStr(t.logo)) errors.push(`${who}: logo는 경로 문자열이나 null이어야 해요`);
    if (t.arenaId !== null && !isStr(t.arenaId)) errors.push(`${who}: arenaId는 문자열이나 null이어야 해요`);
    if (isStr(t.id)) {
      if (teamIds.has(t.id)) errors.push(`팀 id 중복: ${t.id}`);
      teamIds.add(t.id);
    }
    if (isStr(t.abbr)) {
      if (abbrs.has(t.abbr)) errors.push(`팀 약어 중복: ${t.abbr}`);
      abbrs.add(t.abbr);
    }
    if (!Array.isArray(t.players)) {
      errors.push(`${who}: 선수 목록이 없어요`);
      return;
    }
    if (t.players.length < 5) errors.push(`${who}: 선수가 5명보다 적어요`);
    t.players.forEach((p: unknown, j: number) => {
      const pw = `${who} 선수 ${j + 1}`;
      if (!isObj(p)) {
        errors.push(`${pw}: 올바른 객체가 아니에요`);
        return;
      }
      if (!isStr(p.id)) errors.push(`${pw}: id가 없어요`);
      else {
        if (playerIds.has(p.id)) errors.push(`선수 id 중복: ${p.id}`);
        playerIds.add(p.id);
      }
      if (!isStr(p.name)) errors.push(`${pw}: 이름이 없어요`);
      if (!isNum(p.num, 0, 99)) errors.push(`${pw}: 등번호는 0~99여야 해요`);
      if (!POSITIONS.includes(p.pos as Position)) errors.push(`${pw}: 포지션은 PG, SG, SF, PF, C 중 하나여야 해요`);
      if (!isNum(p.heightM, 1.5, 2.5)) errors.push(`${pw}: 키(heightM)는 1.5~2.5m여야 해요`);
      if (!isNum(p.age, 15, 50)) errors.push(`${pw}: 나이가 올바르지 않아요`);
      if (!isNum(p.skin, 0, 1)) errors.push(`${pw}: skin은 0~1이어야 해요`);
      if (!isObj(p.r) || !RATING_KEYS.every((k) => isNum((p.r as Record<string, unknown>)[k], 0, 100)))
        errors.push(`${pw}: 능력치 7개(${RATING_KEYS.join(', ')})가 모두 0~100이어야 해요`);
    });
  });
  return errors.length ? { ok: false, errors } : { ok: true, pack: raw as LeaguePack };
}
