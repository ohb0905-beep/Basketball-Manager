// Fast, ratings-based game simulation for every game the manager does not watch.
// Possession by possession: turnover or shot (three / mid-range / rim), shooting fouls and
// free throws, offensive rebounds, assists. Minutes follow a rotation built from each
// player's spot on the roster. Tuning lives in QS only.
import type { PackPlayer, PackTeam } from './pack';
import { emptyLine, type BoxScore, type PlayerLine, type TeamBox } from './box';
import type { Rng } from './rng';

export const QS = {
  /** Seconds a possession takes: base + uniform spread. */
  possBase: 8.6,
  possSpread: 12,
  /** After an offensive rebound. */
  putbackSec: 5,
  turnover: 0.128,
  /** Share of turnovers that are steals. */
  stealShare: 0.55,
  /** Non-shooting defensive foul per possession. */
  nonShootFoul: 0.1,
  /** Team fouls in a period after which every defensive foul gives two shots. */
  bonusAt: 5,
  /** Base shot-type weights, then exp((rating - 70) / typeSpread). */
  wThree: 0.37,
  wMid: 0.14,
  wRim: 0.49,
  typeSpread: 11,
  /** Make chance: base + (shooter - 75) * k - (defence - 70) * d. */
  three: { base: 0.345, k: 0.0045, d: 0.0025, min: 0.18, max: 0.5 },
  mid: { base: 0.395, k: 0.0045, d: 0.0025, min: 0.25, max: 0.58 },
  rim: { base: 0.545, k: 0.005, d: 0.0035, min: 0.4, max: 0.8 },
  /** Shooting foul chance by shot type, and the and-one chance on a fouled make. */
  shootFoul: { three: 0.02, mid: 0.07, rim: 0.24 },
  ftBase: 0.5,
  ftK: 0.0036,
  /** Assisted share of made shots by type. */
  assisted: { three: 0.74, mid: 0.4, rim: 0.48 },
  offReb: 0.255,
  offRebK: 0.004,
  /** Shot usage: exp((offence - 70) / usageSpread). */
  usageSpread: 22,
  /** Target minutes by roster spot (sums to 240). */
  minutes: [35, 34, 33, 32, 31, 20, 17, 14, 12, 8, 4, 0, 0, 0, 0],
  otSec: 300,
  quarterSec: 720,
} as const;

type Side = {
  team: PackTeam;
  lines: PlayerLine[];
  /** Indices into team.players, the five on the floor this minute. */
  five: number[];
  target: number[];
  fouls: number;
};

const weighted = (rng: Rng, ws: number[]) => {
  const total = ws.reduce((a, b) => a + b, 0);
  let x = rng.next() * total;
  for (let i = 0; i < ws.length; i++) if ((x -= ws[i]) <= 0) return i;
  return ws.length - 1;
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const offence = (p: PackPlayer) => Math.max(p.r.three, p.r.mid, p.r.inside) * 0.7 + (p.r.three + p.r.mid + p.r.inside) / 3 * 0.3;

function makeSide(team: PackTeam): Side {
  const n = team.players.length;
  const target = team.players.map((_, i) => (QS.minutes[i] ?? 0) * 60);
  // Short rosters: spread the missing minutes over everyone.
  const missing = 240 * 60 - target.reduce((a, b) => a + b, 0);
  if (missing > 0) for (let i = 0; i < n; i++) target[i] += missing / n;
  return { team, lines: team.players.map((p) => emptyLine(p.id)), five: [], target, fouls: 0 };
}

/** The five for the next minute: those furthest behind their minutes, fouled-out last. */
function pickFive(s: Side, overtime: boolean) {
  const idx = s.team.players.map((_, i) => i);
  const out = (i: number) => s.lines[i].pf >= 6;
  // Players with no minutes in the rotation only come in when nobody else can.
  const score = (i: number) => (s.target[i] <= 0 ? -1e9 - i : overtime ? -i : s.target[i] - s.lines[i].secs);
  idx.sort((a, b) => Number(out(a)) - Number(out(b)) || score(b) - score(a) || a - b);
  s.five = idx.slice(0, 5);
}

function freeThrows(rng: Rng, line: PlayerLine, p: PackPlayer, n: number) {
  const chance = clamp(QS.ftBase + p.r.mid * QS.ftK, 0.45, 0.94);
  let made = 0;
  for (let i = 0; i < n; i++) if (rng.next() < chance) made++;
  line.fta += n;
  line.ftm += made;
  line.pts += made;
  return made;
}

/** A defensive foul by one of the five (players with six fouls are skipped when possible). */
function foul(rng: Rng, d: Side) {
  const ok = d.five.filter((i) => d.lines[i].pf < 6);
  const who = ok.length ? ok[Math.floor(rng.next() * ok.length)] : d.five[0];
  if (d.lines[who].pf < 6) d.lines[who].pf++;
  d.fouls++;
}

/** One possession; returns points scored and whether the offence keeps the ball. */
function possession(rng: Rng, o: Side, d: Side): { pts: number; keep: boolean } {
  const P = o.team.players;
  const D = d.team.players;
  if (rng.next() < QS.turnover * (1.15 - (o.five.reduce((s, i) => s + P[i].r.pass, 0) / 5 - 60) * 0.008)) {
    const handler = o.five[weighted(rng, o.five.map((i) => Math.exp((P[i].r.pass - 70) / 10) + 0.4))];
    o.lines[handler].tov++;
    if (rng.next() < QS.stealShare) {
      const st = d.five[weighted(rng, d.five.map((i) => Math.exp(((D[i].r.def + D[i].r.speed) / 2 - 70) / 10)))];
      d.lines[st].stl++;
    }
    return { pts: 0, keep: false };
  }
  if (rng.next() < QS.nonShootFoul) {
    foul(rng, d);
    if (d.fouls >= QS.bonusAt) {
      const sh = o.five[weighted(rng, o.five.map((i) => Math.exp((offence(P[i]) - 70) / QS.usageSpread)))];
      return { pts: freeThrows(rng, o.lines[sh], P[sh], 2), keep: false };
    }
    // Side out: the possession goes on.
  }
  const si = o.five[weighted(rng, o.five.map((i) => Math.exp((offence(P[i]) - 70) / QS.usageSpread)))];
  const s = P[si];
  const line = o.lines[si];
  const e = (r: number) => Math.exp((r - 70) / QS.typeSpread);
  const kind = (['three', 'mid', 'rim'] as const)[weighted(rng, [QS.wThree * e(s.r.three), QS.wMid * e(s.r.mid), QS.wRim * e(s.r.inside)])];
  const defAvg = d.five.reduce((a, i) => a + D[i].r.def, 0) / 5;
  const rimProt = Math.max(...d.five.map((i) => (D[i].r.def + D[i].r.reb) / 2 + (D[i].heightM - 2) * 40));
  const c = QS[kind];
  const skill = kind === 'three' ? s.r.three : kind === 'mid' ? s.r.mid : s.r.inside;
  const dq = kind === 'rim' ? (defAvg + rimProt) / 2 : defAvg;
  const chance = clamp(c.base + (skill - 75) * c.k - (dq - 70) * c.d, c.min, c.max);
  const made = rng.next() < chance;
  const fouled = rng.next() < QS.shootFoul[kind];
  const value = kind === 'three' ? 3 : 2;
  if (fouled) foul(rng, d);
  if (fouled && !made) return { pts: freeThrows(rng, line, s, value), keep: false };
  line.fga++;
  if (kind === 'three') line.tpa++;
  if (made) {
    line.fgm++;
    if (kind === 'three') line.tpm++;
    line.pts += value;
    if (rng.next() < QS.assisted[kind]) {
      const mates = o.five.filter((i) => i !== si);
      o.lines[mates[weighted(rng, mates.map((i) => Math.exp((P[i].r.pass - 70) / 16)))]].ast++;
    }
    return { pts: value + (fouled ? freeThrows(rng, line, s, 1) : 0), keep: false };
  }
  // Rebound.
  const reb = (side: Side, i: number) => Math.exp((side.team.players[i].r.reb - 70) / 18);
  const oReb = o.five.reduce((a, i) => a + P[i].r.reb, 0) / 5;
  const dReb = d.five.reduce((a, i) => a + D[i].r.reb, 0) / 5;
  if (rng.next() < clamp(QS.offReb + (oReb - dReb) * QS.offRebK, 0.12, 0.4)) {
    o.lines[o.five[weighted(rng, o.five.map((i) => reb(o, i)))]].reb++;
    return { pts: 0, keep: true };
  }
  d.lines[d.five[weighted(rng, d.five.map((i) => reb(d, i)))]].reb++;
  return { pts: 0, keep: false };
}

export function quickSim(home: PackTeam, away: PackTeam, rng: Rng): BoxScore {
  const sides: [Side, Side] = [makeSide(home), makeSide(away)];
  const pts: [number, number] = [0, 0];
  let offenseIdx: 0 | 1 = rng.next() < 0.5 ? 0 : 1;
  let ot = 0;
  // Periods: four quarters, then overtimes until the tie breaks.
  for (let period = 0; period < 4 || pts[0] === pts[1]; period++) {
    if (period >= 4) ot++;
    const len = period < 4 ? QS.quarterSec : QS.otSec;
    for (const s of sides) s.fouls = 0;
    let t = 0;
    let keep = false;
    for (let minute = 0; minute * 60 < len; minute++) {
      for (const s of sides) {
        pickFive(s, period >= 4);
        for (const i of s.five) s.lines[i].secs += 60;
      }
      const end = Math.min(len, (minute + 1) * 60);
      while (t < end) {
        t += keep ? QS.putbackSec : QS.possBase + rng.next() * QS.possSpread;
        const o = sides[offenseIdx];
        const d = sides[1 - offenseIdx];
        const r = possession(rng, o, d);
        pts[offenseIdx] += r.pts;
        keep = r.keep;
        if (!keep) offenseIdx = offenseIdx === 0 ? 1 : 0;
      }
    }
  }
  const box = (s: Side, p: number): TeamBox => ({ teamId: s.team.id, pts: p, lines: s.lines });
  return { home: box(sides[0], pts[0]), away: box(sides[1], pts[1]), ot };
}
