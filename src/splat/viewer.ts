// 3DGS comparison viewer: the Chase Center splat trained (Brush) from the 2025 home-opener
// FPV flythrough, rendered with Spark. Free-fly camera; ?file=<name>.ply picks an export.
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';
import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';

const canvas = document.getElementById('app') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.01, 1000);
scene.add(new SparkRenderer({ renderer }));

const file = new URLSearchParams(location.search).get('file') ?? 'chase_fpv_30000.ply';
const splat = new SplatMesh({ url: `/assets/splat/${encodeURIComponent(file)}` });
splat.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI); // COLMAP is y-down
scene.add(splat);
let loadState = 'loading splat…';
splat.initialized.then(
  () => (loadState = `${splat.packedSplats?.numSplats?.toLocaleString() ?? '?'} splats`),
  (e: unknown) => (loadState = `load failed: ${String(e)}`),
);
if (import.meta.env.DEV) Object.assign(window, { __splat: { splat, camera, scene } });

// Drone camera poses from COLMAP, mapped through the same 180-degree X flip as the splat.
type Cam = { name: string; center: number[]; forward: number[]; up: number[] };
const flip = (v: number[]) => new THREE.Vector3(v[0], -v[1], -v[2]);
const cams: Cam[] = await fetch('/assets/splat/cameras.json').then((r) => (r.ok ? r.json() : []));
let camIndex = Math.floor(cams.length / 2);
function jumpToCam(i: number): void {
  if (!cams.length) return;
  camIndex = (i + cams.length) % cams.length;
  const c = cams[camIndex];
  camera.position.copy(flip(c.center));
  camera.up.copy(flip(c.up));
  camera.lookAt(flip(c.center).add(flip(c.forward)));
  camera.up.set(0, 1, 0);
}
jumpToCam(camIndex);
window.addEventListener('keydown', (e) => {
  if (e.code === 'BracketRight') jumpToCam(camIndex + 5);
  if (e.code === 'BracketLeft') jumpToCam(camIndex - 5);
});

const hud = document.createElement('div');
hud.style.cssText = 'position:fixed;top:8px;left:8px;color:#9fb3d9;font:12px/1.6 monospace;pointer-events:none';
document.body.appendChild(hud);
const help = `3DGS · ${file}<br>클릭: 시작 · WASD 이동 · Q/E 아래/위 · Shift 빠르게 · 휠: 속도 · [ ] 드론 시점 이동 · Esc 해제`;

const controls = new PointerLockControls(camera, document.body);
document.addEventListener('click', () => controls.lock());
scene.add(controls.object);

const keys = new Set<string>();
window.addEventListener('keydown', (e) => keys.add(e.code));
window.addEventListener('keyup', (e) => keys.delete(e.code));
let speed = 2.0; // scene units per second (COLMAP scale is arbitrary)
window.addEventListener('wheel', (e) => {
  speed = Math.min(200, Math.max(0.05, speed * (e.deltaY < 0 ? 1.25 : 0.8)));
});

function resize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let frames = 0;
let last = performance.now();
let fps = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (controls.isLocked) {
    const v = speed * (keys.has('ShiftLeft') ? 4 : 1) * dt;
    if (keys.has('KeyW')) controls.moveForward(v);
    if (keys.has('KeyS')) controls.moveForward(-v);
    if (keys.has('KeyD')) controls.moveRight(v);
    if (keys.has('KeyA')) controls.moveRight(-v);
    if (keys.has('KeyE')) controls.object.position.y += v;
    if (keys.has('KeyQ')) controls.object.position.y -= v;
  }
  renderer.render(scene, camera);
  frames++;
  const now = performance.now();
  if (now - last >= 1000) {
    fps = frames;
    frames = 0;
    last = now;
  }
  hud.innerHTML = `${help}<br>${loadState} · ${fps} fps · 속도 ${speed.toFixed(2)}`;
});
