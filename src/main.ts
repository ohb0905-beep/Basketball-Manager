import * as THREE from 'three';
import { createBall } from './ball/ball';
import { COURT, type Side } from './court/spec';
import { createInput } from './input/input';
import { FixedStepper, STEP_SEC, createPhysics } from './physics/world';
import { createPlayer } from './player/controller';
import { createFloorReflection } from './scene/floorReflection';
import { applyNetSway } from './scene/netSway';
import { BAKE_GAIN, loadArena, loadEnvironment } from './scene/loadArena';
import { createPost } from './scene/post';

const canvas = document.getElementById('app') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050608);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 400);

// --- HUD ------------------------------------------------------------------------------
const hud = document.createElement('div');
hud.innerHTML = `
  <div id="stats" style="position:fixed;top:8px;left:8px;color:#9fb3d9;font:12px monospace"></div>
  <div id="cross" style="position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:rgba(255,255,255,.85);box-shadow:0 0 3px #000"></div>
  <div style="position:fixed;left:50%;bottom:40px;width:240px;height:8px;margin-left:-120px;background:rgba(0,0,0,.45);border-radius:4px;overflow:hidden">
    <div id="gauge" style="height:100%;width:0;background:linear-gradient(90deg,#ffc72c,#ff6b1a)"></div></div>
  <div id="score" style="position:fixed;top:8px;right:12px;color:#ffc72c;font:bold 18px system-ui"></div>
  <div id="start" style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(5,8,20,.55);color:#fff;font:16px/1.7 system-ui;text-align:center">
    <div><div style="font-size:22px;font-weight:700;margin-bottom:8px">Chase Center</div>
    클릭해서 시작<br><span style="opacity:.75">WASD 이동 · Shift 달리기 · 마우스 시점<br>왼쪽 버튼 꾹 → 놓아서 슛 · E 줍기 · R 공 소환 · Esc 일시정지</span></div></div>`;
document.body.appendChild(hud);
const $ = (id: string) => document.getElementById(id)!;
$('stats').textContent = 'loading Chase Center…';

// --- Arena ----------------------------------------------------------------------------
const [arena, env] = await Promise.all([
  loadArena(renderer, '/assets/chase_center.glb'),
  loadEnvironment(renderer, '/assets/env/court_center.hdr'),
]);
scene.add(arena.root);
scene.environment = env;
scene.environmentIntensity = BAKE_GAIN; // the env HDR shares the bake's radiance scale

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

// --- Play -------------------------------------------------------------------------------
const physics = await createPhysics(arena.colliders, arena.hoops);
const input = createInput(canvas);
input.state.yaw = -Math.PI / 2; // start facing the home basket (-X)
const player = createPlayer(physics, new THREE.Vector3(-4, 0, 0));

const nets: Record<Side, THREE.Object3D | undefined> = {
  home: arena.root.getObjectByName('Net_home'),
  away: arena.root.getObjectByName('Net_away'),
};
const netSway: Record<Side, number> = { home: 0, away: 0 };
const netBase: Record<Side, THREE.Vector3 | undefined> = { home: nets.home?.scale.clone(), away: nets.away?.scale.clone() };
let makes = 0;
const ball = createBall(physics, player, {
  onScore: (side) => {
    netSway[side] = 0.6;
    makes++;
    $('score').textContent = `${makes} 골`;
  },
});
ball.mesh.material = ballMaterial();
scene.add(ball.mesh);
input.onPointerLockLost(() => ball.cancelCharge());
document.addEventListener('pointerlockchange', () => {
  $('start').style.display = input.locked() ? 'none' : 'flex';
});

function ballMaterial(): THREE.MeshStandardMaterial {
  // Pebbled orange leather with the eight black channels, drawn on a canvas.
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c4531d';
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }
  g.strokeStyle = '#1a1210';
  g.lineWidth = 7;
  for (const x of [0, 256, 512, 768]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 512);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(0, 256);
  g.lineTo(1024, 256);
  g.stroke();
  for (const cx of [256, 768]) {
    g.beginPath();
    g.ellipse(cx, 256, 150, 256, 0, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    g.beginPath();
    g.ellipse(cx, 256, 150, 256, 0, Math.PI / 2, (3 * Math.PI) / 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, envMapIntensity: 1.0 });
}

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
window.addEventListener('resize', resize);
resize();

if (import.meta.env.DEV) Object.assign(window, { __app: { scene, camera, arena, ball, renderer } }); // devtools inspection

// Performance diagnosis: ?noreflect and/or ?nopost switch those passes off.
const qs = new URLSearchParams(location.search);
const DIAG = { noReflect: qs.has('noreflect'), noPost: qs.has('nopost') };

const stepper = new FixedStepper();
const clock = new THREE.Clock();
const look = new THREE.Vector3();
let frames = 0;
let last = performance.now();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  // Paused while the pointer is unlocked (Esc / start screen): no stepping, and since the
  // clock is still read every frame, resuming never replays the paused time.
  if (input.locked()) {
    stepper.advance(dt, () => {
      player.update(STEP_SEC, input.state);
      ball.update(STEP_SEC, input.state);
      physics.step();
    });
  } else {
    // Zero-length updates keep the view direction and the ball's mesh in sync while paused.
    player.update(0, input.state);
    ball.update(0, input.state);
  }

  camera.position.copy(player.eye());
  camera.lookAt(look.copy(camera.position).add(player.forward()));

  for (const side of ['home', 'away'] as const) {
    const net = nets[side];
    const base = netBase[side];
    if (!net || !base) continue;
    netSway[side] = Math.max(0, netSway[side] - dt);
    applyNetSway(net, base, netSway[side] / 0.6);
  }
  $('gauge').style.width = `${Math.round(ball.charge * 100)}%`;

  if (!DIAG.noReflect) reflection.update();
  if (DIAG.noPost) renderer.render(scene, camera);
  else post.render();

  frames++;
  const now = performance.now();
  if (now - last >= 1000) {
    $('stats').textContent = `${frames} fps · ${renderer.info.render.triangles.toLocaleString()} tris`;
    frames = 0;
    last = now;
  }
});
