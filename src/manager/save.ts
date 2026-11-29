// One save slot. The season state is plain JSON; loading checks it and gives null for
// anything missing, broken or from another version, so the hub can start over.
import { validatePack } from './pack';
import type { SeasonState } from './season';

export type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

export const SAVE_KEY = 'bm.save.v1';

/** Forget the saved season (an empty value loads as null). */
export function clearSeason(store: Store): boolean {
  try {
    store.setItem(SAVE_KEY, '');
    return true;
  } catch {
    return false;
  }
}

/** Returns false when the store refuses (private mode, quota). */
export function saveSeason(store: Store, s: SeasonState): boolean {
  try {
    store.setItem(SAVE_KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function loadSeason(store: Store): SeasonState | null {
  let raw: unknown;
  try {
    const text = store.getItem(SAVE_KEY);
    if (!text) return null;
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(raw) || raw.version !== 1) return null;
  if (!Array.isArray(raw.games) || !isObj(raw.results) || !isObj(raw.totals)) return null;
  if (!Number.isInteger(raw.day) || typeof raw.rngState !== 'number' || typeof raw.userTeamId !== 'string') return null;
  const v = validatePack(raw.pack);
  if (!v.ok) return null;
  const ids = new Set(v.pack.teams.map((t) => t.id));
  if (!ids.has(raw.userTeamId)) return null;
  // Every game must name real teams, and every result and total must be an object.
  for (const g of raw.games as unknown[]) {
    if (!isObj(g) || typeof g.id !== 'string' || !Number.isInteger(g.day)) return null;
    if (typeof g.homeId !== 'string' || typeof g.awayId !== 'string' || !ids.has(g.homeId) || !ids.has(g.awayId)) return null;
  }
  for (const r of Object.values(raw.results)) if (!isObj(r) || typeof r.homePts !== 'number' || typeof r.awayPts !== 'number') return null;
  for (const t of Object.values(raw.totals)) if (!isObj(t) || typeof t.gp !== 'number') return null;
  return raw as unknown as SeasonState;
}
