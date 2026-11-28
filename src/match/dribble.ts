// SPIKE: one dribble, as physics. Pure maths (heights in metres, time in seconds).
//
// A cycle starts when the ball comes up into the hand ("catch"). For the contact part of
// the cycle the hand rides the ball: it absorbs it (the ball keeps rising a little),
// turns it round and pushes it down, letting go at the release height with speed v0.
// Then the ball falls under gravity, bounces (losing speed) and rises back into the hand.
// v0 is solved so the free flight takes exactly the rest of the cycle, so the ball meets
// the hand on time, at the catch height, at the speed the hand is moving.

export const BALL_R = 0.12;
const G = 9.81;
/** Bounce speed kept by a basketball on hardwood (dropped from 1.8 m it comes back to ~1.2 m). */
export const RESTITUTION = 0.82;

export type Dribble = {
  period: number;
  /** Fraction of the cycle the ball is in the hand. */
  contact: number;
  /** Ball centre height when the hand takes it / lets it go. */
  catchY: number;
  releaseY: number;
  /** Speed the ball leaves the hand downwards. */
  v0: number;
  /** Speed the ball arrives up into the hand. */
  vCatch: number;
  /** Time from release to the bounce. */
  tFall: number;
};

/** Free flight from release (v0 down) to the catch: [fall time, rise time, catch speed], or null if it never gets back up. */
function flight(v0: number, releaseY: number, catchY: number): [number, number, number] | null {
  const d1 = releaseY - BALL_R;
  const t1 = (-v0 + Math.sqrt(v0 * v0 + 2 * G * d1)) / G;
  const vu = RESTITUTION * (v0 + G * t1);
  const d2 = catchY - BALL_R;
  const disc = vu * vu - 2 * G * d2;
  if (disc < 0) return null;
  const t2 = (vu - Math.sqrt(disc)) / G;
  return [t1, t2, vu - G * t2];
}

export function makeDribble(period: number, catchY: number, releaseY: number, contact = 0.4): Dribble {
  const free = (1 - contact) * period;
  // Flight time falls as the push gets harder; bisect for the push that fits the cycle.
  let lo = 0;
  let hi = 25;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const f = flight(mid, releaseY, catchY);
    if (!f || f[0] + f[1] > free) lo = mid;
    else hi = mid;
  }
  const f = flight(hi, releaseY, catchY)!;
  return { period, contact, catchY, releaseY, v0: hi, vCatch: f[2], tFall: f[0] };
}

/** Arm speed at the catch and the release as a fraction of the ball's (the wrist flick covers the rest). */
const HAND_SPEED = 0.5;

function hermite(y0: number, y1: number, v0: number, v1: number, h: number, k: number): number {
  const k2 = k * k;
  const k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * y0 + (k3 - 2 * k2 + k) * h * v0 + (-2 * k3 + 3 * k2) * y1 + (k3 - k2) * h * v1;
}

export type DribbleSample = {
  /** Ball centre height. */
  ballY: number;
  /** Where a ball in the hand would be: the hand follows this (it equals ballY while in contact). */
  handY: number;
  inHand: boolean;
  /** 0 in the hand, 1 at the bounce: how far out the ball is, for pushing it ahead. */
  out: number;
};

/** The dribble at phase 0..1 (0 = the ball comes into the hand). */
export function sampleDribble(d: Dribble, phase: number): DribbleSample {
  const ph = phase - Math.floor(phase);
  const tc = d.contact * d.period;
  const t = ph * d.period;
  if (t < tc) {
    // In the hand: the hand gives with the ball as it arrives and snaps it down at the end;
    // the wrist does the rest of the speed change, so the arm itself moves at about half.
    const y = hermite(d.catchY, d.releaseY, HAND_SPEED * d.vCatch, -HAND_SPEED * d.v0, tc, t / tc);
    return { ballY: y, handY: y, inHand: true, out: 0 };
  }
  const tf = t - tc;
  const free = d.period - tc;
  let ballY: number;
  let out: number;
  if (tf < d.tFall) {
    ballY = d.releaseY - d.v0 * tf - 0.5 * G * tf * tf;
    out = tf / d.tFall;
  } else {
    const vi = d.v0 + G * d.tFall;
    const s = tf - d.tFall;
    ballY = BALL_R + RESTITUTION * vi * s - 0.5 * G * s * s;
    out = 1 - s / (free - d.tFall);
  }
  // The hand follows through down, then comes back up to meet the ball (it reaches the
  // hand from below, rising faster than the hand moves, so it never passes through it).
  const handY = hermite(d.releaseY, d.catchY, -HAND_SPEED * d.v0, HAND_SPEED * d.vCatch, free, tf / free);
  return { ballY: Math.max(BALL_R, ballY), handY, inHand: false, out: Math.max(0, Math.min(1, out)) };
}
