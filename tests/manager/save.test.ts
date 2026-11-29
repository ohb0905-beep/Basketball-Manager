import { createDefaultPack } from '../../src/manager/defaultPack';
import { SAVE_KEY, clearSeason, loadSeason, saveSeason, type Store } from '../../src/manager/save';
import { advanceDay, isOver, newSeason } from '../../src/manager/season';

const mem = (): Store => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const P = createDefaultPack(1);

test('round trip keeps the season exactly', () => {
  const st = mem();
  const s = newSeason(P, P.teams[0].id, 5);
  advanceDay(s);
  advanceDay(s);
  saveSeason(st, s);
  expect(loadSeason(st)).toEqual(s);
});

test('loading then advancing equals advancing without saving', () => {
  const a = newSeason(P, P.teams[0].id, 6);
  advanceDay(a);
  const st = mem();
  saveSeason(st, a);
  const b = loadSeason(st)!;
  advanceDay(a);
  advanceDay(b);
  expect(b).toEqual(a);
});

test('a finished season fits in 1.5 MB', () => {
  const s = newSeason(P, P.teams[0].id, 7);
  while (!isOver(s)) advanceDay(s);
  const st = mem();
  saveSeason(st, s);
  expect(st.getItem(SAVE_KEY)!.length).toBeLessThan(1.5e6);
  expect(loadSeason(st)).toEqual(s);
});

test('missing, broken or old saves load as null', () => {
  const st = mem();
  expect(loadSeason(st)).toBeNull();
  const s = newSeason(P, P.teams[0].id, 8);
  const badPack = { ...structuredClone(s), pack: { ...s.pack, teams: [] } };
  const badTeam = { ...structuredClone(s), userTeamId: 'nobody' };
  const badGame = structuredClone(s);
  badGame.games[3].homeId = 'zzz';
  const badResult = { ...structuredClone(s), results: { x: 5 } };
  for (const v of ['{not json', 'null', JSON.stringify({ version: 0 }), JSON.stringify({ version: 1 }), JSON.stringify(badPack), JSON.stringify(badTeam), JSON.stringify(badGame), JSON.stringify(badResult)]) {
    st.setItem(SAVE_KEY, v);
    expect(loadSeason(st)).toBeNull();
  }
});

test('a store that throws (private mode, full quota) does not crash', () => {
  const broken: Store = {
    getItem: () => {
      throw new Error('denied');
    },
    setItem: () => {
      throw new Error('quota');
    },
  };
  expect(loadSeason(broken)).toBeNull();
  expect(saveSeason(broken, newSeason(P, P.teams[0].id, 1))).toBe(false);
});

test('clearSeason forgets the save', () => {
  const st = mem();
  saveSeason(st, newSeason(P, P.teams[0].id, 1));
  expect(loadSeason(st)).not.toBeNull();
  expect(clearSeason(st)).toBe(true);
  expect(loadSeason(st)).toBeNull();
});
