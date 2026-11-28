// SPIKE: in-game move demo. Freezes the match, hides everyone but one player, and plays a
// chosen move on its own (slow motion, loop, camera angles). The ball follows the hands
// and, for shots, is released into the real hoop physics.
import * as THREE from 'three';
import { FixedStepper, STEP_SEC } from '../physics/world';
import type { Avatar } from './avatars';
import { MOVE_LABEL, MOVE_TIMING, attackHoop, launchVelocity, movePlan, movePos, type BallBody, type Match, type SimPlayer } from './engine';
import { DRIBBLE_MOVES, dribbleFor, endHand, endYaw, entrySpeed, isDribbleMove, type DribbleMove, type MoveName } from './moves/clips';

export type DemoDeps = {
  match: Match;
  avatars: Avatar[];
  /** Objects to hide while the demo runs (other players, their shadows, tags...). */
  hideable: (i: number) => { root: THREE.Object3D; extra: (THREE.Object3D | HTMLElement)[] };
  ball: BallBody & { isHeld(): boolean };
  stepPhysics: () => void;
  camera: THREE.PerspectiveCamera;
};

type View = 'side' | 'front' | 'back' | 'high';
const SHOTS: MoveName[] = ['jumper', 'pullup', 'stepback', 'fadeaway', 'floater', 'layup', 'layupL', 'eurostep', 'dunk', 'hook', 'dropstep', 'turnaround'];
/** Moves that keep the ball (no release): the ball stays in the hands after them. */
const OTHER: MoveName[] = ['pumpfake', 'jab'];
/** Distance from the rim where each move starts. */
const START_DIST: Record<string, number> = {
  jumper: 6.2,
  fadeaway: 4.8,
  floater: 4.1,
  layup: 2.7,
  dunk: 2.5,
  crossover: 7.6,
  betweenLegs: 7.6,
  behindBack: 7.6,
  hesitation: 7.6,
  pullup: 6.8,
  stepback: 6.0,
  layupL: 2.7,
  eurostep: 3.0,
  pumpfake: 6.0,
  jab: 6.0,
  hook: 2.8,
  dropstep: 2.6,
  turnaround: 3.4,
};
const VIEW_LABEL: Record<View, string> = { side: '옆', front: '앞', back: '뒤', high: '위' };

export function createDemo(d: DemoDeps) {
  const css = document.createElement('style');
  css.textContent = `
    #demo { right: 14px; top: 14px; width: 260px; padding: 12px; pointer-events: auto; display: none; }
    #demo h3 { margin: 0 0 8px; font-size: 14px; color: #ffc72c; }
    #demo .lbl { color: #8fa3c0; font-size: 11px; margin: 10px 0 4px; }
    #demo .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
    #demo .row { display: flex; gap: 4px; }
    #demo button, #demo select { background: rgba(255,255,255,.07); color: #e8edf5; border: 1px solid rgba(255,255,255,.1); border-radius: 4px; padding: 6px 8px; font: 600 12px system-ui, 'Malgun Gothic'; cursor: pointer; }
    #demo select { width: 100%; }
    #demo .row button { flex: 1; }
    #demo button.on { background: #ffc72c; color: #111; border-color: #ffc72c; }
    #demo .exit { width: 100%; margin-top: 12px; background: transparent; }
    #demoCap { top: 14px; left: 50%; transform: translateX(-50%); padding: 8px 16px; font-size: 15px; font-weight: 700; display: none; }
    #demoCap .sub { font-size: 12px; color: #8fa3c0; font-weight: 600; margin-left: 8px; }
  `;
  document.head.appendChild(css);
  const panel = document.createElement('div');
  panel.id = 'demo';
  panel.className = 'hud panel';
  const players = d.match.players;
  panel.innerHTML = `
    <h3>기술 시연</h3>
    <div class="lbl">선수</div>
    <select id="dmPlayer">${players.map((p) => `<option value="${p.id}">${d.match.teams[p.team].abbr} ${p.def.num} ${p.def.name}</option>`).join('')}</select>
    <div class="lbl">슛</div>
    <div class="grid">${SHOTS.map((m) => `<button data-move="${m}">${MOVE_LABEL[m]}</button>`).join('')}</div>
    <div class="lbl">기타</div>
    <div class="grid">${OTHER.map((m) => `<button data-move="${m}">${MOVE_LABEL[m]}</button>`).join('')}</div>
    <div class="lbl">드리블</div>
    <div class="grid">${DRIBBLE_MOVES.map((m) => `<button data-move="${m}">${MOVE_LABEL[m]}</button>`).join('')}</div>
    <div class="row" style="margin-top:4px"><button data-hand="1" class="on">오른손 시작</button><button data-hand="-1">왼손 시작</button></div>
    <div class="lbl">속도</div>
    <div class="row">${[0.1, 0.25, 0.5, 1].map((s) => `<button data-dspeed="${s}" class="${s === 0.5 ? 'on' : ''}">${s}x</button>`).join('')}</div>
    <div class="lbl">카메라</div>
    <div class="row">${(Object.keys(VIEW_LABEL) as View[]).map((v) => `<button data-view="${v}" class="${v === 'side' ? 'on' : ''}">${VIEW_LABEL[v]}</button>`).join('')}</div>
    <div class="lbl">재생</div>
    <div class="row"><button id="dmLoop" class="on">반복</button><button id="dmReplay">다시 보기</button></div>
    <button class="exit" id="dmExit">경기로 돌아가기 (M)</button>`;
  document.body.appendChild(panel);
  const cap = document.createElement('div');
  cap.id = 'demoCap';
  cap.className = 'hud panel';
  document.body.appendChild(cap);
  const q = <T extends HTMLElement>(sel: string) => panel.querySelector(sel) as T;

  let open = false;
  let running: {
    move: MoveName;
    pid: number;
    sim: SimPlayer;
    t: number;
    launched: boolean;
  } | null = null;
  let speed = 0.5;
  let hand: 1 | -1 = 1;
  let lastPick: MoveName = 'jumper';
  let view: View = 'side';
  let loop = true;
  let seq = -1000;
  let saved: { held: boolean; pos: THREE.Vector3Like; vel: THREE.Vector3Like } | null = null;
  const stepper = new FixedStepper(STEP_SEC, 0.25);
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let snapCam = true;

  function setHidden(hide: boolean, except = -1) {
    players.forEach((_, i) => {
      const h = d.hideable(i);
      const vis = !hide || i === except;
      h.root.visible = vis;
      for (const e of h.extra) {
        if (e instanceof HTMLElement) e.style.visibility = hide ? 'hidden' : '';
        else e.visible = vis;
      }
    });
  }

  function start(pick: MoveName) {
    lastPick = pick;
    // Dribble moves: the version that starts in the chosen hand.
    const move = isDribbleMove(pick) ? dribbleFor(pick as DribbleMove, hand) : pick;
    const pid = Number(q<HTMLSelectElement>('#dmPlayer').value);
    const base = players[pid];
    const hoop = attackHoop(base.team);
    const dir = hoop.x > 0 ? 1 : -1;
    const dist = START_DIST[pick];
    const x = hoop.x - dir * dist * 0.94;
    const z = dist * 0.34;
    const facing = Math.atan2(hoop.x - x, hoop.z - z);
    // Run-in moves arrive at the speed they are keyed for.
    const run = entrySpeed(move) * (base.def.heightM / 1.81);
    const plan = movePlan(move, x, z, hoop, base.def.heightM, { x: Math.sin(facing) * run, z: Math.cos(facing) * run });
    const sim: SimPlayer = {
      ...base,
      x,
      z,
      vx: 0,
      vz: 0,
      facing,
      action: 'move',
      move,
      moveSeq: --seq,
      actionT: 0,
      stance: false,
      hand: isDribbleMove(move) ? hand : 1,
      stunT: 0,
      movePlan: plan,
    };
    running = { move, pid, sim, t: 0, launched: false };
    setHidden(true, pid);
    panel.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((b) => b.classList.toggle('on', b.dataset.move === pick));
    cap.innerHTML = `${base.def.name} — ${MOVE_LABEL[move]}<span class="sub">${speed}x</span>`;
    cap.style.display = 'block';
    snapCam = true;
  }

  function show() {
    if (open) return;
    open = true;
    const p = d.ball.pos();
    const v = d.ball.vel();
    saved = { held: d.ball.isHeld(), pos: { x: p.x, y: p.y, z: p.z }, vel: { x: v.x, y: v.y, z: v.z } };
    panel.style.display = 'block';
    const h = d.match.holder;
    if (h) q<HTMLSelectElement>('#dmPlayer').value = String(h.id);
    start('jumper');
  }

  function hide() {
    if (!open) return;
    open = false;
    running = null;
    panel.style.display = 'none';
    cap.style.display = 'none';
    setHidden(false);
    if (saved) {
      if (saved.held) d.ball.hold(saved.pos);
      else d.ball.launch(saved.pos, saved.vel);
    }
  }

  panel.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((b) => b.addEventListener('click', () => start(b.dataset.move as MoveName)));
  panel.querySelectorAll<HTMLButtonElement>('[data-dspeed]').forEach((b) =>
    b.addEventListener('click', () => {
      speed = Number(b.dataset.dspeed);
      panel.querySelectorAll('[data-dspeed]').forEach((x) => x.classList.toggle('on', x === b));
      if (running) cap.querySelector('.sub')!.textContent = `${speed}x`;
    }),
  );
  panel.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) =>
    b.addEventListener('click', () => {
      view = b.dataset.view as View;
      panel.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('on', x === b));
    }),
  );
  q('#dmLoop').addEventListener('click', () => {
    loop = !loop;
    q('#dmLoop').classList.toggle('on', loop);
  });
  panel.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach((b) =>
    b.addEventListener('click', () => {
      hand = Number(b.dataset.hand) as 1 | -1;
      panel.querySelectorAll('[data-hand]').forEach((x) => x.classList.toggle('on', x === b));
      if (running && isDribbleMove(lastPick)) start(lastPick);
    }),
  );
  q('#dmReplay').addEventListener('click', () => running && start(lastPick));
  q('#dmPlayer').addEventListener('change', () => running && start(lastPick));
  q('#dmExit').addEventListener('click', hide);

  function updateCamera(dt: number, s: SimPlayer, hoop: { x: number; y: number; z: number }) {
    const shot = !isDribbleMove(s.move!);
    const p = new THREE.Vector3(s.x, 0, s.z);
    const h = new THREE.Vector3(hoop.x, 0, hoop.z);
    const u = h.clone().sub(p).normalize();
    const right = new THREE.Vector3(-u.z, 0, u.x); // the player's right when facing the hoop
    // Look between the player and the rim for shots, at the player for dribbles.
    const focus = shot ? p.clone().lerp(h, 0.45).setY(1.7) : p.clone().addScaledVector(u, 0.3).setY(1.0);
    const span = shot ? p.distanceTo(h) : 2;
    let pos: THREE.Vector3;
    if (view === 'side') pos = focus.clone().addScaledVector(right, Math.max(4.5, span * 1.25)).setY(1.6);
    else if (view === 'front') pos = shot ? h.clone().addScaledVector(u, 1.5).setY(3.4) : p.clone().addScaledVector(u, 3.6).setY(1.5);
    else if (view === 'back') pos = p.clone().addScaledVector(u, -4).addScaledVector(right, 0.8).setY(2.4);
    else pos = focus.clone().addScaledVector(right, 2).setY(9);
    const k = snapCam ? 1 : 1 - Math.exp(-dt * 5);
    snapCam = false;
    camPos.lerp(pos, k);
    camLook.lerp(focus, k);
    d.camera.position.copy(camPos);
    d.camera.lookAt(camLook);
    const fov = view === 'high' ? 45 : 40;
    if (d.camera.fov !== fov) {
      d.camera.fov = fov;
      d.camera.updateProjectionMatrix();
    }
  }

  /** One rendered frame of the demo (dt is real time). */
  function frame(dt: number) {
    if (!running) return;
    const r = running;
    const s = r.sim;
    const timing = MOVE_TIMING[r.move];
    const hoop = attackHoop(s.team);
    const sdt = dt * speed;
    r.t += sdt;
    const end = timing.dur + (SHOTS.includes(r.move) ? 1.4 : 0.5);
    if (r.t > end) {
      if (loop) {
        start(lastPick);
        return;
      }
      r.t = end;
    }
    s.actionT = Math.min(r.t, timing.dur);
    if (r.t > timing.dur) s.action = 'none';
    // Carried along the move's own travel.
    const at = movePos(s.movePlan, r.move, s.actionT);
    s.x = at.x;
    s.z = at.z;
    // Facing the rim; after a move that ends turned (a hook), keep the turn it ends with.
    s.facing = Math.atan2(hoop.x - s.x, hoop.z - s.z) + (r.t > timing.dur ? (endYaw(r.move) * Math.PI) / 180 : 0);
    const avatar = d.avatars[r.pid];
    avatar.update(s, r.t > end - 1e-6 && !loop ? 0 : sdt, false);

    // Ball: in the hands until the move lets go, then real physics into the hoop.
    const a = avatar.ballAnchor(s);
    if (a && !r.launched) d.ball.hold(a);
    else if (!r.launched && SHOTS.includes(r.move)) {
      r.launched = true;
      const dist = Math.hypot(hoop.x - s.x, hoop.z - s.z);
      if (r.move === 'dunk') {
        const ux = (hoop.x - s.x) / dist;
        const uz = (hoop.z - s.z) / dist;
        d.ball.launch({ x: hoop.x - ux * 0.1, y: hoop.y + 0.3, z: hoop.z - uz * 0.1 }, { x: ux * 0.9, y: -4.5, z: uz * 0.9 });
      } else {
        const T = r.move === 'floater' ? 0.95 + dist * 0.06 : r.move === 'layup' ? 0.5 : 0.7 + dist * 0.075;
        const p = d.ball.pos();
        d.ball.launch(p, launchVelocity(p, hoop, T));
      }
    } else if (!a && (isDribbleMove(r.move) || OTHER.includes(r.move))) {
      // After a dribble move: the ball stays in the hand it ended in.
      const hold = avatar.handBall(endHand(r.move) > 0 ? 'r' : 'l');
      if (hold) d.ball.hold(hold);
    }
    if (r.launched) stepper.advance(sdt, d.stepPhysics);
    updateCamera(dt, s, hoop);
  }

  return {
    get active() {
      return open;
    },
    toggle: () => (open ? hide() : show()),
    frame,
  };
}
