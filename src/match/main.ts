// SPIKE: watch a simulated 5-on-5 game in Chase Center from a broadcast camera,
// Football-Manager style (names over heads, scorebug, commentary feed, box score).
import * as THREE from 'three';
import { BALL, COURT } from '../court/spec';
import { FixedStepper, STEP_SEC, addBallBody, createPhysics, type Physics } from '../physics/world';
import { createFloorReflection } from '../scene/floorReflection';
import { BAKE_GAIN, loadArena, loadEnvironment } from '../scene/loadArena';
import { applyNetSway } from '../scene/netSway';
import { createPost } from '../scene/post';
import { Avatar, loadAvatarAssets } from './avatars';
import { createDemo } from './demo';
import { BONUS_AT, COVERAGE_LABEL, FOUL_OUT, Match, type BallBody, type Coverage, type SimPlayer } from './engine';
import type { PlayerDef } from './roster';
import { AWAY as SPIKE_AWAY, HOME as SPIKE_HOME } from './roster';
import { linkSeasonGame } from '../manager/fromMatch';

const PLAYER_ENV = Number(new URLSearchParams(location.search).get('env') ?? 0.6);

// A season game from the manager hub (match.html?game=<id>), or the two spike teams.
const store = (() => {
  try {
    return localStorage;
  } catch {
    return null;
  }
})();
const gameParam = new URLSearchParams(location.search).get('game');
const seasonLink = store ? linkSeasonGame(store, gameParam) : null;
if (gameParam && !seasonLink) {
  // A season link that cannot be watched (already played, or the save is gone): say so
  // instead of quietly starting the demo match, and stop here.
  document.body.innerHTML = `<div style="position:fixed;inset:0;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;color:#e8edf5;font:16px system-ui,'Malgun Gothic',sans-serif"><div>이 경기는 이미 진행됐거나 시즌 저장을 찾을 수 없어요.</div><a href="/manager.html" style="color:#ffc72c;font-weight:700">감독실로 돌아가기 →</a></div>`;
  await new Promise<never>(() => {});
}
const HOME = seasonLink?.home ?? SPIKE_HOME;
const AWAY = seasonLink?.away ?? SPIKE_AWAY;

const canvas = document.getElementById('app') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050608);
const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 400);

// --- HUD ------------------------------------------------------------------------------
const css = document.createElement('style');
css.textContent = `
  .hud { position: fixed; color: #e8edf5; font-size: 13px; pointer-events: none; }
  .panel { background: rgba(12,18,28,.82); border: 1px solid rgba(255,255,255,.08); border-radius: 6px; backdrop-filter: blur(4px); }
  #bug { top: 14px; left: 14px; display: flex; align-items: stretch; overflow: hidden; font-weight: 700; }
  #bug .t { display: flex; align-items: center; gap: 8px; padding: 7px 12px; font-size: 15px; }
  #bug .chip { width: 6px; align-self: stretch; }
  #bug .s { font-size: 20px; min-width: 30px; text-align: right; font-variant-numeric: tabular-nums; }
  #bug .clk { padding: 7px 12px; background: rgba(255,255,255,.06); display: flex; align-items: center; gap: 10px; font-variant-numeric: tabular-nums; }
  #bug .sc { color: #ffc72c; font-size: 12px; }
  #feed { left: 14px; bottom: 64px; width: 380px; padding: 8px 10px; line-height: 1.6; }
  #feed .row { display: flex; gap: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .55; }
  #feed .row:last-child { opacity: 1; font-weight: 600; }
  #feed .tm { color: #8fa3c0; font-variant-numeric: tabular-nums; width: 52px; flex: none; }
  #feed .dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 7px; flex: none; }
  #box { right: 14px; top: 14px; padding: 8px 10px; font-size: 12px; display: none; }
  #box table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
  #box th, #box td { padding: 2px 6px; text-align: right; }
  #box th:first-child, #box td:first-child { text-align: left; }
  #box th { color: #8fa3c0; font-weight: 600; }
  #box .team td { padding-top: 8px; font-weight: 700; }
  #subs { left: 50%; top: 70px; transform: translateX(-50%); padding: 10px 12px; display: none; pointer-events: auto; font-size: 12px; z-index: 20; }
  #subs h4 { margin: 0 0 6px; font-size: 13px; color: #ffc72c; }
  #subs .teams { display: flex; gap: 18px; }
  #subs .col { width: 270px; }
  #subs .tname { font-weight: 700; margin: 4px 0; display: flex; justify-content: space-between; align-items: center; }
  #subs .lbl { color: #8fa3c0; margin: 6px 0 2px; }
  #subs .pl { display: flex; align-items: center; gap: 6px; padding: 3px 6px; border-radius: 4px; cursor: pointer; border: 1px solid transparent; }
  #subs .pl:hover { background: rgba(255,255,255,.06); }
  #subs .pl.sel { border-color: #ffc72c; background: rgba(255,199,44,.12); }
  #subs .pl.out { opacity: .4; cursor: default; }
  #subs .pl .nm { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #subs .bar { width: 54px; height: 6px; background: rgba(255,255,255,.1); border-radius: 3px; overflow: hidden; }
  #subs .bar i { display: block; height: 100%; }
  #subs .pf { width: 44px; text-align: right; color: #8fa3c0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  #subs .pf.warn { color: #ff6b6b; font-weight: 700; }
  #subs .pend { color: #ffc72c; margin-top: 8px; min-height: 16px; }
  #subs button { background: rgba(255,255,255,.07); color: #e8edf5; border: 1px solid rgba(255,255,255,.1); border-radius: 4px; padding: 3px 7px; font: 600 11px system-ui, 'Malgun Gothic'; cursor: pointer; }
  #subs button.on { background: #ffc72c; color: #111; border-color: #ffc72c; }
  #tac { right: 14px; bottom: 64px; padding: 10px 12px; display: none; pointer-events: auto; font-size: 12px; }
  #tac h4 { margin: 0 0 8px; font-size: 13px; color: #ffc72c; }
  #tac .row { display: flex; align-items: center; gap: 4px; margin: 6px 0; }
  #tac .row .who { width: 92px; font-weight: 700; }
  #tac button { background: rgba(255,255,255,.07); color: #e8edf5; border: 1px solid rgba(255,255,255,.1); border-radius: 4px; padding: 5px 9px; font: 600 12px system-ui, 'Malgun Gothic'; cursor: pointer; }
  #tac button.on { background: #ffc72c; color: #111; border-color: #ffc72c; }
  #tac .tf { margin-left: 8px; color: #8fa3c0; font-variant-numeric: tabular-nums; white-space: nowrap; }
  #tac .tf.bonus { color: #ff6b6b; font-weight: 700; }
  #tac .hint { color: #8fa3c0; margin-top: 8px; line-height: 1.5; }
  #ctl { left: 50%; bottom: 14px; transform: translateX(-50%); display: flex; gap: 4px; padding: 5px; pointer-events: auto; }
  #ctl button { white-space: nowrap; background: transparent; color: #cfd8e6; border: 0; padding: 6px 11px; border-radius: 4px; font: 600 13px system-ui; cursor: pointer; }
  #ctl button.on { background: #ffc72c; color: #111; }
  #ctl .sep { width: 1px; background: rgba(255,255,255,.12); margin: 4px 4px; }
  .tag { position: fixed; transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center; pointer-events: none; text-shadow: 0 1px 2px #000; }
  .tag .n { width: 20px; height: 20px; border-radius: 50%; font: 700 11px system-ui; display: flex; align-items: center; justify-content: center; border: 2px solid; }
  .tag .nm { font: 600 11px system-ui; color: #fff; margin-top: 1px; white-space: nowrap; }
  .tag.ball .nm { color: #ffc72c; }
  #loading { inset: 0; display: flex; align-items: center; justify-content: center; font-size: 16px; background: #050608; }
  #back { top: 62px; left: 14px; padding: 8px 12px; pointer-events: auto; color: #ffc72c; font-weight: 700; text-decoration: none; }
`;
document.head.appendChild(css);
const hud = document.createElement('div');
hud.innerHTML = `
  <div id="bug" class="hud panel">
    <div class="chip" style="background:${HOME.color}"></div><div class="t">${HOME.abbr}<span class="s" id="s0">0</span></div>
    <div class="chip" style="background:${AWAY.trim}"></div><div class="t">${AWAY.abbr}<span class="s" id="s1">0</span></div>
    <div class="clk"><span id="q">1Q</span><span id="clock">12:00</span><span class="sc" id="sc">24</span></div>
  </div>
  <div id="feed" class="hud panel"></div>
  <div id="box" class="hud panel"></div>
  <div id="subs" class="hud panel">
    <h4>교체 — 코트의 선수를 누르고 벤치의 선수를 누르면 다음 데드볼에 교체</h4>
    <div class="teams"><div class="col" id="subs0"></div><div class="col" id="subs1"></div></div>
    <div class="pend" id="subsPend"></div>
  </div>
  <div id="tac" class="hud panel">
    <h4>수비 전술 — 픽앤롤 대응</h4>
    ${[HOME, AWAY]
      .map(
        (t, i) =>
          `<div class="row"><span class="who">${t.abbr} 수비</span>${(['drop', 'hedge', 'switch'] as Coverage[])
            .map((c) => `<button data-cov="${i}:${c}">${COVERAGE_LABEL[c]}</button>`)
            .join('')}<span class="tf" id="tf${i}">팀파울 0</span></div>`,
      )
      .join('')}
    <div class="hint">드롭: 빅맨이 페인트로 내려앉아 림 보호 · 헤지: 볼핸들러 앞으로 튀어나왔다 복귀 · 스위치: 마크맨을 바꿈<br>팀파울 ${BONUS_AT}개부터 보너스(자유투 2개)</div>
  </div>
  <div id="ctl" class="hud panel">
    <button id="pause">❚❚</button><div class="sep"></div>
    <button data-speed="1" class="on">1x</button><button data-speed="2">2x</button><button data-speed="4">4x</button><button data-speed="8">8x</button>
    <div class="sep"></div><button id="cam">카메라: 중계</button><button id="boxBtn">기록 (B)</button><button id="tacBtn">수비 전술 (T)</button><button id="subsBtn">교체 (S)</button><button id="demoBtn">기술 시연 (M)</button>
  </div>
  <a id="back" class="hud panel" href="/manager.html" style="display:none">감독실로 돌아가기 →</a>
  <div id="loading" class="hud">Chase Center 불러오는 중…</div>`;
document.body.appendChild(hud);
const $ = (id: string) => document.getElementById(id)!;

// --- Arena ----------------------------------------------------------------------------
const [arena, env, avatarAssets] = await Promise.all([
  loadArena(renderer, '/assets/chase_center.glb'),
  loadEnvironment(renderer, '/assets/env/court_center.hdr'),
  loadAvatarAssets(),
]);
scene.add(arena.root);
scene.environment = env;
scene.environmentIntensity = BAKE_GAIN;

const texLoader = new THREE.TextureLoader();
const [roughnessMap, normalMap] = await Promise.all([
  texLoader.loadAsync('/assets/court/maple_roughness.jpg'),
  texLoader.loadAsync('/assets/court/maple_normal.jpg'),
]);
const reflection = createFloorReflection(renderer, scene, camera, arena.floor, {
  roughnessMap,
  normalMap,
  tileM: 22 * 0.057,
  floorSizeM: [COURT.lengthM + 2 * COURT.apronM, COURT.widthM + 2 * COURT.apronM],
});
const post = createPost(renderer, scene, camera);


// --- Ball (Rapier) ----------------------------------------------------------------------
const physics: Physics = await createPhysics(arena.colliders, arena.hoops);
function rapierBall(): BallBody & { body: ReturnType<typeof addBallBody>; isHeld(): boolean } {
  const { rapier } = physics;
  const body = addBallBody(physics, { x: 0, y: 2, z: 0 });
  const col = body.collider(0);
  let held = false;
  const hold = (p: { x: number; y: number; z: number }) => {
    if (!held) {
      body.setBodyType(rapier.RigidBodyType.KinematicPositionBased, true);
      col.setEnabled(false);
      held = true;
    }
    body.setTranslation(p, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  };
  hold({ x: 0, y: 2, z: 0 });
  return {
    body,
    isHeld: () => held,
    hold,
    launch(p, v) {
      body.setBodyType(rapier.RigidBodyType.Dynamic, true);
      col.setEnabled(true);
      held = false;
      body.setTranslation(p, true);
      body.setLinvel(v, true);
      const h = Math.hypot(v.x, v.z) || 1;
      body.setAngvel({ x: (-v.z / h) * 14, y: 0, z: (v.x / h) * 14 }, true); // backspin
    },
    pos: () => body.translation(),
    vel: () => body.linvel(),
    step: () => physics.step(),
  };
}
const ballBody = rapierBall();
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL.diameterM / 2, 32, 16), new THREE.MeshStandardMaterial({ color: 0xc9561f, roughness: 0.7 }));
scene.add(ballMesh);

// --- Match + avatars --------------------------------------------------------------------
const match = new Match(HOME, AWAY, ballBody, { seed: Math.floor(Math.random() * 1e9) });
const teams = [HOME, AWAY] as const;
const makeAvatar = (p: SimPlayer) => {
  const t = teams[p.team];
  // Vertical jump from the speed rating: ~0.9 m for an average athlete, ~1.05 m for the quickest.
  const jumpM = 0.7 + (0.35 * p.def.r.speed) / 100;
  const a = new Avatar(avatarAssets, { jersey: t.color, shorts: t.color, trim: t.trim }, p.def.skin, p.def.heightM, jumpM);
  // Players are not in the light bake: light them from the arena's environment map, with
  // their own intensity (a scene light would also re-light the baked court).
  a.root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m?.isMeshStandardMaterial) {
      m.envMap = env;
      m.envMapIntensity = PLAYER_ENV;
    }
  });
  scene.add(a.root);
  return a;
};
const avatars = match.players.map(makeAvatar);
/** Which player each court spot's avatar was built for (a substitution rebuilds it). */
const avatarDef = match.players.map((p) => p.def);
const tagHtml = (p: SimPlayer) => {
  const t = teams[p.team];
  return `<div class="n" style="background:${t.color};border-color:${t.trim};color:${t.trim}">${p.def.num}</div><div class="nm">${p.def.name.split(' ').pop()}</div>`;
};
/** After a substitution: the new player's body (height, skin) and name tag in that spot. */
const syncSubs = () =>
  match.players.forEach((p, i) => {
    if (avatarDef[i] === p.def) return;
    scene.remove(avatars[i].root);
    avatars[i] = makeAvatar(p);
    avatarDef[i] = p.def;
    tags[i].innerHTML = tagHtml(p);
  });

// Contact shadows: a soft dark disc under each player and the ball.
const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const shadows = match.players.map(() => {
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.scale.setScalar(1.1);
  m.position.y = 0.005;
  scene.add(m);
  return m;
});
const ballShadow = new THREE.Mesh(shadowGeo, shadowMat);
scene.add(ballShadow);
const anchorTmp = new THREE.Vector3();
const demo = createDemo({
  match,
  avatars,
  hideable: (i) => ({ root: avatars[i].root, extra: [shadows[i], tags[i]] }),
  ball: ballBody,
  stepPhysics: () => physics.step(),
  camera,
});
match.anchor = (p) => {
  const a = avatars[p.id].heldBall(p, new THREE.Vector3());
  return a ? { x: a.x, y: a.y, z: a.z } : null;
};

// Name tags.
const tags = match.players.map((p) => {
  const t = teams[p.team];
  const el = document.createElement('div');
  el.className = 'tag';
  el.innerHTML = tagHtml(p);
  document.body.appendChild(el);
  return el;
});

// --- Controls -----------------------------------------------------------------------------
let speed = 1;
let paused = false;
type CamMode = 'tv' | 'high' | 'end';
const CAM_LABEL: Record<CamMode, string> = { tv: '중계', high: '전술(위)', end: '골대 뒤' };
let camMode: CamMode = 'tv';
document.querySelectorAll<HTMLButtonElement>('#ctl [data-speed]').forEach((b) =>
  b.addEventListener('click', () => {
    speed = Number(b.dataset.speed);
    document.querySelectorAll('#ctl [data-speed]').forEach((x) => x.classList.toggle('on', x === b));
  }),
);
const togglePause = () => {
  paused = !paused;
  $('pause').textContent = paused ? '▶' : '❚❚';
};
const cycleCam = () => {
  const order: CamMode[] = ['tv', 'high', 'end'];
  camMode = order[(order.indexOf(camMode) + 1) % order.length];
  $('cam').textContent = `카메라: ${CAM_LABEL[camMode]}`;
};
const toggleBox = () => ($('box').style.display = $('box').style.display === 'block' ? 'none' : 'block');
const toggleTac = () => {
  const open = $('tac').style.display !== 'block';
  $('tac').style.display = open ? 'block' : 'none';
  $('tacBtn').classList.toggle('on', open);
};
const showCoverage = () =>
  document.querySelectorAll<HTMLButtonElement>('#tac [data-cov]').forEach((b) => {
    const [team, c] = b.dataset.cov!.split(':');
    b.classList.toggle('on', match.coverage[Number(team)] === c);
  });
document.querySelectorAll<HTMLButtonElement>('#tac [data-cov]').forEach((b) =>
  b.addEventListener('click', () => {
    const [team, c] = b.dataset.cov!.split(':');
    match.setCoverage(Number(team) as 0 | 1, c as Coverage);
    showCoverage();
  }),
);
showCoverage();
$('tacBtn').addEventListener('click', toggleTac);

// Substitutions panel: pick a player on the floor, then one on the bench.
let subPick: { team: 0 | 1; def: PlayerDef } | null = null;
const toggleSubs = () => {
  const open = $('subs').style.display !== 'block';
  $('subs').style.display = open ? 'block' : 'none';
  $('subsBtn').classList.toggle('on', open);
  subPick = null;
  renderSubs();
};
function renderSubs() {
  if ($('subs').style.display !== 'block') return;
  for (const team of [0, 1] as const) {
    const line = (d: PlayerDef) => {
      const s = match.state(d);
      const e = Math.round(s.energy * 100);
      const col = e > 70 ? '#4caf50' : e > 50 ? '#ffc72c' : '#ff6b6b';
      const sel = subPick?.def === d ? ' sel' : '';
      const queued = match.pendingSubs.some((q) => q.out === d || q.in === d) ? ' ⇄' : '';
      return `<div class="pl${sel}${s.fouledOut ? ' out' : ''}" data-team="${team}" data-name="${d.name}"><span class="nm">${d.num} ${d.name} <small style="color:#8fa3c0">${d.pos}</small>${queued}</span><span class="bar"><i style="width:${e}%;background:${col}"></i></span><span class="pf${s.stats.pf >= FOUL_OUT - 2 ? ' warn' : ''}">${s.fouledOut ? '퇴장' : `${s.stats.pf}반칙`}</span></div>`;
    };
    const roster = match.roster(team);
    $(`subs${team}`).innerHTML =
      `<div class="tname"><span>${teams[team].abbr}</span><button data-auto="${team}" class="${match.autoSubs[team] ? 'on' : ''}">자동 교체 ${match.autoSubs[team] ? 'ON' : 'OFF'}</button></div>` +
      `<div class="lbl">코트</div>${roster.filter((d) => match.onCourt(d)).map(line).join('')}` +
      `<div class="lbl">벤치</div>${roster.filter((d) => !match.onCourt(d)).map(line).join('')}`;
  }
  $('subsPend').textContent = match.pendingSubs.length ? `대기 중: ${match.pendingSubs.map((s) => `${s.out.name} → ${s.in.name}`).join(', ')}` : '';
}
$('subs').addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-name],[data-auto]');
  if (!el) return;
  if (el.dataset.auto !== undefined) {
    const t = Number(el.dataset.auto) as 0 | 1;
    match.autoSubs[t] = !match.autoSubs[t];
    renderSubs();
    return;
  }
  const team = Number(el.dataset.team) as 0 | 1;
  const def = match.roster(team).find((d) => d.name === el.dataset.name)!;
  if (match.state(def).fouledOut) return;
  if (!subPick || subPick.team !== team) subPick = { team, def };
  else if (subPick.def === def) subPick = null;
  else {
    // One on the floor and one on the bench, in either order.
    const a = subPick.def;
    const [out, inn] = match.onCourt(a) ? [a, def] : [def, a];
    if (match.onCourt(out) && !match.onCourt(inn)) match.queueSub(team, out, inn);
    subPick = null;
  }
  renderSubs();
});
$('subsBtn').addEventListener('click', toggleSubs);
$('pause').addEventListener('click', togglePause);
$('cam').addEventListener('click', cycleCam);
$('boxBtn').addEventListener('click', toggleBox);
const toggleDemo = () => {
  demo.toggle();
  $('box').style.display = 'none';
  $('demoBtn').classList.toggle('on', demo.active);
  camera.fov = 34;
  camera.updateProjectionMatrix();
};
$('demoBtn').addEventListener('click', toggleDemo);
addEventListener('keydown', (e) => {
  if (e.code === 'Space') togglePause();
  else if (e.code === 'KeyC') cycleCam();
  else if (e.code === 'KeyB') toggleBox();
  else if (e.code === 'KeyT') toggleTac();
  else if (e.code === 'KeyS') toggleSubs();
  else if (e.code === 'KeyM') toggleDemo();
  else if (e.key >= '1' && e.key <= '4') (document.querySelectorAll<HTMLButtonElement>('#ctl [data-speed]')[Number(e.key) - 1])?.click();
});

// --- HUD updates ----------------------------------------------------------------------------
let subsTick = 0;
let seasonSaved = false;
let shownEvents = -1;
function updateHud() {
  $('s0').textContent = String(match.score[0]);
  $('s1').textContent = String(match.score[1]);
  $('q').textContent = match.phase === 'final' ? '종료' : `${match.quarter}Q`;
  if (match.phase === 'final' && seasonLink && !seasonSaved) {
    seasonSaved = true;
    const ok = seasonLink.finish(match);
    const back = $('back');
    back.textContent = ok ? '결과 저장됨 · 감독실로 돌아가기 →' : '결과를 저장하지 못했어요 · 감독실로 돌아가기 →';
    back.style.display = 'block';
  }
  $('clock').textContent = match.clockText();
  $('sc').textContent = String(Math.max(0, Math.ceil(match.shotClock)));
  subsTick += 1;
  if (subsTick % 15 === 0) renderSubs();
  for (const t of [0, 1] as const) {
    const el = $(`tf${t}`);
    el.textContent = `팀파울 ${match.teamFouls[t]}`;
    el.classList.toggle('bonus', match.teamFouls[t] >= BONUS_AT);
  }
  const n = match.events.length + match.score[0] * 1000 + match.score[1];
  if (n !== shownEvents) {
    shownEvents = n;
    $('feed').innerHTML = match.events
      .slice(-6)
      .map((e) => `<div class="row"><span class="tm">${e.quarter}Q ${e.clock}</span><span class="dot" style="background:${e.team === undefined ? '#8fa3c0' : e.team === 0 ? HOME.trim : AWAY.trim}"></span><span>${e.text}</span></div>`)
      .join('');
    const row = (d: PlayerDef) => {
      const s = match.state(d);
      const st = s.stats;
      const on = match.onCourt(d) ? '●' : '';
      return `<tr${s.fouledOut ? ' style="opacity:.45"' : ''}><td>${on} ${d.num} ${d.name}</td><td>${Math.floor(s.secs / 60)}</td><td>${st.pts}</td><td>${st.reb}</td><td>${st.ast}</td><td>${st.fgm}-${st.fga}</td><td>${st.tpm}-${st.tpa}</td><td>${st.ftm}-${st.fta}</td><td>${st.stl}</td><td>${st.pf}</td></tr>`;
    };
    $('box').innerHTML = `<table><tr><th>선수</th><th>출전</th><th>득점</th><th>리바</th><th>어시</th><th>야투</th><th>3점</th><th>자유투</th><th>스틸</th><th>파울</th></tr>${([0, 1] as const)
      .map((t) => `<tr class="team"><td colspan="10">${teams[t].name} · 팀파울 ${match.teamFouls[t]}</td></tr>` + match.roster(t).map(row).join(''))
      .join('')}</table>`;
  }
}

// --- Camera ------------------------------------------------------------------------------
const camPos = new THREE.Vector3(0, 10, 22);
const camLook = new THREE.Vector3();
const tmp = new THREE.Vector3();
function updateCamera(dt: number) {
  const b = ballBody.pos();
  const k = 1 - Math.exp(-dt * 2.2);
  let pos: THREE.Vector3;
  let look: THREE.Vector3;
  if (camMode === 'tv') {
    const fx = THREE.MathUtils.clamp(b.x, -9, 9);
    pos = tmp.set(fx * 0.85, 14, 19.5);
    look = new THREE.Vector3(fx, 0, b.z * 0.2);
  } else if (camMode === 'high') {
    // Steep tactical view from just under the centre-hung scoreboard.
    const fx = THREE.MathUtils.clamp(b.x, -7, 7);
    pos = tmp.set(fx * 0.8, 12.5, 6.5);
    look = new THREE.Vector3(fx * 0.9, 0, -0.3);
  } else {
    // Behind the offence, looking at the basket it attacks.
    const side = match.offense === 0 ? 1 : -1;
    pos = tmp.set(-side * 3 + b.x * 0.2, 6.5, b.z * 0.3);
    look = new THREE.Vector3(side * 12.7, 1.5, 0);
  }
  camPos.lerp(pos, k);
  camLook.lerp(look, k);
  const fov = camMode === 'high' ? 58 : camMode === 'end' ? 50 : 34;
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov += (fov - camera.fov) * k;
    camera.updateProjectionMatrix();
  }
  camera.position.copy(camPos);
  camera.lookAt(camLook);
}
camLook.set(0, 0.6, 0);

// --- Loop -----------------------------------------------------------------------------------
function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const pr = renderer.getPixelRatio();
  post.setSize(w * pr, h * pr);
  reflection.setSize(w * pr, h * pr);
}
addEventListener('resize', resize);
resize();
$('loading').remove();

const nets = { home: arena.root.getObjectByName('Net_home'), away: arena.root.getObjectByName('Net_away') };
const netBase = { home: nets.home?.scale.clone(), away: nets.away?.scale.clone() };
const netSway = { home: 0, away: 0 };
let lastScore = [0, 0];

if (import.meta.env.DEV) Object.assign(window, { __match: { match, scene, camera, avatars } });

const stepper = new FixedStepper(STEP_SEC, 1.5);
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => frame(Math.min(clock.getDelta(), 0.1)));
if (import.meta.env.DEV) Object.assign(window, { __frame: frame }); // manual stepping while the tab is hidden

function frame(dt: number) {
  const inDemo = demo.active;
  const simDt = paused || inDemo ? 0 : dt * speed;
  if (inDemo) demo.frame(dt);
  else stepper.advance(simDt, () => match.step(STEP_SEC));

  if (!inDemo) syncSubs();
  if (!inDemo) match.players.forEach((p, i) => {
    const holding = match.holder === p;
    avatars[i].update(p, simDt, holding);
    shadows[i].position.set(p.x, 0.005, p.z);
  });

  let t: { x: number; y: number; z: number } = ballBody.body.translation();
  const r = ballBody.body.rotation();
  // In a move or a dribble the ball is drawn exactly where this frame's pose has it.
  const holder = match.holder;
  if (holder && !inDemo) t = avatars[holder.id].heldBall(holder, anchorTmp) ?? t;
  if (match.ballKind === 'shot' && !inDemo) {
    for (const [i, p] of match.players.entries()) {
      const a = p.action === 'move' ? avatars[i].ballAnchor(p, anchorTmp) : null;
      if (a) t = a;
    }
  }
  ballMesh.position.set(t.x, t.y, t.z);
  ballMesh.quaternion.set(r.x, r.y, r.z, r.w);
  ballShadow.position.set(t.x, 0.006, t.z);
  ballShadow.scale.setScalar(0.35 + Math.min(1, t.y / 6) * 0.4);

  // Net sway on a make.
  for (const [i, side] of [
    [0, 'away'],
    [1, 'home'],
  ] as const) {
    if (match.score[i] !== lastScore[i]) netSway[side] = 0.6;
  }
  lastScore = [match.score[0], match.score[1]];
  for (const side of ['home', 'away'] as const) {
    const net = nets[side];
    const base = netBase[side];
    if (!net || !base) continue;
    netSway[side] = Math.max(0, netSway[side] - dt);
    applyNetSway(net, base, netSway[side] / 0.6);
  }

  if (!inDemo) updateCamera(dt);

  // Tags above heads.
  const w = innerWidth;
  const h = innerHeight;
  if (!inDemo) match.players.forEach((p, i) => {
    avatars[i].headPos(tmp);
    tmp.y += 0.3;
    tmp.project(camera);
    const el = tags[i];
    if (tmp.z > 1) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'flex';
    el.style.left = `${((tmp.x + 1) / 2) * w}px`;
    el.style.top = `${((1 - tmp.y) / 2) * h}px`;
    el.classList.toggle('ball', match.holder === p);
  });
  updateHud();

  reflection.update();
  post.render();
}
