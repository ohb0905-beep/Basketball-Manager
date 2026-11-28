// SPIKE: filmstrip / loop preview of the hand-keyed moves.
//   /moves.html?move=jumper            filmstrip of the keyed times, side view
//   /moves.html?move=jumper&view=front  (side | front | back | 34)
//   /moves.html?move=jumper&live&speed=0.3
//   /moves.html?move=Slide_L_Loop&live          (locomotion loops too)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadAvatarAssets } from '../avatars';
import { HandAnchor } from './ballAnchor';
import { LOCO_LOOPS, MOVE_CLIPS, type MoveDef, type MoveName } from './clips';
import { PoseTrack } from './keys';
import { Rig, bakeClip } from './rig';

const qs = new URLSearchParams(location.search);
const moveName = (qs.get('move') ?? 'jumper') as MoveName;
const view = qs.get('view') ?? 'side';
const live = qs.has('live');
const speed = Number(qs.get('speed') ?? 1);

const canvas = document.getElementById('app') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x20242b);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(3, 6, 4);
scene.add(sun);
const grid = new THREE.GridHelper(30, 30, 0x556070, 0x3a404a);
scene.add(grid);

const assets = await loadAvatarAssets();
const rig = new Rig(assets.template);
const def: MoveDef = MOVE_CLIPS[moveName] ?? LOCO_LOOPS[moveName as unknown as keyof typeof LOCO_LOOPS].def;
const clip = bakeClip(rig, moveName, def.keys);
const track = new PoseTrack(def.keys);
const times = qs.get('t') ? qs.get('t')!.split(',').map(Number) : def.keys.map((k) => k.t);

type Fig = { root: THREE.Group; mixer: THREE.AnimationMixer; anchor: HandAnchor; ball: THREE.Mesh; x: number };
const ballGeo = new THREE.SphereGeometry(0.12, 24, 12);
const ballMat = new THREE.MeshStandardMaterial({ color: 0xd2601f, roughness: 0.6 });
const facing = view === 'side' ? Math.PI / 2 : view === 'front' ? 0 : view === 'back' ? Math.PI : Math.PI / 4;

function figure(x: number): Fig {
  const root = new THREE.Group();
  const body = SkeletonUtils.clone(assets.template);
  root.add(body);
  root.updateMatrixWorld(true);
  const bones: Record<string, THREE.Bone> = {};
  body.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
    if ((o as THREE.Mesh).isMesh) o.frustumCulled = false;
  });
  const anchor = new HandAnchor(bones, 1, body);
  root.rotation.y = facing;
  root.position.x = x;
  scene.add(root);
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(clip).play();
  const ball = new THREE.Mesh(ballGeo, ballMat);
  scene.add(ball);
  return { root, mixer, anchor, ball, x };
}

function pose(f: Fig, t: number) {
  f.mixer.setTime(Math.min(t, clip.duration - 1e-3)); // the action loops: t = duration would wrap to 0
  // The move's own travel, in the figure's facing.
  const [l, fw] = track.travel(Math.min(t, clip.duration));
  f.root.position.set(f.x + Math.cos(facing) * l + Math.sin(facing) * fw, 0, -Math.sin(facing) * l + Math.cos(facing) * fw);
  f.root.updateMatrixWorld(true);
  const p = f.anchor.track(def.ball, t);
  f.ball.visible = !!p;
  if (p) f.ball.position.copy(p);
}

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
const spacing = 1.25;
let figs: Fig[];
let labels: HTMLDivElement[] = [];
if (live) {
  figs = [figure(0)];
  camera.position.set(view === 'side' ? 0 : 0, 1.3, 6);
  camera.lookAt(0, 1.1, 0);
} else {
  figs = times.map((_, i) => figure((i - (times.length - 1) / 2) * spacing));
  const width = times.length * spacing;
  camera.position.set(0, 1.4, width * 1.05 + 1.5);
  camera.lookAt(0, 1.15, 0);
  labels = times.map((t) => {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;transform:translateX(-50%);font:12px monospace;color:#9fb3d9';
    el.textContent = `t=${t.toFixed(2)}`;
    document.body.appendChild(el);
    return el;
  });
}
document.getElementById('info')!.textContent = `${moveName} · ${clip.duration.toFixed(2)}s · view=${view}`;

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let t = 0;
function frame() {
  if (live) {
    t = (t + clock.getDelta() * speed) % (clip.duration + 0.4);
    pose(figs[0], Math.min(t, clip.duration));
  } else {
    figs.forEach((f, i) => pose(f, times[i]));
    const v = new THREE.Vector3();
    figs.forEach((f, i) => {
      v.set(f.root.position.x, -0.08, 0).project(camera);
      labels[i].style.left = `${((v.x + 1) / 2) * innerWidth}px`;
      labels[i].style.top = `${((1 - v.y) / 2) * innerHeight}px`;
    });
  }
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
Object.assign(window, { __frame: frame, __ready: true });
