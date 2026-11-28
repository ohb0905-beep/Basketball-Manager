import { HOOP } from '../src/court/spec';
import { CONTEST_JUMP_SEC, CONTEST_SEC, MOVE_TIMING, Match, type Coverage, attackHoop, isThree, launchVelocity, type BallBody, type V3 } from '../src/match/engine';
import { AWAY, HOME } from '../src/match/roster';
import { MOVE_CLIPS, dribbleFor, endHand } from '../src/match/moves/clips';

/** Stats of everybody who played (starters and bench), optionally for one team. */
const allStats = (m: Match, team?: 0 | 1) =>
  ([0, 1] as const).filter((t) => team === undefined || t === team).flatMap((t) => m.roster(t).map((d) => m.state(d).stats));

/** Ballistic ball with a floor bounce; no rim, so aimed misses always miss. */
function simpleBall(): BallBody {
  let p: V3 = { x: 0, y: 1, z: 0 };
  let v: V3 = { x: 0, y: 0, z: 0 };
  let free = false;
  return {
    hold(q) {
      p = { ...q };
      v = { x: 0, y: 0, z: 0 };
      free = false;
    },
    launch(q, w) {
      p = { ...q };
      v = { ...w };
      free = true;
    },
    pos: () => p,
    vel: () => v,
    step(dt) {
      if (!free) return;
      v.y -= 9.81 * dt;
      const prevY = p.y;
      p = { x: p.x + v.x * dt, y: p.y + v.y * dt, z: p.z + v.z * dt };
      // Crude rim: a ball crossing the rim plane off-centre (it would touch the ring) bounces
      // up and away; a centred ball drops through.
      for (const h of [attackHoop(0), attackHoop(1)]) {
        const r = Math.hypot(p.x - h.x, p.z - h.z);
        if (prevY >= h.y && p.y < h.y && v.y < 0 && r > 0.14 && r < 0.36) {
          const ox = (p.x - h.x) / (r || 1);
          const oz = (p.z - h.z) / (r || 1);
          v = { x: ox * 2.2, y: 2.5, z: oz * 2.2 };
        }
      }
      if (p.y < 0.12 && v.y < 0) {
        p.y = 0.12;
        v = { x: v.x * 0.8, y: -v.y * 0.7, z: v.z * 0.8 };
      }
    },
  };
}

test('launchVelocity lands on the target after T seconds', () => {
  const p = { x: 5, y: 2.5, z: 1 };
  const t = { x: 12.7, y: 3.05, z: 0 };
  const T = 1.2;
  const v = launchVelocity(p, t, T);
  expect(p.x + v.x * T).toBeCloseTo(t.x, 6);
  expect(p.y + v.y * T - 0.5 * 9.81 * T * T).toBeCloseTo(t.y, 6);
});

test('three-point zone', () => {
  const hoop = attackHoop(0);
  expect(isThree(hoop.x - 8, 0, hoop)).toBe(true);
  expect(isThree(hoop.x - 4, 0, hoop)).toBe(false);
  expect(isThree(hoop.x - 0.5, 6.9, hoop)).toBe(true); // corner
  expect(hoop.y).toBe(HOOP.rimHeightM);
});

test('a full game runs, both teams score and the clock reaches the end', () => {
  const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 3 });
  const dt = 1 / 120;
  for (let i = 0; i < 120 * 60 * 60 && m.phase !== 'final'; i++) m.step(dt);
  expect(m.quarter).toBeGreaterThanOrEqual(4);
  expect(m.score[0]).toBeGreaterThan(50);
  expect(m.score[1]).toBeGreaterThan(50);
  for (const p of m.players) {
    expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
  }
  const fga = allStats(m).reduce((s, x) => s + x.fga, 0);
  const reb = allStats(m).reduce((s, x) => s + x.reb, 0);
  expect(fga).toBeGreaterThan(30);
  expect(reb).toBeGreaterThan(5);
});

test('left-hand dribble moves mirror the right-hand ones', () => {
  const r = MOVE_CLIPS.crossover;
  const l = MOVE_CLIPS.crossoverL;
  // Starts in the left hand, ends in the right, bounces on the other side of the body.
  expect(l.ball[0][1]).toBe('L');
  expect(endHand('crossover')).toBe(-1);
  expect(endHand('crossoverL')).toBe(1);
  const bounceR = r.ball.find(([, h]) => Array.isArray(h))![1] as number[];
  const bounceL = l.ball.find(([, h]) => Array.isArray(h))![1] as number[];
  expect(bounceL[0]).toBeCloseTo(-bounceR[0]);
  // Right hand position of the mirror = left hand of the original, x flipped.
  expect(l.keys[0].pose.handR![0]).toBeCloseTo(-r.keys[0].pose.handL![0]);
  expect(dribbleFor('crossover', -1)).toBe('crossoverL');
  expect(dribbleFor('crossover', 1)).toBe('crossover');
});

test('shots get contested: a jump that peaks at the release, or a closeout with a hand up', () => {
  const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 5 });
  const dt = 1 / 120;
  let contests = 0;
  let jumps = 0;
  let peaksAtRelease = 0;
  const was = new Map<number, string>();
  for (let i = 0; i < 120 * 60 * 20 && m.phase !== 'final'; i++) {
    m.step(dt);
    for (const p of m.players) {
      const before = was.get(p.id);
      was.set(p.id, p.action);
      if (p.action !== 'contest' || !p.contest || before === 'contest') continue;
      contests++;
      const shooter = m.players[p.contest.of];
      expect(shooter.team).not.toBe(p.team);
      // A defender biting on a pump fake jumps at no shot at all.
      if (shooter.move === 'pumpfake') continue;
      if (p.contest.jumpAt !== null) {
        jumps++;
        const release = MOVE_TIMING[shooter.move ?? 'jumper'].release;
        if (Math.abs(p.contest.jumpAt + CONTEST_JUMP_SEC / 2 - release) < 0.01 || p.contest.jumpAt === 0) peaksAtRelease++;
      }
    }
  }
  const fga = allStats(m).reduce((s, x) => s + x.fga, 0);
  expect(contests).toBeGreaterThan(fga * 0.3);
  expect(jumps).toBeGreaterThan(0);
  expect(peaksAtRelease).toBe(jumps);
  // Nobody is left stuck contesting.
  for (let i = 0; i < 120 * 2; i++) m.step(dt);
  expect(m.players.filter((p) => p.action === 'contest' && p.actionT > CONTEST_SEC + 0.1)).toHaveLength(0);
});

describe('pick-and-roll and its coverages', () => {
  const play = (coverage: Coverage) => {
    const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 11, coverage: [coverage, coverage] });
    for (let i = 0; i < 120 * 60 * 60 && m.phase !== 'final'; i++) m.step(1 / 120);
    const sum = (a: number[]) => a[0] + a[1];
    return { screens: sum(m.pnrStats.screens), caught: sum(m.pnrStats.caught), switches: sum(m.pnrStats.switches), m };
  };
  test('drop: bigs screen, defenders get caught on some screens, nobody switches', () => {
    const r = play('drop');
    expect(r.screens).toBeGreaterThan(15);
    expect(r.caught).toBeGreaterThan(0);
    expect(r.caught).toBeLessThan(r.screens);
    expect(r.switches).toBe(0);
    expect(r.m.phase).toBe('final');
  });
  test('switch: defenders swap instead of chasing over the screen', () => {
    const r = play('switch');
    expect(r.switches).toBeGreaterThan(10);
    expect(r.caught).toBe(0);
  });
});

test('defenders box out when a shot goes up, and rebounds above the head are jumped for', () => {
  const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 9 });
  let shotTicks = 0;
  let boxTicks = 0;
  let jumps = 0;
  const was = new Map<number, string>();
  for (let i = 0; i < 120 * 60 * 20 && m.phase !== 'final'; i++) {
    m.step(1 / 120);
    if (m.phase === 'shot') {
      shotTicks++;
      if (m.players.some((p) => p.boxOut)) boxTicks++;
      for (const p of m.players) if (p.boxOut) expect(p.team).not.toBe(m.offense);
    }
    for (const p of m.players) {
      if (p.action === 'jump' && was.get(p.id) !== 'jump' && p.reach) jumps++;
      was.set(p.id, p.action);
    }
  }
  expect(boxTicks / shotTicks).toBeGreaterThan(0.5);
  expect(jumps).toBeGreaterThan(5);
});

test('passes vary with the lane: bounce passes hit the floor, lobs float, the rest go flat', () => {
  const ball = simpleBall();
  const m = new Match(HOME, AWAY, ball, { quarterSec: 720, seed: 4 });
  let minY = 9;
  let maxY = 0;
  for (let i = 0; i < 120 * 60 * 30 && m.phase !== 'final'; i++) {
    m.step(1 / 120);
    if (m.ballKind === 'pass') {
      minY = Math.min(minY, ball.pos().y);
      maxY = Math.max(maxY, ball.pos().y);
    }
  }
  const text = m.events.map((e) => e.text).join('\n');
  expect(text).toContain('바운스 패스');
  expect(minY).toBeLessThan(0.15); // a bounce pass off the floor
  expect(maxY).toBeGreaterThan(2.4); // a lob or an overhead pass
});

test('fouls give free throws: shooting fouls, the bonus, and the last miss is a live rebound', () => {
  const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 3 });
  let sawFt = false;
  let sawFoulPause = false;
  let missedLastThenLoose = false;
  let prevPhase = m.phase;
  let lastFtEvent = '';
  for (let i = 0; i < 120 * 60 * 70 && m.phase !== 'final'; i++) {
    m.step(1 / 120);
    if (m.phase === 'ft') sawFt = true;
    if (m.phase === 'foul') sawFoulPause = true;
    const e = m.events[m.events.length - 1]?.text ?? '';
    if (e.includes('자유투')) lastFtEvent = e;
    if (prevPhase === 'ft' && m.phase === 'loose' && /자유투 실패 \((\d)\/\1\)/.test(lastFtEvent)) missedLastThenLoose = true;
    // Team fouls reset every quarter, and nobody shoots free throws for no reason.
    expect(m.teamFouls[0] + m.teamFouls[1]).toBeLessThan(40);
    prevPhase = m.phase;
  }
  const sum = (k: 'pf' | 'fta' | 'ftm') => allStats(m).reduce((s, x) => s + x[k], 0);
  expect(sawFt && sawFoulPause).toBe(true);
  expect(sum('pf')).toBeGreaterThan(15);
  expect(sum('fta')).toBeGreaterThan(15);
  const pct = sum('ftm') / sum('fta');
  expect(pct).toBeGreaterThan(0.55);
  expect(pct).toBeLessThan(0.92);
  expect(missedLastThenLoose).toBe(true);
  // Points add up: field goals and free throws.
  for (const t of [0, 1] as const) {
    expect(allStats(m, t).reduce((s, x) => s + x.pts, 0)).toBe(m.score[t]);
  }
});

test('shot selection looks like a modern NBA game (threes, rim, mid-range, scoring)', () => {
  let fga = 0;
  let tpa = 0;
  let pts = 0;
  let teams = 0;
  for (const seed of [3, 7]) {
    const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed });
    for (let i = 0; i < 120 * 60 * 70 && m.phase !== 'final'; i++) m.step(1 / 120);
    for (const x of allStats(m)) {
      fga += x.fga;
      tpa += x.tpa;
    }
    pts += m.score[0] + m.score[1];
    teams += 2;
  }
  // NBA 2024-25: ~89 FGA, ~37 3PA (~42%), ~114 points a team.
  expect(fga / teams).toBeGreaterThan(75);
  expect(fga / teams).toBeLessThan(105);
  expect(tpa / fga).toBeGreaterThan(0.28);
  expect(tpa / fga).toBeLessThan(0.5);
  expect(pts / teams).toBeGreaterThan(95);
  expect(pts / teams).toBeLessThan(135);
});

test('triple threat: a half-court catch is held squared up (no dribbling about) until the first move', () => {
  const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 7 });
  let tripleTicks = 0;
  let movingInTriple = 0;
  let jabs = 0;
  let lastEvent = '';
  for (let i = 0; i < 120 * 60 * 20 && m.phase !== 'final'; i++) {
    m.step(1 / 120);
    const h = m.holder;
    if (h?.triple) {
      tripleTicks++;
      if (h.action === 'none' && Math.hypot(h.vx, h.vz) > 1.2) movingInTriple++;
      expect(m.players.filter((p) => p.triple)).toHaveLength(1);
    }
    const e = m.events[m.events.length - 1]?.text ?? '';
    if (e !== lastEvent && e.includes('잽 스텝')) jabs++;
    lastEvent = e;
  }
  expect(tripleTicks).toBeGreaterThan(120 * 20);
  // Holding still apart from the moment the catch settles.
  expect(movingInTriple / tripleTicks).toBeLessThan(0.1);
  expect(jabs).toBeGreaterThan(3);
});

describe('substitutions', () => {
  test('minutes add up to five on the floor, starters play most, the bench gets real minutes', () => {
    const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 3 });
    for (let i = 0; i < 120 * 60 * 70 && m.phase !== 'final'; i++) {
      m.step(1 / 120);
      for (const t of [0, 1] as const) expect(new Set(m.players.filter((p) => p.team === t).map((p) => p.def)).size).toBe(5);
    }
    for (const t of [0, 1] as const) {
      const mins = m.roster(t).map((d) => m.state(d).secs / 60);
      const total = mins.reduce((a, b) => a + b, 0);
      expect(total).toBeGreaterThan(5 * 48 * 0.97);
      expect(total).toBeLessThan(5 * 48 * 1.15); // overtime allowed
      const starters = mins.slice(0, 5);
      const bench = mins.slice(5);
      expect(Math.min(...starters)).toBeGreaterThan(18);
      expect(Math.max(...starters)).toBeLessThan(46);
      expect(bench.filter((x) => x > 5).length).toBeGreaterThanOrEqual(3);
    }
  });

  test('with auto subs on, the computer coach does not undo the manager (a rested starter stays out)', () => {
    const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 5 });
    for (let i = 0; i < 120 * 10; i++) m.step(1 / 120);
    m.queueSub(0, HOME.starters[0], HOME.bench[0]);
    let inAt = -1;
    for (let i = 0; i < 120 * 120; i++) {
      m.step(1 / 120);
      if (inAt < 0 && m.onCourt(HOME.bench[0])) inAt = i;
      if (inAt >= 0 && i - inAt > 120 * 20) break;
    }
    expect(inAt).toBeGreaterThan(-1);
    expect(m.onCourt(HOME.bench[0])).toBe(true);
    expect(m.onCourt(HOME.starters[0])).toBe(false);
  });

  test("the manager's substitution goes in at the next dead ball, and nobody else's with auto subs off", () => {
    const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 5 });
    m.autoSubs = [false, false];
    for (let i = 0; i < 120 * 20; i++) m.step(1 / 120);
    const out = HOME.starters[0];
    const inn = HOME.bench[0];
    expect(m.queueSub(0, out, inn)).toBe(true);
    let done = false;
    for (let i = 0; i < 120 * 120 && !done; i++) {
      m.step(1 / 120);
      done = m.onCourt(inn);
      // Only at a dead ball.
      if (done) expect(['made', 'dead', 'foul', 'ft', 'break']).toContain(m.phase);
    }
    expect(done).toBe(true);
    expect(m.onCourt(out)).toBe(false);
    for (let i = 0; i < 120 * 60 * 6; i++) m.step(1 / 120);
    // Auto subs off: still the same five (no tired-player swaps).
    expect(m.onCourt(inn)).toBe(true);
    expect(HOME.starters.slice(1).every((d) => m.onCourt(d))).toBe(true);
  });

  test('a player who fouls out leaves at the next dead ball and never comes back', () => {
    const m = new Match(HOME, AWAY, simpleBall(), { quarterSec: 720, seed: 9 });
    for (let i = 0; i < 120 * 30; i++) m.step(1 / 120);
    const gone = AWAY.starters[4];
    m.state(gone).fouledOut = true;
    let left = false;
    for (let i = 0; i < 120 * 60 * 20 && m.phase !== 'final'; i++) {
      m.step(1 / 120);
      if (!m.onCourt(gone)) left = true;
      else if (left) throw new Error('back on the floor after fouling out');
    }
    expect(left).toBe(true);
  });
});
