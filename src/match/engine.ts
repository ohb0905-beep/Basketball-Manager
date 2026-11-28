// SPIKE: a small 5-on-5 basketball match engine. Pure logic, no three.js.
// Players move on the court plane (x along the length, z across). The ball is a body
// supplied by the caller (Rapier in the browser, a simple ballistic body in tests); the
// engine holds it in hands, carries passes kinematically and launches shots with a real
// velocity, then reads where it goes.
import { COURT, HOOP, hoopCenter } from '../court/spec';
import { MOVE_CLIPS, DRIBBLE_MOVES, DRIVE_ENTRY, POST_MOVES, PULLUP_ENTRY, dribbleFor, endHand, endYaw, entrySpeed, isDribbleMove, type MoveName } from './moves/clips';
import { PoseTrack } from './moves/keys';
import type { PlayerDef, TeamDef } from './roster';

/** Timing of each hand-keyed move, read from its keys: total length and ball release. */
export const MOVE_TIMING = Object.fromEntries(
  Object.entries(MOVE_CLIPS).map(([name, def]) => [
    name,
    { dur: def.keys[def.keys.length - 1].t, release: def.ball.find(([, h]) => h === 'free')?.[0] ?? def.keys[def.keys.length - 1].t },
  ]),
) as Record<MoveName, { dur: number; release: number }>;

export const MOVE_LABEL: Record<MoveName, string> = {
  jumper: '점프슛',
  pullup: '풀업 점프슛',
  fadeaway: '페이더웨이',
  freethrow: '자유투',
  stepback: '스텝백 점프슛',
  eurostep: '유로스텝 레이업',
  eurostepL: '왼손 유로스텝 레이업',
  layupL: '왼손 레이업',
  hesitation: '헤지테이션',
  hesitationL: '왼손 헤지테이션',
  pumpfake: '슛 페이크',
  jab: '잽 스텝',
  hook: '훅슛',
  hookL: '왼손 훅슛',
  dropstep: '드롭스텝',
  dropstepL: '드롭스텝',
  turnaround: '턴어라운드 점프슛',
  turnaroundL: '턴어라운드 점프슛',
  floater: '플로터',
  layup: '레이업',
  dunk: '덩크',
  crossover: '크로스오버',
  betweenLegs: '비트윈 더 레그',
  behindBack: '비하인드 더 백',
  crossoverL: '왼손 크로스오버',
  betweenLegsL: '왼손 비트윈 더 레그',
  behindBackL: '왼손 비하인드 더 백',
};

/** Finishes that go all the way to the rim (layups in every hand and step, dunks). */
export const RIM_FINISH = new Set<MoveName>(['layup', 'layupL', 'eurostep', 'eurostepL', 'dunk', 'dropstep', 'dropstepL']);

/** Each move's keys compiled once, for its travel and air time. */
const TRACKS = Object.fromEntries(Object.entries(MOVE_CLIPS).map(([n, d]) => [n, new PoseTrack(d.keys)])) as Record<MoveName, PoseTrack>;
/** The jump each move releases the ball from (null for moves that stay on the floor). */
const AIR = Object.fromEntries(
  Object.entries(TRACKS).map(([n, t]) => {
    const release = MOVE_CLIPS[n as MoveName].ball.find(([, h]) => h === 'free')?.[0];
    return [n, release === undefined ? null : t.airWindow(release)];
  }),
) as Record<MoveName, [number, number] | null>;

/**
 * Where a player travels during a move. The clips carry their own travel (with the feet
 * planted on it), measured along the line to the hoop at the start of the move. Layups and
 * dunks also have to reach the rim by the release from wherever they started: the
 * difference is made up in the air, where it cannot slide a foot.
 *
 * The player's own velocity carries into the move: a move keyed to start at a run (drive
 * finishes) picks the runner up at that speed, and whatever differs from the keyed speed
 * fades out over ENTRY_FADE seconds, so there is no dead stop at the start of a move.
 */
export type MovePlan = {
  from: { x: number; z: number };
  ux: number;
  uz: number;
  scale: number;
  extra: number;
  win: [number, number];
  /** Entry velocity the clip does not already have (m/s, world), faded out at the start. */
  res: { x: number; z: number };
};

const ENTRY_FADE = 0.1;

export function movePlan(move: MoveName, x: number, z: number, hoop: V3, heightM: number, vIn = { x: 0, z: 0 }): MovePlan {
  const dist = Math.hypot(hoop.x - x, hoop.z - z);
  const ux = (hoop.x - x) / (dist || 1);
  const uz = (hoop.z - z) / (dist || 1);
  const scale = heightM / 1.81;
  const keyed = entrySpeed(move) * scale;
  const res = { x: vIn.x - ux * keyed, z: vIn.z - uz * keyed };
  const plan: MovePlan = { from: { x, z }, ux, uz, scale, extra: 0, win: [0, 1], res };
  const air = AIR[move];
  if (RIM_FINISH.has(move) && air) {
    // At the rim for the release (the slam); the clip's own drift then carries on under it.
    const end = MOVE_TIMING[move].release;
    const stop = (move === 'dunk' ? 0.56 : 0.5) * scale;
    const clip = TRACKS[move].travel(end)[1] * scale + (res.x * ux + res.z * uz) * ENTRY_FADE * (1 - Math.exp(-end / ENTRY_FADE));
    plan.extra = Math.max(-0.8 * clip, dist - stop - clip);
    plan.win = [air[0], end];
  }
  return plan;
}

/** Where the player is at time t of a move. */
export function movePos(plan: MovePlan, move: MoveName, t: number): { x: number; z: number } {
  const [l, f] = TRACKS[move].travel(t);
  const fwd = f * plan.scale + plan.extra * smooth01((t - plan.win[0]) / (plan.win[1] - plan.win[0]));
  const left = l * plan.scale;
  // The player's left when facing the hoop.
  const lx = plan.uz;
  const lz = -plan.ux;
  const carry = ENTRY_FADE * (1 - Math.exp(-t / ENTRY_FADE));
  return {
    x: plan.from.x + plan.ux * fwd + lx * left + plan.res.x * carry,
    z: plan.from.z + plan.uz * fwd + lz * left + plan.res.z * carry,
  };
}

export type V3 = { x: number; y: number; z: number };

export interface BallBody {
  /** Pin the ball at p (kinematic, no collisions). */
  hold(p: V3): void;
  /** Release as a free body from p with velocity v. */
  launch(p: V3, v: V3): void;
  pos(): V3;
  vel(): V3;
  /** Advance the ball's own simulation by dt seconds. */
  step(dt: number): void;
}

export type Action = 'none' | 'move' | 'pass' | 'catch' | 'jump' | 'contest' | 'screen';

/**
 * How a defence plays the pick-and-roll (a coaching choice): `drop` the screener's defender
 * sags to protect the paint, `hedge` steps out into the handler's path then recovers,
 * `switch` the two defenders swap who they guard.
 */
export type Coverage = 'drop' | 'hedge' | 'switch';

/** Kinds of pass: how it is thrown and how it travels. */
export type PassKind = 'chest' | 'bounce' | 'lob' | 'overhead';
export const PASS_LABEL: Record<PassKind, string> = { chest: '체스트 패스', bounce: '바운스 패스', lob: '롭 패스', overhead: '오버헤드 패스' };
/** Where a bounce pass hits the floor, as a fraction of the way. */
const BOUNCE_AT = 0.62;
export const COVERAGE_LABEL: Record<Coverage, string> = { drop: '드롭', hedge: '헤지', switch: '스위치' };

/** How long a contest lasts and how long its jump is (s). */
export const CONTEST_SEC = 1.2;
export const CONTEST_JUMP_SEC = 0.6;

export type SimPlayer = {
  id: number;
  team: 0 | 1;
  slot: number;
  def: PlayerDef;
  x: number;
  z: number;
  vx: number;
  vz: number;
  tx: number;
  tz: number;
  /** Radians, 0 = facing +Z (the model's forward), CCW looking down from +Y. */
  facing: number;
  action: Action;
  actionT: number;
  /** The hand-keyed move being played (action 'move'); moveSeq changes on every new move. */
  move: MoveName | null;
  moveSeq: number;
  /** How the current move travels (see movePlan). */
  movePlan: MovePlan;
  /** Dribbling hand: 1 right, -1 left. */
  hand: 1 | -1;
  /** Seconds a beaten defender is still recovering. */
  stunT: number;
  /** In a defensive stance (crouch). */
  stance: boolean;
  urgency: number;
  /** The current player's stats (they follow the player to the bench and back). */
  stats: Stats;
  /**
   * Contesting a shot (action 'contest'): `aim` is where the hand goes (the ball), `of` the
   * shooter, `jumpAt` when the jump starts (actionT, s) so it peaks at the release, or null
   * for a closeout with a hand up.
   */
  contest: { of: number; aim: V3; jumpAt: number | null } | null;
  /** Boxing out (a shot is up and this defender has his man sealed behind him). */
  boxOut: boolean;
  /** Where the ball was taken on a rebound jump (action 'jump'), for the hands. */
  reach: V3 | null;
  /** The pass this player threw (action 'pass'), for the arms. */
  passKind: PassKind;
  /** A pass is on its way to this player (hands up to take it). */
  passIn: boolean;
  /**
   * Triple threat: caught it and has not put it on the floor yet - squared up, low, ball at
   * the hip, able to shoot, drive or pass. Ends with the first dribble.
   */
  triple: boolean;
};

export type Phase = 'tipoff' | 'advance' | 'half' | 'shot' | 'loose' | 'made' | 'dead' | 'break' | 'final' | 'foul' | 'ft';

/** Team fouls in a quarter after which every defensive foul gives free throws (NBA: the 5th). */
export const BONUS_AT = 5;

export type GameEvent = { clock: string; quarter: number; text: string; team?: 0 | 1 };

type Ball =
  | { kind: 'held'; holder: number; dribbleT: number }
  | { kind: 'pass'; from: number; to: number; t: number; dur: number; sx: number; sy: number; sz: number; steal: number | null; pass: PassKind }
  | { kind: 'shot'; shooter: number; t: number; dur: number; three: boolean; touched: boolean; move: MoveName; ft?: boolean }
  | { kind: 'loose'; t: number; lastTeam: 0 | 1 }
  | { kind: 'dead'; t: number };

export type MatchOptions = { quarterSec?: number; seed?: number; coverage?: [Coverage, Coverage] };

export type Stats = { pts: number; reb: number; ast: number; fgm: number; fga: number; tpm: number; tpa: number; stl: number; tov: number; ftm: number; fta: number; pf: number };
/** Everything the game keeps about one player, on the floor or on the bench. */
export type PlayerState = {
  stats: Stats;
  /** 1 fresh .. 0 spent. Drains on the floor (more when running hard), comes back on the bench. */
  energy: number;
  /** Seconds played. */
  secs: number;
  /** Six fouls: out of the game. */
  fouledOut: boolean;
};
/** Personal fouls that put a player out of the game (NBA: 6). */
export const FOUL_OUT = 6;

/** A pick-and-roll in progress. */
type Pnr = {
  handler: number;
  screener: number;
  /** Which side of the handler's defender the screen goes (+1 the handler's right). */
  side: 1 | -1;
  stage: 'set' | 'use' | 'roll';
  t: number;
  /** The screener pops out for a jumper instead of rolling to the rim. */
  pop: boolean;
  screened: boolean;
  /** The drive goes round the screen through this point first. */
  via: { x: number; z: number } | null;
};

const HALF_L = COURT.lengthM / 2;
const HALF_W = COURT.widthM / 2;
const G = 9.81;
/** How hard players can brake or accelerate on the floor (m/s^2, per axis as moveAll applies it). */
const BRAKE = 9;
const RIM_R = HOOP.rimInnerDiameterM / 2;

/** Team 0 attacks +X (the 'away' hoop), team 1 attacks -X. */
export const attackHoop = (team: 0 | 1): V3 => hoopCenter(team === 0 ? 'away' : 'home');
const dirOf = (team: 0 | 1) => (team === 0 ? 1 : -1);
const smooth01 = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};
function turnTo(from: number, to: number, k: number) {
  let d = to - from;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return from + d * Math.min(1, k);
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Initial velocity that carries a ballistic body from p to target in T seconds. */
export function launchVelocity(p: V3, target: V3, T: number): V3 {
  return {
    x: (target.x - p.x) / T,
    y: (target.y - p.y) / T + 0.5 * G * T,
    z: (target.z - p.z) / T,
  };
}

/** Is a spot on the floor beyond the three-point line (for the given attacking hoop)? */
export function isThree(x: number, z: number, hoop: V3): boolean {
  if (Math.abs(z) >= COURT.cornerThreeM - 0.05 && Math.abs(x - hoop.x) < COURT.cornerStraightLenM) return true;
  return Math.hypot(x - hoop.x, z - hoop.z) >= COURT.threePtRadiusM;
}

/** Offensive spots as (distance from the attacking baseline side of the hoop, z). */
const SPOTS: [number, number][] = [
  [7.8, 0], // PG top
  [5.2, 5.6], // SG right wing
  [5.2, -5.6], // SF left wing
  [0.6, 6.9], // PF right corner
  [1.6, -2.0], // C low post
];

export class Match {
  readonly players: SimPlayer[] = [];
  readonly teams: [TeamDef, TeamDef];
  readonly score: [number, number] = [0, 0];
  readonly events: GameEvent[] = [];
  quarter = 1;
  clock: number;
  shotClock = 24;
  phase: Phase = 'tipoff';
  offense: 0 | 1 = 0;
  private ball: Ball = { kind: 'dead', t: 0 };
  private phaseT = 0;
  private decideT = 1;
  private driving = false;
  private driveFinish: MoveName = 'layup';
  /** On a drive that ends in a jump shot: fade away (true) or pull up (false), once read. */
  private pullFade: boolean | null = null;
  private afterDribble = false;
  /** After a pump fake: whether the defender bit (null: no fake pending). */
  private afterFake: boolean | null = null;
  /** A big posting up: backing down with his back to the basket until he makes his move. */
  private post: { id: number; t: number; until: number } | null = null;
  /** One jab step a catch. */
  private jabbed = false;
  /** One pump fake a possession (it stops working after that). */
  private fakedThisTrip = false;
  private dribbleChain = 0;
  /** Where the ball is in a player's hands, from the rendered skeleton (set by the view). */
  anchor: ((p: SimPlayer) => V3 | null) | null = null;
  private cutter = -1;
  private cutT = 0;
  /** Pick-and-roll coverage of each team when it defends; the manager can change it. */
  coverage: [Coverage, Coverage];
  /** Who each defender (by slot) guards (offence slot); switches swap entries. */
  private marks = [0, 1, 2, 3, 4];
  private pnr: Pnr | null = null;
  /** Every player's stats, energy and minutes (starters and bench). */
  private readonly book = new Map<PlayerDef, PlayerState>();
  /** Substitutions waiting for the next dead ball. */
  readonly pendingSubs: { team: 0 | 1; out: PlayerDef; in: PlayerDef }[] = [];
  /** Players the manager put in: the computer coach does not take them out to rest a starter. */
  private readonly managerIn = new Set<PlayerDef>();
  /** Each team's substitutions made by the computer coach (the manager can turn it off). */
  autoSubs: [boolean, boolean] = [true, true];
  /** Team fouls this quarter (index: the fouling team). */
  readonly teamFouls: [number, number] = [0, 0];
  /** Free throws being taken. */
  private ft: { shooter: number; left: number; total: number } | null = null;
  /** The shot in the air was fouled (by this defender). */
  private shotFoul: number | null = null;
  /** After a non-shooting foul out of the bonus: who inbounds. */
  private sideOut: number | null = null;
  /** Screens set and defenders caught on them, per team on offence (for tests and stats). */
  readonly pnrStats = { screens: [0, 0], caught: [0, 0], switches: [0, 0] };
  private lastPass: { from: number; t: number } | null = null;
  private prevBallY = 0;
  private readonly quarterSec: number;
  private readonly rnd: () => number;
  private time = 0;

  constructor(
    home: TeamDef,
    away: TeamDef,
    readonly body: BallBody,
    opts: MatchOptions = {},
  ) {
    this.teams = [home, away];
    this.coverage = opts.coverage ?? ['drop', 'drop'];
    this.quarterSec = opts.quarterSec ?? 12 * 60;
    this.clock = this.quarterSec;
    this.rnd = mulberry32(opts.seed ?? 7);
    let id = 0;
    for (const team of [0, 1] as const) {
      this.teams[team].starters.forEach((def, slot) => {
        this.players.push({
          id: id++,
          team,
          slot,
          def,
          x: 0,
          z: 0,
          vx: 0,
          vz: 0,
          tx: 0,
          tz: 0,
          facing: 0,
          action: 'none',
          actionT: 0,
          move: null,
          moveSeq: 0,
          movePlan: { from: { x: 0, z: 0 }, ux: 0, uz: 1, scale: 1, extra: 0, win: [0, 1], res: { x: 0, z: 0 } },
          hand: 1,
          stunT: 0,
          stance: false,
          urgency: 1,
          stats: this.state(def).stats,
          contest: null,
          boxOut: false,
          reach: null,
          passKind: 'chest',
          passIn: false,
          triple: false,
        });
      });
    }
    this.setupTip();
  }

  /** A player's book entry (created on first use). */
  state(def: PlayerDef): PlayerState {
    let s = this.book.get(def);
    if (!s) {
      s = { stats: { pts: 0, reb: 0, ast: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, stl: 0, tov: 0, ftm: 0, fta: 0, pf: 0 }, energy: 1, secs: 0, fouledOut: false };
      this.book.set(def, s);
    }
    return s;
  }
  /** Whole roster of a team, starters first. */
  roster(team: 0 | 1): PlayerDef[] {
    return [...this.teams[team].starters, ...this.teams[team].bench];
  }
  /** Is this player on the floor? */
  onCourt(def: PlayerDef): boolean {
    return this.players.some((p) => p.def === def);
  }
  /** The manager's substitution: goes in at the next dead ball. */
  queueSub(team: 0 | 1, out: PlayerDef, inn: PlayerDef): boolean {
    if (!this.onCourt(out) || this.onCourt(inn) || this.state(inn).fouledOut) return false;
    const i = this.pendingSubs.findIndex((s) => s.team === team && (s.out === out || s.in === inn));
    if (i >= 0) this.pendingSubs.splice(i, 1);
    this.pendingSubs.push({ team, out, in: inn });
    return true;
  }

  // ---- public read helpers -----------------------------------------------------------
  get holder(): SimPlayer | null {
    return this.ball.kind === 'held' ? this.players[this.ball.holder] : null;
  }
  get ballKind(): Ball['kind'] {
    return this.ball.kind;
  }
  clockText(): string {
    const s = Math.max(0, Math.ceil(this.clock));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  // ---- setup -------------------------------------------------------------------------
  private setupTip() {
    // Centre jump: centres in the circle, the rest around it on their own halves.
    for (const p of this.players) {
      const d = dirOf(p.team);
      const back = [3.5, 2.5, 2.5, 1.5, 0.6][p.slot];
      const side = [0, 3.5, -3.5, 4.5, 0][p.slot];
      p.x = p.tx = -d * back;
      p.z = p.tz = side;
      p.facing = d > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    this.body.hold({ x: 0, y: 2.6, z: 0 });
    this.ball = { kind: 'dead', t: 0 };
    this.phase = 'tipoff';
    this.phaseT = 0;
  }

  private log(text: string, team?: 0 | 1) {
    this.events.push({ clock: this.clockText(), quarter: this.quarter, text, team });
    if (this.events.length > 200) this.events.shift();
  }

  private give(p: SimPlayer, phase: Phase) {
    if (this.offense !== p.team) {
      this.offense = p.team;
      this.shotClock = 24;
      this.marks = [0, 1, 2, 3, 4];
      this.endPnr();
    }
    this.ball = { kind: 'held', holder: p.id, dribbleT: 0 };
    p.hand = 1;
    for (const q of this.players) q.triple = false;
    this.jabbed = false;
    this.afterDribble = false;
    this.afterFake = null;
    this.post = null;
    if (phase === 'advance') this.fakedThisTrip = false;
    this.dribbleChain = 0;
    this.phase = phase;
    this.phaseT = 0;
    this.decideT = 0.8 + this.rnd() * 0.6;
    this.driving = false;
    this.cutter = -1;
  }

  // ---- main step ---------------------------------------------------------------------
  step(dt: number) {
    this.time += dt;
    this.phaseT += dt;
    if (this.phase === 'final') {
      this.moveAll(dt);
      return;
    }

    for (const p of this.players) p.boxOut = false;
    this.stepEnergy(dt);
    const live = this.phase === 'advance' || this.phase === 'half' || this.phase === 'shot' || this.phase === 'loose';
    if (live) {
      this.clock -= dt;
      if (this.phase !== 'shot') this.shotClock -= dt;
    }

    switch (this.phase) {
      case 'tipoff':
        this.stepTip();
        break;
      case 'advance':
      case 'half':
        this.stepOffense(dt);
        break;
      case 'shot':
        this.stepShotPositions();
        break;
      case 'foul':
        if (this.phaseT < 1.0) this.runSubs();
        this.stepFoulPause();
        break;
      case 'ft':
        // Before the first free throw goes up (never the shooter).
        if (this.ft && this.ft.left === this.ft.total && this.phaseT < 1.0) this.runSubs(this.ft.shooter);
        this.stepFreeThrows();
        break;
      case 'loose':
        this.stepLoose();
        break;
      case 'made':
      case 'dead':
        if (this.phaseT < 1.2) this.runSubs();
        if (this.phaseT > 1.6) this.restartAfterDead();
        else this.setBackToDefense();
        break;
      case 'break':
        if (this.phaseT < 0.1) {
          // Between quarters everyone gets a breather (a long one at half-time).
          for (const s of this.book.values()) s.energy = Math.min(1, s.energy + (this.quarter === 2 ? 0.35 : 0.12));
          this.runSubs();
        }
        if (this.phaseT > 4) {
          this.quarter++;
          this.clock = this.quarterSec;
          this.setupTip();
        }
        break;
    }

    this.stepBall(dt);
    this.moveAll(dt);

    if (live && this.clock <= 0 && this.phase !== 'shot') this.endQuarter();
    else if (live && this.shotClock <= 0 && (this.phase === 'advance' || this.phase === 'half')) {
      const h = this.holder;
      if (h) h.stats.tov++;
      this.log(`샷클락 바이얼레이션 — ${this.teams[this.offense].abbr}`, this.offense);
      this.turnover();
    }
  }

  private endQuarter() {
    this.teamFouls[0] = this.teamFouls[1] = 0;
    this.ft = null;
    this.sideOut = null;
    this.clock = 0;
    if (this.quarter >= 4 && this.score[0] !== this.score[1]) {
      this.phase = 'final';
      this.log(`경기 종료  ${this.teams[0].abbr} ${this.score[0]} : ${this.score[1]} ${this.teams[1].abbr}`);
    } else {
      this.phase = 'break';
      this.log(`${this.quarter}쿼터 종료  ${this.score[0]} : ${this.score[1]}`);
    }
    this.phaseT = 0;
    this.body.hold({ x: 0, y: 1.2, z: 0 });
    this.ball = { kind: 'dead', t: 0 };
  }

  private stepTip() {
    if (this.phaseT < 1.2) return;
    const c0 = this.players[4];
    const c1 = this.players[9];
    const win = this.rnd() < 0.5 + (c0.def.heightM - c1.def.heightM) * 2 ? 0 : 1;
    const winner = this.players[win * 5 + 0];
    this.log(`${this.quarter}쿼터 시작 — 점프볼은 ${this.teams[win].abbr}`, win);
    this.offense = win;
    this.give(winner, 'advance');
    this.shotClock = 24;
  }

  // ---- offense / defense -------------------------------------------------------------
  private spotFor(p: SimPlayer): [number, number] {
    const hoop = attackHoop(p.team);
    const d = dirOf(p.team);
    const [back, z] = SPOTS[p.slot];
    return [hoop.x - d * back, z];
  }

  private stepOffense(dt: number) {
    const h = this.holder;
    if (!h) return;
    const hoop = attackHoop(h.team);
    const d = dirOf(h.team);
    const team = this.players.filter((p) => p.team === h.team);

    // Off-ball: run to spots, with an occasional cut to the rim.
    this.cutT -= dt;
    if (this.phase === 'half' && this.cutT <= 0) {
      const options = team.filter((p) => p !== h);
      this.cutter = this.rnd() < 0.55 ? options[Math.floor(this.rnd() * options.length)].id : -1;
      this.cutT = 2.5 + this.rnd() * 2.5;
    }
    for (const p of team) {
      if (p === h || (this.pnr && p.id === this.pnr.screener)) continue;
      let [sx, sz] = this.spotFor(p);
      if (this.phase === 'advance') sx = sx - d * 2; // trailing into the half court
      if (p.id === this.cutter && this.cutT > 1.2) {
        sx = hoop.x - d * 1.4;
        sz = p.z > 0 ? 1.0 : -1.0;
      }
      p.tx = sx;
      p.tz = sz;
      p.urgency = this.phase === 'advance' ? 0.9 : p.id === this.cutter ? 1 : 0.55;
      p.stance = false;
    }

    // Ball handler.
    if (h.action === 'none') {
      if (this.phase === 'advance') {
        const [sx, sz] = this.spotFor(h);
        h.tx = sx;
        h.tz = sz;
        h.urgency = 0.75;
        const across = d * h.x > -1; // over half court
        if ((across && Math.hypot(h.x - sx, h.z - sz) < 2.5) || this.phaseT > 8) {
          this.phase = 'half';
          this.phaseT = 0;
        }
      } else if (this.post && this.post.id === h.id) {
        this.stepPost(h, dt);
      } else if (this.afterFake !== null) {
        // After a pump fake: if he bit, go by him or rise into the space; if not, attack anyway.
        const bit = this.afterFake;
        this.afterFake = null;
        if (bit && this.rnd() < 0.5) this.shoot(h, 'jumper');
        else this.startDrive(h);
      } else if (this.afterDribble) {
        this.afterDribble = false;
        // Sometimes chain a second move (double crossover...), from the hand the ball is in now.
        if (this.dribbleChain < 2 && this.rnd() < 0.35) {
          this.dribbleChain++;
          this.dribbleMove(h, dribbleFor(DRIBBLE_MOVES[Math.floor(this.rnd() * DRIBBLE_MOVES.length)], h.hand));
        } else {
          this.dribbleChain = 0;
          this.startDrive(h);
        }
      } else if (this.pnr && this.pnr.handler === h.id && this.pnr.stage === 'set') {
        // Waiting for the screen: hold the spot, dribbling.
        h.tx = h.x;
        h.tz = h.z;
        h.urgency = 0.4;
      } else if (this.driving) {
        h.tx = hoop.x - d * 0.9;
        h.tz = hoop.z + (h.z > 0 ? 0.4 : -0.4);
        h.urgency = 1;
        // Reach-in / blocking foul by a defender in contact with the driver.
        for (const q of this.players) {
          if (q.team === h.team || q.action !== 'none' || Math.hypot(q.x - h.x, q.z - h.z) > 1.0) continue;
          if (this.rnd() < dt * 0.15 * (1.2 - q.def.r.def / 150)) {
            this.callFoul(q, h, false);
            return;
          }
        }
        // Off a screen: round it first, close enough to rub shoulders with the screener.
        const via = this.pnr?.handler === h.id ? this.pnr.via : null;
        if (via) {
          if (Math.hypot(h.x - via.x, h.z - via.z) < 0.7) this.pnr!.via = null;
          else {
            h.tx = via.x;
            h.tz = via.z;
          }
        }
        // Drive and dish: when a defender steps into the path (or the roller / popper comes
        // open), give it to the best open teammate.
        if (this.phaseT > 0.5 && this.rnd() < dt * 4) {
          const blocked = this.players.some((q) => {
            if (q.team === h.team) return false;
            const qx = q.x - h.x;
            const qz = q.z - h.z;
            const dq = Math.hypot(qx, qz);
            return dq < 1.4 && (qx * (hoop.x - h.x) + qz * (hoop.z - h.z)) / ((Math.hypot(hoop.x - h.x, hoop.z - h.z) || 1) * (dq || 1)) > 0.5;
          });
          const sc = this.pnr?.handler === h.id && this.pnr.stage !== 'set' ? this.players[this.pnr.screener] : null;
          // The roller is open once he has beaten his man to the rim (rolled behind him): then
          // the pass goes over the top, a defender a step away or not. A popper needs room.
          const scNeed = this.pnr?.pop ? 1.6 : 0.6;
          let scReady = false;
          if (sc && sc.action !== 'screen') {
            if (this.pnr!.pop) scReady = isThree(sc.x, sc.z, hoop) && this.openness(sc) > scNeed;
            else {
              const sd = this.defenderOf(sc);
              const scD = Math.hypot(sc.x - hoop.x, sc.z - hoop.z);
              scReady = scD < 3.5 && Math.hypot(sd.x - hoop.x, sd.z - hoop.z) > scD + 0.6 && this.openness(sc) > scNeed;
            }
          }
          // Off a screen, a good handler keeps his dribble alive a beat for the roller instead
          // of giving it up to the first defender who shows.
          const waitRoll = !!sc && !scReady && !this.pnr!.pop && (this.pnr!.stage === 'use' || this.pnr!.t < 0.9);
          if ((blocked && !waitRoll) || scReady) {
            let best: SimPlayer | null = null;
            let bestS = -1;
            for (const q of this.players) {
              if (q.team !== h.team || q === h) continue;
              const open = this.openness(q);
              if (q === sc ? !scReady : open < 1.6) continue;
              const c = this.makeChance(q);
              // A roller catching on the move at the rim finishes far better than a standing
              // shot from the same spot (~1.3 points a try vs ~1.1 for an open corner three).
              const sv = c.chance * (c.three ? 3 : 2) + open * 0.1 + (q === sc && !this.pnr!.pop ? 0.7 : 0);
              if (sv > bestS) [best, bestS] = [q, sv];
            }
            if (best) {
              const kind = best === sc ? (this.pnr!.pop ? '팝아웃 패스' : '롤 패스') : '킥아웃 패스';
              this.log(`${h.def.name} → ${best.def.name} ${kind}`, h.team);
              this.driving = false;
              this.pass(h, best);
              return;
            }
          }
        }
        const dist = Math.hypot(h.x - hoop.x, h.z - hoop.z);
        const f = this.driveFinish;
        const speed = Math.hypot(h.vx, h.vz);
        if (f === 'jumper' || f === 'fadeaway') {
          // Pull-up: come down to the speed the pull-up is keyed for (a fadeaway needs a stop
          // to lean back from), then hop into the jump stop and go up.
          // Pull-up or fadeaway is read once, on entering the shooting zone: a defender right
          // on the hip means lean away from him; otherwise stop and rise over him.
          if (this.pullFade === null && dist < 8) this.pullFade = this.openness(h) < 0.9;
          const fade = this.pullFade ?? false;
          const sc = h.def.heightM / 1.81;
          const want = fade ? 1 : PULLUP_ENTRY * sc;
          if (dist < 5.4 + Math.max(0, speed * speed - want * want) / (2 * BRAKE) + 0.6) h.urgency = Math.min(h.urgency, want / this.topSpeed(h));
          if (fade && dist < 5.4 + (speed * speed) / (2 * BRAKE) + 0.3) {
            h.tx = h.x;
            h.tz = h.z;
          }
          if (dist < 6.2 && (fade ? speed < 1 : speed < want + 0.4)) this.shoot(h, fade ? 'fadeaway' : speed > 1.5 ? 'pullup' : 'jumper');
        } else {
          // Run-in finishes are keyed for a drive at DRIVE_ENTRY: ease to that speed on the way in.
          const trigger = f === 'floater' ? 4.2 : f === 'dunk' ? 2.4 : 2.2;
          if (dist < trigger + 2.5) h.urgency = Math.min(1, (DRIVE_ENTRY * (h.def.heightM / 1.81)) / this.topSpeed(h));
        }
        if (f === 'dunk' && dist < 2.4) this.shoot(h, 'dunk');
        else if (f === 'layup' && dist < 2.2) this.shoot(h, this.layupFor(h));
        else if (f === 'floater' && dist < 4.2 && dist > 2.6) this.shoot(h, 'floater');
        else if (dist < 1.6) this.shoot(h, this.layupFor(h));
        else if (this.phaseT > 3) this.driving = false;
      } else {
        // Hold near the spot, small dribble moves. In triple threat: hold still, low.
        if (h.triple) {
          h.tx = h.x;
          h.tz = h.z;
          h.stance = true;
        }
        this.decideT -= dt;
        if (this.decideT <= 0) this.decide(h);
      }
    }

    this.stepPnr(dt);
    this.defend();
  }

  /** Coaching call: how `team` defends the pick-and-roll from now on. */
  setCoverage(team: 0 | 1, c: Coverage) {
    if (this.coverage[team] === c) return;
    this.coverage[team] = c;
    this.log(`${this.teams[team].abbr} 수비 전술 변경: 픽앤롤 ${COVERAGE_LABEL[c]}`, team);
  }

  // ---- substitutions -----------------------------------------------------------------
  /** Energy and minutes: the floor drains (more for those running hard), the bench recovers. */
  private stepEnergy(dt: number) {
    const live = this.phase === 'advance' || this.phase === 'half' || this.phase === 'shot' || this.phase === 'loose';
    if (!live) return;
    for (const team of [0, 1] as const) {
      for (const def of this.roster(team)) {
        const s = this.state(def);
        const p = this.players.find((q) => q.def === def);
        if (p) {
          const effort = Math.min(1, Math.hypot(p.vx, p.vz) / 6);
          s.energy = Math.max(0, s.energy - dt * (0.0009 + 0.0018 * effort));
          s.secs += dt;
        } else s.energy = Math.min(1, s.energy + dt * 0.0022);
      }
    }
  }

  /**
   * Make the substitutions at a dead ball: the manager's queued ones, a player who has
   * fouled out, and (with auto subs on) the computer coach's: rest the tired, sit players
   * in foul trouble, bring rested starters back.
   */
  private runSubs(keep?: number) {
    for (const team of [0, 1] as const) {
      // The manager's calls first.
      for (const sub of this.pendingSubs.filter((s) => s.team === team)) {
        const p = this.players.find((q) => q.def === sub.out);
        if (p && p.id !== keep && !this.onCourt(sub.in) && !this.state(sub.in).fouledOut) {
          this.swapIn(p, sub.in);
          this.managerIn.add(sub.in);
        }
      }
      for (let i = this.pendingSubs.length - 1; i >= 0; i--) if (this.pendingSubs[i].team === team) this.pendingSubs.splice(i, 1);
      for (const p of this.players.filter((q) => q.team === team && q.id !== keep)) {
        const s = this.state(p.def);
        const forced = s.fouledOut;
        if (!forced && !this.autoSubs[team]) continue;
        const trouble = s.stats.pf >= Math.min(FOUL_OUT - 1, this.quarter + 1) && !(this.quarter >= 4 && this.clock < 300);
        const tired = s.energy < 0.55;
        const isStarter = this.teams[team].starters.includes(p.def);
        // A starter rested enough to come back for the bench player in his spot.
        const starterBack = !isStarter && !this.managerIn.has(p.def) ? this.teams[team].starters.find((d) => !this.onCourt(d) && !this.state(d).fouledOut && this.state(d).energy > 0.85 && d.pos === p.def.pos) : undefined;
        if (!forced && !tired && !trouble && !starterBack) continue;
        const inn = starterBack ?? this.bestOffBench(team, p.def, forced);
        if (inn) this.swapIn(p, inn);
      }
    }
  }

  /** Who comes off the bench for `out`: same position first, then the freshest good player. */
  private bestOffBench(team: 0 | 1, out: PlayerDef, mustGo: boolean): PlayerDef | undefined {
    const order: Record<string, number> = { PG: 0, SG: 1, SF: 2, PF: 3, C: 4 };
    let best: PlayerDef | undefined;
    let bestS = -1;
    for (const d of this.roster(team)) {
      const s = this.state(d);
      if (this.onCourt(d) || s.fouledOut || (s.energy < 0.7 && !mustGo)) continue;
      const r = d.r;
      const quality = (r.three + r.mid + r.inside + r.pass + r.reb + r.speed + r.def) / 700;
      const fit = 1 - Math.abs(order[d.pos] - order[out.pos]) * 0.3;
      const sc = fit + quality * 0.6 + s.energy * 0.4;
      if (sc > bestS) [best, bestS] = [d, sc];
    }
    return best;
  }

  private swapIn(p: SimPlayer, inn: PlayerDef) {
    const out = p.def;
    this.managerIn.delete(out);
    p.def = inn;
    p.stats = this.state(inn).stats;
    p.action = 'none';
    p.move = null;
    p.stance = false;
    p.triple = false;
    p.contest = null;
    p.stunT = 0;
    if (this.pnr && (this.pnr.handler === p.id || this.pnr.screener === p.id)) this.endPnr();
    this.log(`교체: ${out.name} → ${inn.name}`, p.team);
  }

  // ---- fouls and free throws ---------------------------------------------------------
  /**
   * A defensive foul by `by` on `on`. Shooting fouls are followed by free throws by the
   * caller; others give free throws in the bonus, else the ball out of bounds on the side.
   */
  private callFoul(by: SimPlayer, on: SimPlayer, shooting: boolean) {
    by.stats.pf++;
    this.teamFouls[by.team]++;
    if (by.stats.pf >= FOUL_OUT) {
      this.state(by.def).fouledOut = true;
      this.log(`${by.def.name} ${FOUL_OUT}반칙 퇴장`, by.team);
    }
    const tf = this.teamFouls[by.team];
    this.log(`파울! ${by.def.name} (${shooting ? '슈팅 파울' : '개인 파울'}, 팀파울 ${tf}${tf >= BONUS_AT ? ' · 보너스' : ''})`, by.team);
    if (shooting) return;
    this.driving = false;
    this.endPnr();
    if (tf >= BONUS_AT) this.startFreeThrows(on, 2);
    else {
      this.sideOut = on.id;
      this.ball = { kind: 'dead', t: 0 };
      this.body.hold(this.ballHand(on));
      this.phase = 'foul';
      this.phaseT = 0;
    }
  }

  /** Dead ball after a foul: everyone stops, then the fouled team inbounds where it was. */
  private stepFoulPause() {
    for (const p of this.players) {
      p.tx = p.x;
      p.tz = p.z;
      p.stance = false;
    }
    if (this.phaseT > 1.4 && this.sideOut !== null) {
      const p = this.players[this.sideOut];
      this.sideOut = null;
      this.shotClock = Math.max(this.shotClock, 14);
      this.give(p, 'half');
    }
  }

  private startFreeThrows(shooter: SimPlayer, n: number, andOne = false) {
    this.ft = { shooter: shooter.id, left: n, total: n };
    this.shotFoul = null;
    this.offense = shooter.team;
    this.ball = { kind: 'dead', t: 0 };
    this.phase = 'ft';
    this.phaseT = 0;
    this.driving = false;
    this.endPnr();
    this.log(`${shooter.def.name} 자유투 ${n}개${andOne ? ' (앤드원)' : ''}`, shooter.team);
  }

  /** Free throw percentage from the shooter's touch (three and mid-range): ~60-90%. */
  ftChance(p: SimPlayer): number {
    return Math.max(0.5, Math.min(0.92, 0.35 + (p.def.r.three + p.def.r.mid) / 400));
  }

  /** Line up: shooter at the line, the lane spots (defence nearest the rim), the rest behind the arc. */
  private stepFreeThrows() {
    const f = this.ft;
    if (!f) return;
    const s = this.players[f.shooter];
    const hoop = attackHoop(s.team);
    const d = dirOf(s.team);
    const ftDist = COURT.ftLineFromBaselineM - HOOP.rimCenterFromBaselineM;
    const lane = COURT.laneWidthM / 2 + 0.35;
    if (s.action === 'none') {
      s.tx = hoop.x - d * (ftDist + 0.25);
      s.tz = hoop.z;
      s.urgency = 0.6;
    }
    const off = this.players.filter((p) => p.team === s.team && p !== s);
    const def = this.players.filter((p) => p.team !== s.team);
    const spot = (along: number, side: number): [number, number] => [hoop.x - d * along, hoop.z + side * lane];
    const spots: [SimPlayer[], [number, number][]][] = [
      [def, [spot(1.0, 1), spot(1.0, -1), spot(2.9, 1), [hoop.x - d * 7.6, 3], [hoop.x - d * 7.6, -3]]],
      [off, [spot(1.95, 1), spot(1.95, -1), [hoop.x - d * 7.4, 5], [hoop.x - d * 7.9, -5]]],
    ];
    for (const [ps, sp] of spots) {
      ps.forEach((p, i) => {
        if (p.action !== 'none') return;
        [p.tx, p.tz] = sp[i];
        p.urgency = 0.6;
        p.stance = false;
      });
    }
    // Shoot once everyone is set and the shooter has had his moment.
    if (this.ball.kind === 'dead' && s.action === 'none' && this.phaseT > 1.8) {
      const make = this.rnd() < this.ftChance(s);
      const ang = this.rnd() * Math.PI * 2;
      const offR = make ? this.rnd() * 0.05 : RIM_R * (1.02 + this.rnd() * 0.3);
      const target = { x: hoop.x + Math.cos(ang) * offR, y: hoop.y, z: hoop.z + Math.sin(ang) * offR };
      const T = 0.95;
      s.facing = Math.atan2(hoop.x - s.x, hoop.z - s.z);
      this.startMove(s, 'freethrow', movePlan('freethrow', s.x, s.z, hoop, s.def.heightM));
      this.ball = { kind: 'shot', shooter: s.id, t: -MOVE_TIMING.freethrow.release, dur: T, three: false, touched: false, move: 'freethrow', ft: true };
      this.pendingShot = { target, T, dunk: null };
      s.stats.fta++;
    }
  }

  private freeThrowDone(s: SimPlayer, made: boolean) {
    const f = this.ft!;
    f.left--;
    const n = f.total - f.left;
    if (made) {
      this.score[s.team]++;
      s.stats.pts++;
      s.stats.ftm++;
    }
    this.log(`${s.def.name} 자유투 ${made ? '성공' : '실패'} (${n}/${f.total})${made ? `  ${this.score[0]}:${this.score[1]}` : ''}`, s.team);
    if (f.left > 0) {
      this.ball = { kind: 'dead', t: 0 };
      this.phaseT = 0.6;
      return;
    }
    this.ft = null;
    if (made) {
      // Last one in: the other team takes it out.
      this.offense = (1 - s.team) as 0 | 1;
      this.ball = { kind: 'dead', t: 0 };
      this.phase = 'made';
      this.phaseT = 0;
    } else {
      // Last one off the rim: live ball.
      this.ball = { kind: 'loose', t: 0, lastTeam: s.team };
      this.phase = 'loose';
      this.phaseT = 0;
    }
  }

  // ---- pick-and-roll -----------------------------------------------------------------
  /** The defender guarding an offensive player (following switches). */
  private defenderOf(off: SimPlayer): SimPlayer {
    const slot = this.marks.indexOf(off.slot);
    return this.players[(1 - off.team) * 5 + slot];
  }
  /** The offensive player a defender guards. */
  private manOf(def: SimPlayer): SimPlayer {
    return this.players[(1 - def.team) * 5 + this.marks[def.slot]];
  }

  private startPnr(h: SimPlayer): boolean {
    h.triple = false;
    h.stance = false;
    // A big comes to screen: the nearest centre or power forward.
    let best: SimPlayer | null = null;
    for (const q of this.players) {
      if (q.team !== h.team || q === h || (q.def.pos !== 'C' && q.def.pos !== 'PF')) continue;
      if (!best || Math.hypot(q.x - h.x, q.z - h.z) < Math.hypot(best.x - h.x, best.z - h.z)) best = q;
    }
    if (!best) return false;
    const hoop = attackHoop(h.team);
    // Screen on the side towards the middle of the floor, so the drive goes to the middle.
    const ux = hoop.x - h.x;
    const uz = hoop.z - h.z;
    const rightZ = -ux; // z of the handler's right (perp of the hoop direction)
    const side: 1 | -1 = (rightZ * -h.z >= 0 ? 1 : -1) as 1 | -1;
    this.pnr = { handler: h.id, screener: best.id, side, stage: 'set', t: 0, pop: best.def.r.three >= 70 && this.rnd() < 0.6, screened: false, via: null };
    this.pnrStats.screens[h.team]++;
    this.log(`${best.def.name}, ${h.def.name}에게 스크린 (픽앤롤)`, h.team);
    return true;
  }

  private endPnr() {
    if (!this.pnr) return;
    const sc = this.players[this.pnr.screener];
    if (sc.action === 'screen') sc.action = 'none';
    this.pnr = null;
  }

  private stepPnr(dt: number) {
    const r = this.pnr;
    if (!r) return;
    r.t += dt;
    const h = this.players[r.handler];
    const sc = this.players[r.screener];
    const holder = this.holder;
    // Over once someone else has the ball (the roller included: he plays on from there).
    if ((holder && holder !== h) || r.t > 6 || this.phase !== 'half') {
      this.endPnr();
      return;
    }
    const hoop = attackHoop(h.team);
    const D = this.defenderOf(h);
    let ux = hoop.x - h.x;
    let uz = hoop.z - h.z;
    const ul = Math.hypot(ux, uz) || 1;
    ux /= ul;
    uz /= ul;
    // The handler's right, then the screen side.
    const px = -uz * r.side;
    const pz = ux * r.side;
    if (r.stage === 'set') {
      // Shoulder to shoulder with the handler's defender, on the screen side.
      const spot = { x: D.x + px * 0.55 - ux * 0.1, z: D.z + pz * 0.55 - uz * 0.1 };
      sc.tx = spot.x;
      sc.tz = spot.z;
      sc.urgency = 0.85;
      sc.stance = false;
      if ((Math.hypot(sc.x - spot.x, sc.z - spot.z) < 0.35 && Math.hypot(sc.vx, sc.vz) < 1) || r.t > 3.5) {
        r.stage = 'use';
        r.t = 0;
        sc.action = 'screen';
        sc.actionT = 0;
        sc.stance = true;
        sc.vx = sc.vz = 0;
        // The handler goes, brushing past the screen.
        if (this.holder === h && h.action === 'none') {
          this.startDrive(h);
          r.via = { x: sc.x + px * 0.75 + ux * 0.9, z: sc.z + pz * 0.75 + uz * 0.9 };
        }
        if (this.coverage[1 - h.team] === 'switch') {
          const a = this.marks.indexOf(h.slot);
          const b = this.marks.indexOf(sc.slot);
          [this.marks[a], this.marks[b]] = [this.marks[b], this.marks[a]];
          this.pnrStats.switches[h.team]++;
          this.log(`수비 스위치`, (1 - h.team) as 0 | 1);
        }
      }
      return;
    }
    if (r.stage === 'use') {
      // A defender chasing the handler through the screener gets caught on it.
      if (!r.screened && this.coverage[1 - h.team] !== 'switch') {
        const ax = h.x - D.x;
        const az = h.z - D.z;
        const len2 = ax * ax + az * az || 1;
        const k = Math.max(0, Math.min(1, ((sc.x - D.x) * ax + (sc.z - D.z) * az) / len2));
        const cx = D.x + ax * k - sc.x;
        const cz = D.z + az * k - sc.z;
        if (Math.hypot(cx, cz) < 0.6 && Math.hypot(D.x - sc.x, D.z - sc.z) < 1.6) {
          r.screened = true; // one try per screen: caught on it, or fought over it
          // A big screener catches more; a good defender fights over more (~40-75%).
          const p = 0.55 + (sc.def.heightM - 2.0) * 0.8 - (D.def.r.def - 70) / 120;
          if (this.rnd() < Math.max(0.25, Math.min(0.85, p))) {
            D.stunT = Math.max(D.stunT, 0.7 + (sc.def.heightM - 1.9) * 0.6);
            this.pnrStats.caught[h.team]++;
            this.log(`${D.def.name}, ${sc.def.name}의 스크린에 걸렸다`, h.team);
          } else this.log(`${D.def.name}, 스크린을 뚫고 따라붙었다`, (1 - h.team) as 0 | 1);
        }
      }
      if (r.t > 0.6) {
        r.stage = 'roll';
        r.t = 0;
        sc.action = 'none';
        sc.stance = false;
      }
      return;
    }
    // Roll to the rim on the screen side, or pop out to the arc.
    const ang = Math.atan2(sc.z - hoop.z, sc.x - hoop.x);
    const dist = r.pop ? 7.0 : 1.4;
    sc.tx = hoop.x + Math.cos(ang) * dist;
    sc.tz = Math.max(-HALF_W + 0.6, Math.min(HALF_W - 0.6, hoop.z + Math.sin(ang) * dist));
    sc.urgency = 1;
    sc.stance = false;
  }

  /** Flat-out running speed (m/s). */
  private topSpeed(p: SimPlayer): number {
    // Tired legs lose a step.
    return (3.2 + (p.def.r.speed / 100) * 3.8) * (0.85 + 0.15 * this.state(p.def).energy);
  }

  private openness(p: SimPlayer): number {
    let best = 99;
    for (const q of this.players) if (q.team !== p.team) best = Math.min(best, Math.hypot(q.x - p.x, q.z - p.z));
    return best;
  }

  /** Chance that a shot from p's spot goes in (used for decisions and the aim error). */
  makeChance(p: SimPlayer): { chance: number; three: boolean } {
    const hoop = attackHoop(p.team);
    const dist = Math.hypot(p.x - hoop.x, p.z - hoop.z);
    const three = isThree(p.x, p.z, hoop);
    const r = p.def.r;
    let base: number;
    if (dist < 2.2) base = 0.4 + r.inside / 500; // ~0.56
    else if (!three) base = 0.32 + r.mid / 600 - (dist - 2.2) * 0.012;
    else base = 0.16 + r.three / 500 - Math.max(0, dist - 7.4) * 0.05;
    const open = this.openness(p);
    const contest = (open - 1.8) * (dist < 2.2 ? 0.12 : 0.05);
    base += Math.max(dist < 2.2 ? -0.2 : -0.12, Math.min(0.06, contest));
    // Tired legs, short shots.
    base *= 0.88 + 0.12 * this.state(p.def).energy;
    return { chance: Math.max(0.05, Math.min(0.85, base)), three };
  }

  private decide(h: SimPlayer) {
    this.decideT = 0.6 + this.rnd() * 0.9;
    const { chance, three } = this.makeChance(h);
    const value = chance * (three ? 3 : 2);
    const open = this.openness(h);
    // A good look but a defender up close: show it and see if he flies by.
    if (!this.fakedThisTrip && value > 0.9 && open < 1.2 && this.shotClock > 6 && this.rnd() < 0.12) {
      this.fakedThisTrip = true;
      this.pumpFake(h);
      return;
    }
    // Shot selection. Open threes are taken, but not every time they are there; a clean
    // mid-range look or anything at the rim more readily; contested ones rarely.
    const hp = attackHoop(h.team);
    const dRim = Math.hypot(h.x - hp.x, h.z - hp.z);
    // Less picky as the shot clock runs down.
    const urgency = this.shotClock < 12 ? 1.6 : 1;
    const takeIt = urgency * (dRim < 3 ? 0.6 : three ? (open > 2 ? 0.6 : open > 1.6 ? 0.3 : 0.05) : open > 1.8 ? 0.2 : 0.05);
    if (this.shotClock < 3.5 || (value > 0.85 && this.rnd() < takeIt)) {
      this.shoot(h);
      return;
    }
    // Triple threat against a defender close enough to bother: jab at him once.
    const d0 = this.defenderOf(h);
    const dd = Math.hypot(d0.x - h.x, d0.z - h.z);
    if (h.triple && !this.jabbed && dd < 2.2 && this.rnd() < 0.22) {
      this.jabbed = true;
      this.jabStep(h);
      return;
    }
    // Attack a closeout (or a beaten defender): catch and go, before the defence sets.
    if (h.triple && (dd > 1.2 || d0.stunT > 0) && dRim < 8.5 && this.rnd() < 0.1 + h.def.r.speed / 600) {
      this.startDrive(h);
      return;
    }
    // Feed the post: a big sealed on the block with his man behind him.
    for (const q of this.players) {
      if (q.team !== h.team || q === h || (q.def.pos !== 'C' && q.def.pos !== 'PF')) continue;
      const hp = attackHoop(h.team);
      const qd = Math.hypot(q.x - hp.x, q.z - hp.z);
      const dq = this.defenderOf(q);
      const fronted = Math.hypot(dq.x - hp.x, dq.z - hp.z) > qd; // defender between ball and him
      if (qd < 4.4 && !fronted && this.phaseT > 1 && this.rnd() < 0.02 + q.def.r.inside / 2500) {
        this.log(`${h.def.name} → ${q.def.name} 포스트 엔트리`, h.team);
        this.pass(h, q);
        return;
      }
    }
    // Call a pick-and-roll from the top of the floor.
    if (!this.pnr && this.phaseT > 1.5 && Math.hypot(h.x - attackHoop(h.team).x, h.z - attackHoop(h.team).z) > 6 && this.rnd() < 0.3) {
      if (this.startPnr(h)) return;
    }
    // Late in the clock, go make something happen.
    const late = this.shotClock < 8 ? 0.35 : 0;
    if (this.rnd() < 0.14 + h.def.r.inside / 600 + late && this.phaseT > 1) {
      // Often set the drive up with a dribble move first.
      if (this.rnd() < 0.55) {
        // The version that starts in the hand the ball is in (right -> left or left -> right).
        this.dribbleMove(h, dribbleFor(DRIBBLE_MOVES[Math.floor(this.rnd() * DRIBBLE_MOVES.length)], h.hand));
        return;
      }
      this.startDrive(h);
      return;
    }
    this.passOrReset(h);
  }

  /**
   * Which layup: off the right foot with the left hand on the left side of the rim, and a
   * euro step when a defender is standing in the way of the last steps.
   */
  private layupFor(h: SimPlayer): MoveName {
    const hoop = attackHoop(h.team);
    const ux = hoop.x - h.x;
    const uz = hoop.z - h.z;
    const l = Math.hypot(ux, uz) || 1;
    // Left side of the rim as the attack sees it (facing the baseline down the court): the
    // court's own left, not the line from the player to the rim (that has no side).
    const leftSide = (h.z - hoop.z) * -dirOf(h.team) > 0.3;
    const inTheWay = this.players.some((q) => {
      if (q.team === h.team) return false;
      const qx = q.x - h.x;
      const qz = q.z - h.z;
      const d = Math.hypot(qx, qz);
      return d < 2 && (qx * ux + qz * uz) / (l * (d || 1)) > 0.7;
    });
    if (inTheWay && this.rnd() < 0.55 + (h.def.r.speed - 70) / 100) return leftSide ? 'eurostepL' : 'eurostep';
    return leftSide ? 'layupL' : 'layup';
  }

  /**
   * Posting up: back down a step at a time (back to the basket), then go to a move: a hook
   * over the defender, a drop step round him, or a turnaround jumper. Too long or too
   * crowded and it goes back out.
   */
  private stepPost(h: SimPlayer, dt: number) {
    const p = this.post!;
    p.t += dt;
    const hoop = attackHoop(h.team);
    const dist = Math.hypot(h.x - hoop.x, h.z - hoop.z);
    if (dist > 2.1) {
      h.tx = h.x + ((hoop.x - h.x) / dist) * 0.5;
      h.tz = h.z + ((hoop.z - h.z) / dist) * 0.5;
      h.urgency = 0.16;
    } else {
      h.tx = h.x;
      h.tz = h.z;
    }
    h.stance = true; // low, wide, sitting into the defender
    if (p.t < p.until && dist > 1.9) return;
    h.stance = false;
    this.post = null;
    if (this.shotClock < 2 || this.rnd() < 0.12) {
      this.passOrReset(h);
      return;
    }
    // Which way: the side of the lane decides the hand (the middle is the hook's way).
    const side = (h.z - hoop.z) * -dirOf(h.team) > 0 ? 'L' : '';
    const r = this.rnd();
    const hookP = 0.25 + h.def.r.inside / 250;
    const move = r < hookP ? 'hook' : r < hookP + 0.3 ? 'dropstep' : 'turnaround';
    this.shoot(h, `${move}${side}` as MoveName);
  }

  /** Jab step: a defender who reacts loses a little ground; the shooter stays in triple threat. */
  private jabStep(h: SimPlayer) {
    this.startMove(h, 'jab', movePlan('jab', h.x, h.z, attackHoop(h.team), h.def.heightM));
    const d = this.defenderOf(h);
    const bit = Math.hypot(d.x - h.x, d.z - h.z) < 2.2 && this.rnd() < 0.5 - d.def.r.def / 300;
    if (bit) d.stunT = Math.max(d.stunT, 0.45);
    this.decideT = 0.15;
    this.log(`${h.def.name}의 잽 스텝${bit ? ` — ${d.def.name}가 물러섰다` : ''}`, h.team);
  }

  /** Shot fake: the defender may leave his feet (a contest jump at nothing) and lose a beat. */
  private pumpFake(h: SimPlayer) {
    this.startMove(h, 'pumpfake', movePlan('pumpfake', h.x, h.z, attackHoop(h.team), h.def.heightM));
    const d = this.defenderOf(h);
    let bit = false;
    if (Math.hypot(d.x - h.x, d.z - h.z) < 2.2 && d.action === 'none' && this.rnd() < 0.6 - d.def.r.def / 250) {
      bit = true;
      d.action = 'contest';
      d.actionT = 0;
      d.stance = false;
      d.contest = { of: h.id, aim: { x: h.x, y: h.def.heightM * 1.3, z: h.z }, jumpAt: 0.12 };
      d.stunT = Math.max(d.stunT, 1.0);
    }
    this.afterFake = bit;
    this.log(`${h.def.name}의 슛 페이크${bit ? ` — ${d.def.name}가 떴다!` : ''}`, h.team);
  }

  private dribbleMove(h: SimPlayer, move: MoveName) {
    h.triple = false;
    this.startMove(h, move, movePlan(move, h.x, h.z, attackHoop(h.team), h.def.heightM, { x: h.vx, z: h.vz }));
    this.afterDribble = true;
    // The on-ball defender may bite and lose a step.
    const d = this.defenderOf(h);
    let beat = '';
    if (Math.hypot(d.x - h.x, d.z - h.z) < 2.6 && this.rnd() < 0.45 + (h.def.r.speed - d.def.r.def) / 150) {
      d.stunT = 0.9 + this.rnd() * 0.4;
      beat = ` — ${d.def.name}를 제쳤다!`;
    }
    this.log(`${h.def.name}의 ${MOVE_LABEL[move]}${beat}`, h.team);
  }

  private startMove(h: SimPlayer, move: MoveName, plan: MovePlan) {
    // Post moves start back to the basket: the clip itself turns the body, so the player's
    // facing goes straight to the rim (the clip's 180 degrees keep the look unchanged).
    if (POST_MOVES.has(move)) h.facing = Math.atan2(plan.ux, plan.uz);
    h.action = 'move';
    h.move = move;
    h.moveSeq++;
    h.actionT = 0;
    h.movePlan = plan;
    const to = movePos(plan, move, MOVE_TIMING[move].dur);
    h.vx = h.vz = 0;
    h.tx = to.x;
    h.tz = to.z;
  }

  private startDrive(h: SimPlayer) {
    h.triple = false;
    h.stance = false;
    this.driving = true;
    this.pullFade = null;
    this.phaseT = 0;
    // How this drive will finish, decided up front.
    const canDunk = h.def.heightM >= 1.98 || h.def.r.inside >= 80;
    const r = this.rnd();
    const floatP = h.def.pos === 'PG' || h.def.pos === 'SG' ? 0.3 : 0.15;
    const dunkP = canDunk ? 0.35 : 0;
    this.driveFinish = r < dunkP ? 'dunk' : r < dunkP + floatP ? 'floater' : r < dunkP + floatP + 0.15 ? 'jumper' : 'layup';
    this.log(`${h.def.name}, 골밑으로 돌파`, h.team);
  }

  private passOrReset(h: SimPlayer) {
    // Pass to the most open teammate (weighted by how good their shot would be).
    let best: SimPlayer | null = null;
    let bestScore = -1;
    for (const q of this.players) {
      if (q.team !== h.team || q === h) continue;
      const c = this.makeChance(q);
      const s = c.chance * (c.three ? 3 : 2) + this.openness(q) * 0.08 + this.rnd() * 0.35;
      if (s > bestScore) {
        bestScore = s;
        best = q;
      }
    }
    if (best && this.rnd() < 0.8) this.pass(h, best);
    else {
      // Re-position the handler a little (putting it on the floor).
      h.triple = false;
      h.stance = false;
      const [sx, sz] = this.spotFor(h);
      h.tx = sx + (this.rnd() - 0.5) * 3;
      h.tz = Math.max(-HALF_W + 0.8, Math.min(HALF_W - 0.8, sz + (this.rnd() - 0.5) * 4));
      h.urgency = 0.5;
    }
  }

  /**
   * Pick the pass for the lane: over the top to a big near the rim with a defender in the
   * way (lob), long outlets overhead, under a defender's hands in the lane (bounce), else a
   * chest pass.
   */
  passKindFor(from: SimPlayer, to: SimPlayer): PassKind {
    const dist = Math.hypot(to.x - from.x, to.z - from.z);
    let lane = 99; // closest defender to the passing lane (middle part)
    for (const q of this.players) {
      if (q.team === from.team) continue;
      const t = ((q.x - from.x) * (to.x - from.x) + (q.z - from.z) * (to.z - from.z)) / (dist * dist || 1);
      if (t < 0.2 || t > 0.9) continue;
      lane = Math.min(lane, Math.hypot(q.x - (from.x + t * (to.x - from.x)), q.z - (from.z + t * (to.z - from.z))));
    }
    const hoop = attackHoop(to.team);
    if (Math.hypot(to.x - hoop.x, to.z - hoop.z) < 3 && lane < 1.6) return 'lob';
    if (dist > 10) return 'overhead';
    if (lane < 1.4 && dist < 8) return 'bounce';
    return 'chest';
  }

  private pass(from: SimPlayer, to: SimPlayer) {
    const dist = Math.hypot(to.x - from.x, to.z - from.z);
    const kind = this.passKindFor(from, to);
    // A lob floats, a bounce pass loses a little to the floor.
    const dur = (0.25 + dist / 13) * (kind === 'lob' ? 1.5 : kind === 'bounce' ? 1.15 : 1);
    // Steal check: a defender close to the passing lane (harder to get to a lob or a bounce).
    const hard = kind === 'lob' ? 0.35 : kind === 'bounce' ? 0.7 : 1;
    let steal: number | null = null;
    for (const q of this.players) {
      if (q.team === from.team) continue;
      const t = ((q.x - from.x) * (to.x - from.x) + (q.z - from.z) * (to.z - from.z)) / (dist * dist || 1);
      if (t < 0.2 || t > 0.95) continue;
      const px = from.x + t * (to.x - from.x);
      const pz = from.z + t * (to.z - from.z);
      const off = Math.hypot(q.x - px, q.z - pz);
      const chance = off < 0.9 ? (0.05 + (q.def.r.def / 100) * 0.12 - (from.def.r.pass / 100) * 0.06) * hard : 0;
      if (chance > 0 && this.rnd() < chance) steal = q.id;
    }
    // Thrown from the chest, from over the head, or pushed from the waist.
    const sc = from.def.heightM / 1.81;
    const fx = Math.sin(from.facing);
    const fz = Math.cos(from.facing);
    const y = (kind === 'lob' || kind === 'overhead' ? 2.0 : kind === 'bounce' ? 1.05 : 1.3) * sc;
    const s = { x: from.x + fx * 0.4 * sc, y, z: from.z + fz * 0.4 * sc };
    this.ball = { kind: 'pass', from: from.id, to: steal ?? to.id, t: 0, dur, sx: s.x, sy: s.y, sz: s.z, steal, pass: kind };
    from.action = 'pass';
    from.actionT = 0;
    from.passKind = kind;
    this.players[steal ?? to.id].passIn = true;
    this.lastPass = steal === null ? { from: from.id, t: this.time } : null;
    if (kind !== 'chest') this.log(`${from.def.name}의 ${PASS_LABEL[kind]}`, from.team);
  }

  private shoot(h: SimPlayer, forced?: MoveName) {
    const hoop = attackHoop(h.team);
    const dist = Math.hypot(h.x - hoop.x, h.z - hoop.z);
    const open = this.openness(h);
    const mc = this.makeChance(h);
    let chance = mc.chance;
    let three = mc.three;
    let move: MoveName = forced ?? 'jumper';
    if (!forced) {
      if (dist < 2.2) move = this.layupFor(h);
      else if (!three && dist < 6.5 && open < 1.5 && this.rnd() < 0.55) move = 'fadeaway';
      // A tight defender and a shooter's touch: step back to make room (often to the arc).
      else if (open < 1.4 && dist > 4.2 && this.rnd() < (Math.max(h.def.r.three, h.def.r.mid) - 55) / 120) move = 'stepback';
    }
    if (move === 'hook' || move === 'hookL') chance = Math.max(0.2, Math.min(0.62, 0.32 + h.def.r.inside / 400 + (open - 1.2) * 0.05));
    else if (move === 'turnaround' || move === 'turnaroundL') chance = Math.max(0.12, chance - 0.02);
    if (move === 'stepback') {
      const end = movePos(movePlan(move, h.x, h.z, hoop, h.def.heightM), move, MOVE_TIMING.stepback.release);
      three = isThree(end.x, end.z, hoop);
      // The space it makes against the harder footwork.
      chance = Math.max(0.05, chance + 0.04 - (three && !mc.three ? 0.06 : 0));
    }
    if (move === 'dunk') chance = 0.92;
    else if (move === 'floater') chance = Math.max(0.2, Math.min(0.62, 0.3 + h.def.r.inside / 400 + (open - 1.5) * 0.04));
    else if (move === 'fadeaway') chance = Math.min(0.6, chance + 0.05);
    else if (RIM_FINISH.has(move)) chance = Math.max(0.35, chance + (move.startsWith('euro') ? 0.06 : 0));

    const timing = MOVE_TIMING[move];
    const ux = (hoop.x - h.x) / (dist || 1);
    const uz = (hoop.z - h.z) / (dist || 1);
    this.startMove(h, move, movePlan(move, h.x, h.z, hoop, h.def.heightM, { x: h.vx, z: h.vz }));
    const c = this.contestShot(h, timing.release);
    this.phase = 'shot';
    this.phaseT = 0;
    this.driving = false;

    // Shooting foul: a contest close enough to get a body or an arm on the shooter. More on
    // drives to the rim; a fouled shot goes in less often (an and-one when it does).
    this.shotFoul = null;
    if (c && c.contest?.jumpAt !== null) {
      const cd = Math.hypot(c.x - h.x, c.z - h.z);
      const rim = RIM_FINISH.has(move) || move === 'floater' || move === 'hook' || move === 'hookL';
      const p = (rim ? 0.17 : 0.07) * (cd < 1.2 ? 1.3 : 0.8) * (1.15 - c.def.r.def / 200);
      if (this.rnd() < p) {
        this.shotFoul = c.id;
        chance *= 0.55;
      }
    }
    const make = this.rnd() < chance;
    // Aim: a make aims at the rim centre, a miss lands on the rim.
    const ang = this.rnd() * Math.PI * 2;
    const off = make ? this.rnd() * 0.04 : RIM_R * (1.02 + this.rnd() * 0.35);
    const target = { x: hoop.x + Math.cos(ang) * off, y: hoop.y, z: hoop.z + Math.sin(ang) * off };
    const T = move === 'floater' || move === 'hook' || move === 'hookL' ? 0.95 + dist * 0.06 : move === 'dunk' ? 0.3 : RIM_FINISH.has(move) ? 0.5 : 0.7 + dist * 0.075;
    this.ball = { kind: 'shot', shooter: h.id, t: -timing.release, dur: T, three, touched: false, move };
    this.pendingShot = { target, T, dunk: move === 'dunk' ? { make, ux, uz } : null };
    h.stats.fga++;
    if (three) h.stats.tpa++;
    const kind = three && move === 'jumper' ? '3점슛' : MOVE_LABEL[move];
    this.log(`${h.def.name}의 ${kind}…`, h.team);
  }
  private pendingShot: { target: V3; T: number; dunk: { make: boolean; ux: number; uz: number } | null } | null = null;

  private stepShotPositions() {
    const b = this.ball;
    if (b.kind !== 'shot') return;
    const shooter = this.players[b.shooter];
    const hoop = attackHoop(shooter.team);
    const d = dirOf(shooter.team);
    for (const p of this.players) {
      if (p === shooter) continue;
      if (p.team === shooter.team) {
        if (p.slot >= 3) {
          p.tx = hoop.x - d * 1.8;
          p.tz = p.slot === 3 ? 1.5 : -1.5;
          p.urgency = 0.9;
        }
      } else {
        // Box out: between the matched player and the rim.
        const man = this.manOf(p);
        const ax = hoop.x - man.x;
        const az = hoop.z - man.z;
        const l = Math.hypot(ax, az) || 1;
        p.tx = man.x + (ax / l) * 0.9;
        p.tz = man.z + (az / l) * 0.9;
        p.urgency = 0.8;
        // Once he is on his man: low, wide, seat into him, arms out to hold the space.
        p.boxOut = p.action === 'none' && Math.hypot(p.x - man.x, p.z - man.z) < 1.6;
        p.stance = p.boxOut;
      }
    }
    if (shooter.actionT > 1) shooter.tx = shooter.x;
  }

  private defend() {
    const h = this.holder;
    const hoopDef = attackHoop(this.offense); // the basket the defense protects
    for (const p of this.players) {
      if (p.team === this.offense || p.action === 'contest') continue;
      const man = this.manOf(p);
      const onBall = man === h;
      const posted = this.post?.id === man.id;
      const gap = posted ? 0.62 : onBall ? 1.1 : 1.5 + Math.min(2, Math.hypot(man.x - hoopDef.x, man.z - hoopDef.z) * 0.12);
      const ax = hoopDef.x - man.x;
      const az = hoopDef.z - man.z;
      const l = Math.hypot(ax, az) || 1;
      let tx = man.x + (ax / l) * gap;
      let tz = man.z + (az / l) * gap;
      // Help: sag toward the ball if the handler is driving.
      if (h && this.driving && !onBall && p.slot >= 3) {
        tx = (tx + h.x) / 2;
        tz = (tz + h.z) / 2;
      }
      // Pick-and-roll coverage for the screener's defender.
      const r = this.pnr;
      if (r && r.stage !== 'set' && man.id === r.screener) {
        const cov = this.coverage[p.team];
        const hd = this.players[r.handler];
        if (cov === 'drop') {
          // Sag to the paint, between the ball and the rim; when the handler gets into the
          // paint, step up to stop the ball (and leave the roller behind).
          const bx = hd.x - hoopDef.x;
          const bz = hd.z - hoopDef.z;
          const bl = Math.hypot(bx, bz) || 1;
          const at = bl < 5.8 ? Math.max(0.6, bl - 1.0) : 3.2;
          tx = hoopDef.x + (bx / bl) * at;
          tz = hoopDef.z + (bz / bl) * at;
        } else if (cov === 'hedge' && (r.stage === 'use' || r.t < 0.6)) {
          // Jump out at the handler coming off the screen (the roller slips behind), then get back.
          tx = (hd.x + man.x) / 2;
          tz = (hd.z + man.z) / 2;
        }
      }
      p.tx = tx;
      p.tz = tz;
      p.urgency = onBall ? 0.95 : 0.7;
      if (p.stunT > 0) p.urgency *= 0.2; // beaten: still recovering
      p.stance = this.phase === 'half' && p.stunT <= 0 && Math.hypot(p.x - man.x, p.z - man.z) < 2.6;
    }
  }

  private setBackToDefense() {
    // Dead ball: the team with the ball heads back to bring it up, the other team runs
    // back to set its defence around the basket it protects.
    const hoop = attackHoop(this.offense);
    for (const p of this.players) {
      if (p.team === this.offense) {
        const [sx, sz] = this.spotFor(p);
        p.tx = sx - dirOf(p.team) * 13;
        p.tz = sz * 0.6;
      } else {
        const [mx, mz] = this.spotFor(this.manOf(p));
        p.tx = mx + (hoop.x - mx) * 0.25;
        p.tz = mz * 0.75;
      }
      p.urgency = 0.65;
      p.stance = false;
    }
  }

  private restartAfterDead() {
    // Inbound: the offensive player closest to the team's own basket takes it.
    const ownHoop = attackHoop((1 - this.offense) as 0 | 1);
    const team = this.players.filter((p) => p.team === this.offense);
    team.sort((a, b) => Math.hypot(a.x - ownHoop.x, a.z - ownHoop.z) - Math.hypot(b.x - ownHoop.x, b.z - ownHoop.z));
    this.shotClock = 24;
    this.give(team[0], 'advance');
  }

  private turnover() {
    const other = (1 - this.offense) as 0 | 1;
    this.offense = other;
    this.ball = { kind: 'dead', t: 0 };
    this.body.hold(this.ballHand(this.players[other * 5]));
    this.phase = 'dead';
    this.phaseT = 0;
  }

  // ---- shot in the air, rebounds -----------------------------------------------------
  private stepLoose() {
    const b = this.ball;
    if (b.kind !== 'loose') return;
    const bp = this.body.pos();
    // Two nearest from each team chase, others hold.
    for (const team of [0, 1] as const) {
      const ps = this.players.filter((p) => p.team === team).sort((a, c) => Math.hypot(a.x - bp.x, a.z - bp.z) - Math.hypot(c.x - bp.x, c.z - bp.z));
      ps.forEach((p, i) => {
        if (i < 2 || Math.hypot(p.x - bp.x, p.z - bp.z) < 3) {
          p.tx = bp.x;
          p.tz = bp.z;
          p.urgency = 1;
        }
        p.stance = false;
      });
    }
    // Out of bounds.
    if ((Math.abs(bp.x) > HALF_L || Math.abs(bp.z) > HALF_W) && bp.y < 1.2) {
      const team = (1 - b.lastTeam) as 0 | 1;
      this.log(`아웃 오브 바운즈 — ${this.teams[team].abbr} 공격권`, team);
      this.offense = team;
      this.ball = { kind: 'dead', t: 0 };
      this.phase = 'dead';
      this.phaseT = 0;
      return;
    }
    if (b.t > 7) {
      const team = (1 - b.lastTeam) as 0 | 1;
      this.offense = team;
      this.ball = { kind: 'dead', t: 0 };
      this.phase = 'dead';
      this.phaseT = 0;
    }
  }

  /**
   * The nearest defender goes at the shooter: close enough, a jump timed to peak at the
   * release with a hand at the ball; further off, a closeout with the hand up.
   */
  private contestShot(h: SimPlayer, release: number): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bestD = 3;
    for (const q of this.players) {
      if (q.team === h.team || q.action !== 'none') continue;
      const d = Math.hypot(q.x - h.x, q.z - h.z);
      if (d < bestD) [best, bestD] = [q, d];
    }
    if (!best) return null;
    best.action = 'contest';
    best.actionT = 0;
    best.stance = false;
    best.contest = { of: h.id, aim: { x: h.x, y: h.def.heightM * 1.3, z: h.z }, jumpAt: bestD < 2.2 ? Math.max(0, release - CONTEST_JUMP_SEC / 2) : null };
    return best;
  }

  private tryRebound() {
    const bp = this.body.pos();
    const b = this.ball;
    if (b.kind !== 'loose') return;
    let best: SimPlayer | null = null;
    let bestD = 99;
    for (const p of this.players) {
      const reach = p.def.heightM * 1.3 + (p.def.r.reb / 100) * 0.35;
      const dh = Math.hypot(p.x - bp.x, p.z - bp.z);
      if (bp.y > reach || dh > 0.75) continue;
      const score = dh - p.def.r.reb / 300 + this.rnd() * 0.25;
      if (score < bestD) {
        bestD = score;
        best = p;
      }
    }
    if (!best) return;
    best.stats.reb++;
    const offensive = best.team === this.offense;
    this.log(`${best.def.name} ${offensive ? '공격' : '수비'} 리바운드`, best.team);
    if (bp.y > 1.6) {
      best.action = 'jump';
      best.actionT = 0;
      best.reach = { x: bp.x, y: bp.y, z: bp.z };
    } else best.reach = null;
    if (offensive) {
      this.shotClock = Math.max(this.shotClock, 14);
      this.give(best, 'half');
    } else {
      this.give(best, 'advance');
    }
  }

  // ---- ball --------------------------------------------------------------------------
  /** Where the ball sits in a player's hands (right side, waist height). */
  ballHand(p: SimPlayer): V3 {
    const s = p.def.heightM / 1.81;
    const fx = Math.sin(p.facing);
    const fz = Math.cos(p.facing);
    const side = 0.25 * s * p.hand;
    return { x: p.x + fx * 0.3 * s - fz * side, y: 0.95 * s, z: p.z + fz * 0.3 * s + fx * side };
  }

  private stepBall(dt: number) {
    const b = this.ball;
    switch (b.kind) {
      case 'held': {
        const p = this.players[b.holder];
        b.dribbleT += dt;
        // With a view, the ball is where the player's pose has it (a move, or the dribble).
        const a = this.anchor?.(p) ?? null;
        if (a) {
          this.body.hold(a);
          break;
        }
        const hand = this.ballHand(p);
        const speed = Math.hypot(p.vx, p.vz);
        // Dribble: bounce between the hand and the floor, faster while running.
        const f = 1.6 + speed * 0.25;
        const s = Math.abs(Math.sin(b.dribbleT * Math.PI * f));
        hand.y = 0.13 + (hand.y - 0.13) * s;
        this.body.hold(hand);
        break;
      }
      case 'pass': {
        b.t += dt;
        const to = this.players[b.to];
        const e = this.ballHand(to);
        const k = Math.min(1, b.t / b.dur);
        // Caught at the chest.
        const ey = 1.3 * (to.def.heightM / 1.81);
        let y: number;
        if (b.pass === 'bounce') {
          // Down to the floor two thirds of the way, up into the hands.
          if (k < BOUNCE_AT) {
            const a = k / BOUNCE_AT;
            y = b.sy + (0.12 - b.sy) * a * (0.6 + 0.4 * a);
          } else y = 0.12 + (ey - 0.12) * Math.sin(((k - BOUNCE_AT) / (1 - BOUNCE_AT)) * Math.PI * 0.5);
        } else {
          const arc = b.pass === 'lob' ? 1.4 : b.pass === 'overhead' ? 0.6 : 0.15;
          y = b.sy + (ey - b.sy) * k + Math.sin(k * Math.PI) * arc;
        }
        this.body.hold({ x: b.sx + (e.x - b.sx) * k, y, z: b.sz + (e.z - b.sz) * k });
        if (k >= 1) {
          to.passIn = false;
          const toP = this.players[b.to];
          if (b.steal !== null) {
            toP.stats.stl++;
            this.players[b.from].stats.tov++;
            this.log(`${toP.def.name} 스틸!`, toP.team);
            this.give(toP, 'advance');
          } else {
            toP.action = 'catch';
            toP.actionT = 0;
            this.give(toP, this.phase === 'advance' ? 'advance' : 'half');
            this.decideT = 0.25 + this.rnd() * 0.4; // catch and shoot / swing quickly
            if (this.phase === 'half') toP.triple = true; // square up, ball at the hip
            // A big catching it on the block goes to work with his back to the basket.
            const hp = attackHoop(toP.team);
            if (this.phase === 'half' && (toP.def.pos === 'C' || toP.def.pos === 'PF') && Math.hypot(toP.x - hp.x, toP.z - hp.z) < 4.6 && this.rnd() < 0.55) {
              this.post = { id: toP.id, t: 0, until: 1.0 + this.rnd() * 1.8 };
              toP.triple = false; // he puts it on the floor to back down
              this.log(`${toP.def.name}, 포스트업`, toP.team);
            }
          }
        }
        break;
      }
      case 'shot': {
        b.t += dt;
        const shooter = this.players[b.shooter];
        if (b.t < 0) {
          // Gather: in the shooter's hands as the clip has them; without a view, a simple rise.
          const a = this.anchor?.(shooter);
          if (a) this.body.hold(a);
          else {
            const k = Math.max(0, 1 + b.t / MOVE_TIMING[b.move].release);
            const hand = this.ballHand(shooter);
            const top = shooter.def.heightM * 1.32;
            this.body.hold({ x: shooter.x + Math.sin(shooter.facing) * 0.25, y: hand.y + (top - hand.y) * k, z: shooter.z + Math.cos(shooter.facing) * 0.25 });
          }
          break;
        }
        if (this.pendingShot) {
          const ps = this.pendingShot;
          if (ps.dunk) {
            // Slam: thrown down through the ring from just above it.
            const hoop = attackHoop(shooter.team);
            const o = ps.dunk.make ? 0.1 : 0.34;
            const p = { x: hoop.x - ps.dunk.ux * o, y: hoop.y + 0.3, z: hoop.z - ps.dunk.uz * o };
            this.body.launch(p, { x: ps.dunk.ux * 0.9, y: -4.5, z: ps.dunk.uz * 0.9 });
            this.prevBallY = p.y;
          } else {
            const p = this.body.pos();
            this.body.launch(p, launchVelocity(p, ps.target, ps.T));
            this.prevBallY = p.y;
          }
          this.pendingShot = null;
        }
        this.body.step(dt);
        const p = this.body.pos();
        const v = this.body.vel();
        const hoop = attackHoop(shooter.team);
        // Score: centre passes down through the rim plane inside the ring.
        if (this.prevBallY >= hoop.y && p.y < hoop.y && v.y < 0 && Math.hypot(p.x - hoop.x, p.z - hoop.z) < RIM_R && b.ft) {
          this.freeThrowDone(shooter, true);
          this.prevBallY = p.y;
          break;
        }
        if (this.prevBallY >= hoop.y && p.y < hoop.y && v.y < 0 && Math.hypot(p.x - hoop.x, p.z - hoop.z) < RIM_R) {
          const pts = b.three ? 3 : 2;
          this.score[shooter.team] += pts;
          shooter.stats.pts += pts;
          shooter.stats.fgm++;
          if (b.three) shooter.stats.tpm++;
          let assist = '';
          if (this.lastPass && this.time - this.lastPass.t < 5 && this.players[this.lastPass.from].team === shooter.team && this.lastPass.from !== shooter.id) {
            const a = this.players[this.lastPass.from];
            a.stats.ast++;
            assist = ` (어시스트 ${a.def.name})`;
          }
          this.lastPass = null;
          this.log(`${shooter.def.name} ${b.move === 'dunk' ? '덩크' : `${pts}점`} 성공!${assist}  ${this.score[0]}:${this.score[1]}`, shooter.team);
          if (this.shotFoul !== null) {
            // And-one: the basket counts, one more from the line.
            this.callFoul(this.players[this.shotFoul], shooter, true);
            this.startFreeThrows(shooter, 1, true);
            this.prevBallY = p.y;
            break;
          }
          this.offense = (1 - shooter.team) as 0 | 1;
          this.ball = { kind: 'dead', t: 0 };
          this.phase = 'made';
          this.phaseT = 0;
          this.prevBallY = p.y;
          break;
        }
        this.prevBallY = p.y;
        // Missed: once past the rim time and falling (or hit the floor), it is loose.
        if ((b.t > b.dur + 0.15 && v.y < 0 && p.y < hoop.y - 0.1) || b.t > b.dur + 2.5 || p.y < 0.3) {
          if (b.ft) {
            this.freeThrowDone(shooter, false);
            break;
          }
          if (this.shotFoul !== null) {
            // Fouled and missed: no field goal attempt, free throws instead.
            shooter.stats.fga--;
            if (b.three) shooter.stats.tpa--;
            this.callFoul(this.players[this.shotFoul], shooter, true);
            this.startFreeThrows(shooter, b.three ? 3 : 2);
            break;
          }
          this.log(`${shooter.def.name} 실패`, shooter.team);
          this.lastPass = null;
          if (this.clock <= 0) {
            this.endQuarter();
            break;
          }
          this.ball = { kind: 'loose', t: 0, lastTeam: shooter.team };
          this.phase = 'loose';
          this.phaseT = 0;
        }
        break;
      }
      case 'loose':
        b.t += dt;
        this.body.step(dt);
        this.tryRebound();
        break;
      case 'dead':
        b.t += dt;
        if (this.phase === 'ft' && this.ft) {
          this.body.hold(this.ballHand(this.players[this.ft.shooter]));
          break;
        }
        this.body.step(dt);
        break;
    }
  }

  // ---- movement ----------------------------------------------------------------------
  private moveAll(dt: number) {
    const bp = this.body.pos();
    for (const p of this.players) {
      p.actionT += dt;
      p.stunT = Math.max(0, p.stunT - dt);
      if (p.action === 'move' && p.move && p.actionT > MOVE_TIMING[p.move].dur) {
        if (isDribbleMove(p.move)) p.hand = endHand(p.move);
        // Leave the move at the speed its travel ends with (a burst out of a hesitation...).
        const dur = MOVE_TIMING[p.move].dur;
        const a = movePos(p.movePlan, p.move, dur - 0.02);
        const b2 = movePos(p.movePlan, p.move, dur);
        p.vx = (b2.x - a.x) / 0.02;
        p.vz = (b2.z - a.z) / 0.02;
        // A move that ends turned (a hook ends side-on) leaves the player facing that way.
        p.facing += (endYaw(p.move) * Math.PI) / 180;
        p.action = 'none';
        p.move = null;
      }
      if (p.action === 'pass' && p.actionT > 0.45) p.action = 'none';
      if (p.action === 'catch' && p.actionT > 0.3) p.action = 'none';
      if (p.action === 'jump' && p.actionT > 0.8) p.action = 'none';
      if (p.action === 'contest' && p.contest) {
        if (p.actionT > CONTEST_SEC) {
          p.action = 'none';
          p.contest = null;
        } else {
          // Hand at the ball while the shot is in the shooter's hands or just off them.
          const s = this.players[p.contest.of];
          const b = this.body.pos();
          p.contest.aim = this.ball.kind === 'shot' ? { x: b.x, y: b.y, z: b.z } : { x: s.x, y: s.def.heightM * 1.3, z: s.z };
          // Close out to just short of the shooter, on the line to them.
          const dx = p.x - s.x;
          const dz = p.z - s.z;
          const d = Math.hypot(dx, dz) || 1;
          p.tx = s.x + (dx / d) * 0.9;
          p.tz = s.z + (dz / d) * 0.9;
          p.urgency = 1;
        }
      }
      if (p.action === 'move') {
        // Carried along the move's own travel; the clip does the rest.
        const at = movePos(p.movePlan, p.move!, Math.min(p.actionT, MOVE_TIMING[p.move!].dur));
        p.x = at.x;
        p.z = at.z;
        p.vx = p.vz = 0;
        const hoop = attackHoop(p.team);
        p.facing = turnTo(p.facing, Math.atan2(hoop.x - p.x, hoop.z - p.z), dt * 10);
        continue;
      }
      const c = p.action === 'contest' ? p.contest : null;
      const inAir = !!c && c.jumpAt !== null && p.actionT >= c.jumpAt && p.actionT < c.jumpAt + CONTEST_JUMP_SEC;
      const frozen = p.action === 'jump' || p.action === 'screen' || inAir;

      const maxV = this.topSpeed(p) * p.urgency * (p.stance ? 0.6 : 1);
      let dx = p.tx - p.x;
      let dz = p.tz - p.z;
      const dist = Math.hypot(dx, dz);
      let wantX = 0;
      let wantZ = 0;
      if (!frozen && dist > 0.15) {
        const v = Math.min(maxV, dist * 2.2);
        wantX = (dx / dist) * v;
        wantZ = (dz / dist) * v;
      }
      // Separation from everyone else.
      for (const q of this.players) {
        if (q === p) continue;
        dx = p.x - q.x;
        dz = p.z - q.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 0.75) {
          wantX += (dx / d) * (0.75 - d) * 6;
          wantZ += (dz / d) * (0.75 - d) * 6;
        }
      }
      const acc = BRAKE * dt;
      p.vx += Math.max(-acc, Math.min(acc, wantX - p.vx));
      p.vz += Math.max(-acc, Math.min(acc, wantZ - p.vz));
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.x = Math.max(-HALF_L - 1, Math.min(HALF_L + 1, p.x));
      p.z = Math.max(-HALF_W - 1, Math.min(HALF_W + 1, p.z));

      // Facing: along the run when fast; otherwise toward the ball (defenders face their man).
      const speed = Math.hypot(p.vx, p.vz);
      let face: number;
      if (speed > 2.2 && !p.stance) face = Math.atan2(p.vx, p.vz);
      else if (this.holder === p) {
        const hoop = attackHoop(p.team);
        face = Math.atan2(hoop.x - p.x, hoop.z - p.z);
        if (this.post?.id === p.id) face += Math.PI; // back to the basket
      } else face = Math.atan2(bp.x - p.x, bp.z - p.z);
      let df = face - p.facing;
      while (df > Math.PI) df -= 2 * Math.PI;
      while (df < -Math.PI) df += 2 * Math.PI;
      p.facing += df * Math.min(1, dt * 8);
    }
  }
}
