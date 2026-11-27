// SPIKE: animated player avatars (Quaternius Universal Base Character + Universal
// Animation Library, both CC0). Kits are painted in the shader from the skin weights:
// vertices that follow the spine are jersey, pelvis/thighs are shorts, the rest is skin.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { SimPlayer } from './engine';
import { HandAnchor } from './moves/ballAnchor';
import { MOVE_CLIPS, type MoveName } from './moves/clips';
import { Rig, bakeClip, fillKeys, poseAt } from './moves/rig';

export const MODEL_HEIGHT_M = 1.81;

export type AvatarAssets = {
  template: THREE.Object3D;
  clips: Map<string, THREE.AnimationClip>;
  /** Hand-keyed basketball moves, baked once from moves/clips.ts. */
  moves: Map<MoveName, THREE.AnimationClip>;
  /** Height of the ball (model scale) at the dunk's slam frame, to lift short dunkers to the rim. */
  dunkBallY: number;
};

const JERSEY_BONES = new Set(['spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r']);
const SHORTS_BONES = new Set(['pelvis', 'thigh_l', 'thigh_r']);

export async function loadAvatarAssets(base = '/assets/players/'): Promise<AvatarAssets> {
  const loader = new GLTFLoader();
  const [char, anims] = await Promise.all([loader.loadAsync(`${base}player.gltf`), loader.loadAsync(`${base}anims.glb`)]);
  const template = char.scene;
  template.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    m.frustumCulled = false; // bounds are the bind pose; animated limbs leave them
    if (m.name === 'SuperHero_Male') addKitAttribute(m);
  });
  const clips = new Map(anims.animations.map((c) => [c.name, c] as const));
  const rig = new Rig(template);
  const anchor = new HandAnchor(rig.bones);
  const moves = new Map((Object.keys(MOVE_CLIPS) as MoveName[]).map((m) => [m, bakeClip(rig, m, MOVE_CLIPS[m].keys)] as const));
  const dunk = MOVE_CLIPS.dunk;
  const slam = dunk.ball.find(([, h]) => h === 'free')![0];
  rig.solve(poseAt(fillKeys(dunk.keys), slam));
  const dunkBallY = anchor.at('both')!.y;
  return { template, clips, moves, dunkBallY };
}

/** Per-vertex (jersey, shorts) weights from the skinning weights. */
function addKitAttribute(mesh: THREE.SkinnedMesh) {
  const g = mesh.geometry;
  const idx = g.getAttribute('skinIndex');
  const wt = g.getAttribute('skinWeight');
  const bones = mesh.skeleton.bones.map((b) => b.name);
  const kit = new Float32Array(idx.count * 2);
  for (let i = 0; i < idx.count; i++) {
    let j = 0;
    let s = 0;
    for (let k = 0; k < 4; k++) {
      const name = bones[idx.getComponent(i, k)];
      const w = wt.getComponent(i, k);
      if (JERSEY_BONES.has(name)) j += w;
      if (SHORTS_BONES.has(name)) s += w;
    }
    kit[i * 2] = j;
    kit[i * 2 + 1] = s;
  }
  g.setAttribute('kit', new THREE.BufferAttribute(kit, 2));
}

function kitMaterial(src: THREE.MeshStandardMaterial, jersey: string, shorts: string, trim: string, skin: number) {
  const mat = src.clone();
  const uniforms = {
    uJersey: { value: new THREE.Color(jersey) },
    uShorts: { value: new THREE.Color(shorts) },
    uTrim: { value: new THREE.Color(trim) },
    uSkin: { value: new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.36, 0.26, 0.21), skin) },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 kit;\nvarying vec2 vKit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = kit;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vKit;\nuniform vec3 uJersey;\nuniform vec3 uShorts;\nuniform vec3 uTrim;\nuniform vec3 uSkin;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float kj = smoothstep(0.42, 0.58, vKit.x);
        float ks = smoothstep(0.42, 0.58, vKit.y);
        // A thin trim band where jersey meets skin (arm holes, collar) and at the shorts' hem.
        float edgeJ = kj * (1.0 - smoothstep(0.58, 0.72, vKit.x));
        float edgeS = ks * (1.0 - smoothstep(0.58, 0.68, vKit.y)) * (1.0 - kj);
        vec3 skinCol = diffuseColor.rgb * uSkin;
        vec3 c = mix(skinCol, uJersey, kj);
        c = mix(c, uShorts, ks * (1.0 - kj));
        c = mix(c, uTrim, max(edgeJ, edgeS) * 0.9);
        diffuseColor.rgb = c;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.55, max(kj, ks));`,
      );
  };
  mat.customProgramCacheKey = () => 'kit-v1';
  return mat;
}

type Clip = 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop' | 'Crouch_Idle_Loop' | 'Crouch_Fwd_Loop' | 'Jump_Start';

/** Nominal ground speed (m/s at model scale 1) each locomotion clip was authored for. */
const CLIP_SPEED: Partial<Record<Clip, number>> = { Walk_Loop: 1.4, Jog_Fwd_Loop: 3.4, Sprint_Loop: 6.2, Crouch_Fwd_Loop: 1.3 };

export class Avatar {
  readonly root = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly weights = new Map<string, number>();
  private readonly anchor: HandAnchor;
  private readonly dunkLift: number;
  private moveSeq = -1;
  private readonly bones: Record<string, THREE.Bone> = {};
  private readonly scale: number;
  private armW = 0;

  constructor(assets: AvatarAssets, kit: { jersey: string; shorts: string; trim: string }, skin: number, heightM: number) {
    const body = SkeletonUtils.clone(assets.template);
    this.scale = heightM / MODEL_HEIGHT_M;
    body.scale.setScalar(this.scale);
    this.root.add(body);
    body.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh && m.name === 'SuperHero_Male') m.material = kitMaterial(m.material as THREE.MeshStandardMaterial, kit.jersey, kit.shorts, kit.trim, skin);
      if ((o as THREE.Bone).isBone) this.bones[o.name] = o as THREE.Bone;
    });
    this.root.updateMatrixWorld(true);
    this.anchor = new HandAnchor(this.bones, this.scale, body);
    // Our model's arms are short for a basketball player: lift dunkers so the ball clears the rim.
    this.dunkLift = Math.max(0, 3.38 - assets.dunkBallY * this.scale);
    this.mixer = new THREE.AnimationMixer(body);
    for (const [name, clip] of assets.moves) {
      const a = this.mixer.clipAction(clip);
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.timeScale = 0; // driven from the engine's clock
      this.actions.set(name, a);
    }
    for (const name of ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Start'] as Clip[]) {
      const clip = assets.clips.get(name);
      if (!clip) continue;
      const a = this.mixer.clipAction(clip);
      if (name === 'Jump_Start') {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      this.actions.set(name, a);
    }
    // Every loop runs all the time; update() only moves the blend weights.
    for (const [name, a] of this.actions) {
      if (name === 'Jump_Start' || assets.moves.has(name as MoveName)) continue;
      const w = name === 'Idle_Loop' ? 1 : 0;
      a.setEffectiveWeight(w).play();
      a.time = Math.random() * a.getClip().duration;
      this.weights.set(name, w);
    }
  }

  update(p: SimPlayer, dt: number, holding: boolean) {
    this.root.position.set(p.x, 0, p.z);
    this.root.rotation.y = p.facing;
    const speed = Math.hypot(p.vx, p.vz) / this.scale;

    // Target weights always sum to 1, so the rest pose never shows through. The crouch
    // clips are a deep sneak; mixed half-and-half with the upright clip they read as a
    // defensive stance.
    const target = new Map<string, number>();
    const moving = p.action === 'move' && p.move;
    if (moving) {
      const a = this.actions.get(p.move!)!;
      if (p.moveSeq !== this.moveSeq) {
        this.moveSeq = p.moveSeq;
        a.reset().play();
        a.timeScale = 0;
      }
      a.time = Math.min(p.actionT, a.getClip().duration - 1e-3);
      target.set(p.move!, 1);
    } else if (p.action === 'jump') target.set('Jump_Start', 1);
    else if (p.stance) {
      const walking = speed > 0.5;
      target.set(walking ? 'Crouch_Fwd_Loop' : 'Crouch_Idle_Loop', 0.5);
      target.set(walking ? 'Walk_Loop' : 'Idle_Loop', 0.5);
    } else target.set(speed < 0.35 ? 'Idle_Loop' : speed < 1.9 ? 'Walk_Loop' : speed < 4.6 ? 'Jog_Fwd_Loop' : 'Sprint_Loop', 1);

    const jump = this.actions.get('Jump_Start');
    if (jump && target.has('Jump_Start') && (this.weights.get('Jump_Start') ?? 0) < 0.05) jump.reset().play();
    const k = Math.min(1, dt * (moving ? 18 : target.has('Jump_Start') ? 14 : 7));
    for (const [name, a] of this.actions) {
      const prev = this.weights.get(name) ?? 0;
      const w = prev + ((target.get(name) ?? 0) - prev) * k;
      this.weights.set(name, w);
      a.setEffectiveWeight(w);
      if (MOVE_CLIPS[name as MoveName]) continue;
      const nominal = CLIP_SPEED[name as Clip];
      a.timeScale = nominal ? THREE.MathUtils.clamp(speed / nominal, 0.6, 1.6) : name === 'Jump_Start' ? 1.3 : 1;
    }

    // Jump: lift the whole body a little while airborne.
    const air = p.action === 'jump' ? Math.max(0, Math.sin(Math.min(1, p.actionT / 0.75) * Math.PI)) : 0;
    this.root.position.y = air * 0.45;
    if (moving && p.move === 'dunk') {
      // Extra lift over the clip's own jump, peaking from the slam through the hang.
      const t = p.actionT;
      const up = THREE.MathUtils.smoothstep(t, 0.3, 0.6);
      const down = 1 - THREE.MathUtils.smoothstep(t, 0.9, 1.08);
      this.root.position.y = this.dunkLift * up * down;
    }

    this.mixer.update(dt);
    this.root.updateMatrixWorld(true);

    // Procedural arms on top of the clip.
    const want = moving ? 0 : p.action === 'pass' ? 1 : holding ? 0.75 : 0;
    this.armW += (want - this.armW) * Math.min(1, dt * 12);
    if (this.armW < 0.02) return;
    const fwd = new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(fwd, up); // character's right hand side
    if (p.action === 'pass') {
      const arm = fwd.clone().addScaledVector(up, -0.1).normalize();
      this.aimArm('r', arm, fwd, this.armW);
      this.aimArm('l', arm, fwd, this.armW);
    } else {
      // Dribbling hand (whichever has the ball): arm down and forward.
      const side = p.hand > 0 ? 1 : -1;
      const arm = up.clone().multiplyScalar(-1).addScaledVector(fwd, 0.45).addScaledVector(right, 0.25 * side).normalize();
      const fore = up.clone().multiplyScalar(-0.6).addScaledVector(fwd, 0.8).normalize();
      this.aimArm(side > 0 ? 'r' : 'l', arm, fore, this.armW);
    }
  }

  private aimArm(side: 'l' | 'r', upperDir: THREE.Vector3, foreDir: THREE.Vector3, w: number) {
    const ua = this.bones[`upperarm_${side}`];
    const la = this.bones[`lowerarm_${side}`];
    const hand = this.bones[`hand_${side}`];
    if (!ua || !la || !hand) return;
    aimBone(ua, la, upperDir, w);
    aimBone(la, hand, foreDir, w);
  }

  /** Where the ball is while this player's move holds it (null once released, or no move). */
  ballAnchor(p: SimPlayer, out = new THREE.Vector3()): THREE.Vector3 | null {
    if (p.action !== 'move' || !p.move) return null;
    return this.anchor.track(MOVE_CLIPS[p.move].ball, p.actionT, out);
  }

  /** Ball centre in one hand's palm, from the current pose. */
  handBall(side: 'l' | 'r', out = new THREE.Vector3()): THREE.Vector3 {
    return this.anchor.hand(side, out);
  }

  /** World position of the head bone (for the name tag). */
  headPos(out: THREE.Vector3): THREE.Vector3 {
    return this.bones.Head ? this.bones.Head.getWorldPosition(out) : out.copy(this.root.position);
  }
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
const _pq = new THREE.Quaternion();

/** Rotate `bone` so the direction to `child` points along `dir` (world), blended by w. */
function aimBone(bone: THREE.Bone, child: THREE.Object3D, dir: THREE.Vector3, w: number) {
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  const cur = _b.sub(_a).normalize();
  _q.setFromUnitVectors(cur, dir);
  bone.getWorldQuaternion(_wq);
  _wq.premultiply(_q);
  bone.parent!.getWorldQuaternion(_pq);
  _pq.invert().multiply(_wq);
  bone.quaternion.slerp(_pq, w);
  bone.updateMatrixWorld(true);
}
