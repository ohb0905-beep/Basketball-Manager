// Season schedule: every team plays once a day ("round"), built from round-robin cycles.
// Full cycles alternate home and away, so each pair meets home and away equally; a
// partial last cycle is picked at random and its home sides keep every team near half.
import { randInt, type Rng } from './rng';

export type Game = { id: string; day: number; homeId: string; awayId: string };

type Pair = [number, number];

/** Circle method: n-1 rounds in which every team plays exactly once. */
function roundRobin(n: number): Pair[][] {
  const ring = Array.from({ length: n }, (_, i) => i);
  const rounds: Pair[][] = [];
  for (let r = 0; r < n - 1; r++) {
    const round: Pair[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = ring[i];
      const b = ring[n - 1 - i];
      round.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(round);
    ring.splice(1, 0, ring.pop()!);
  }
  return rounds;
}

function shuffle<T>(rng: Rng, xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}

export function makeSchedule(teamIds: string[], gamesPerTeam: number, rng: Rng): Game[] {
  const n = teamIds.length;
  if (n < 2 || n % 2 !== 0) throw new Error(`team count must be even (got ${n})`);
  if (!Number.isInteger(gamesPerTeam) || gamesPerTeam < 2 || gamesPerTeam % 2 !== 0) throw new Error(`gamesPerTeam must be even (got ${gamesPerTeam})`);
  const base = roundRobin(n);
  const rounds: Pair[][] = [];
  // Mirrored pairs of full cycles; an odd last cycle is balanced like the partial one.
  const full = Math.floor(gamesPerTeam / (n - 1));
  const mirrored = full - (full % 2);
  for (let c = 0; c < mirrored; c++) rounds.push(...shuffle(rng, base.map((r) => r.map(([a, b]) => (c % 2 === 0 ? [a, b] : [b, a]) as Pair))));
  const rest = gamesPerTeam - mirrored * (n - 1);
  if (rest > 0) {
    const picked = full % 2 ? [...shuffle(rng, [...base]), ...shuffle(rng, [...base]).slice(0, rest - (n - 1))] : shuffle(rng, [...base]).slice(0, rest);
    const home = new Array<number>(n).fill(0);
    const played = new Array<number>(n).fill(0);
    for (const round of picked) {
      rounds.push(
        round.map(([a, b]) => {
          // Home goes to whoever is further below half of their extra games so far.
          const need = (t: number) => home[t] - played[t] / 2;
          const aHome = need(a) < need(b) || (need(a) === need(b) && rng.next() < 0.5);
          const pair: Pair = aHome ? [a, b] : [b, a];
          home[pair[0]]++;
          played[a]++;
          played[b]++;
          return pair;
        }),
      );
    }
  }
  return rounds.flatMap((round, day) =>
    round.map(([h, a]) => ({ id: `g${day}-${teamIds[h]}-${teamIds[a]}`, day, homeId: teamIds[h], awayId: teamIds[a] })),
  );
}
