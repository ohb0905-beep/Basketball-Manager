// SPIKE: animated player avatars (Quaternius Universal Base Character + Universal
// Animation Library, both CC0). Kits are painted in the shader from the skin weights:
// vertices that follow the spine are jersey, pelvis/thighs are shorts, the rest is skin.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { HOOP } from '../court/spec';
import { attackHoop, CONTEST_JUMP_SEC, MOVE_TIMING, type SimPlayer } from './engine';
import { BALL_R, makeDribble, sampleDribble } from './dribble';
import { HandAnchor } from './moves/ballAnchor';
import { LOCO_LOOPS, MOVE_CLIPS, type LocoLoop, type MoveName } from './moves/clips';
import { Rig, bakeClip, fillKeys, poseAt } from './moves/rig';

export const MODEL_HEIGHT_M = 1.81;
/** Ball centre at the slam: just over the front of the rim (rim 3.05 + ball radius + a little). */
const DUNK_BALL_Y = 3.22;

export type AvatarAssets = {
  template: THREE.Object3D;
  clips: Map<string, THREE.AnimationClip>;
  /** Hand-keyed basketball moves, baked once from moves/clips.ts. */
  moves: Map<MoveName, THREE.AnimationClip>;
  /** Height of the ball (model scale) at the dunk's slam frame, to lift short dunkers to the rim. */
  dunkBallY: number;
  /** How far the dunk clip itself raises the pelvis at the slam above standing (model scale). */
  dunkRise: number;
  /** When each foot lands in the locomotion loops, as a fraction of the loop (for dribble rhythm). */
  strikes: Partial<Record<Clip, { r: number; l: number }>>;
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
  lengthenArms(template, clips);
  const rig = new Rig(template);
  const anchor = new HandAnchor(rig.bones);
  const moves = new Map((Object.keys(MOVE_CLIPS) as MoveName[]).map((m) => [m, bakeClip(rig, m, MOVE_CLIPS[m].keys)] as const));
  const dunk = MOVE_CLIPS.dunk;
  const slam = dunk.ball.find(([, h]) => h === 'free')![0];
  rig.solve(poseAt(fillKeys(dunk.keys), slam));
  const dunkBallY = anchor.at('both')!.y;
  const dunkRise = poseAt(fillKeys(dunk.keys), slam).hips[1] - 0.93;
  // Defensive slide and backpedal, keyed like the moves, played as loops.
  for (const [name, loop] of Object.entries(LOCO_LOOPS)) clips.set(name, bakeClip(rig, name, loop.def.keys));
  const strikes = footStrikes(rig.root, clips);
  return { template, clips, moves, dunkBallY, dunkRise, strikes };
}

/**
 * The character's arms are short for a basketball player: the upper arm is ~0.14 of its
 * height where people's is ~0.19, the forearm a little short too (standing reach ~1.2x
 * height, players ~1.33x). Lengthen them, in the rest pose and in the animation clips that
 * key the bone offsets, so the skin stretches to match.
 */
const ARM_K: Record<string, number> = { lowerarm: 1.3, hand: 1.1 }; // offset of each bone from its parent
function lengthenArms(template: THREE.Object3D, clips: Map<string, THREE.AnimationClip>) {
  for (const s of ['l', 'r']) for (const [b, k] of Object.entries(ARM_K)) template.getObjectByName(`${b}_${s}`)!.position.multiplyScalar(k);
  for (const c of clips.values()) {
    for (const tr of c.tracks) {
      const m = /^(lowerarm|hand)_[lr]\.position$/.exec(tr.name);
      if (!m) continue;
      for (let i = 0; i < tr.values.length; i++) tr.values[i] *= ARM_K[m[1]];
    }
  }
}

/** For each run/walk loop: the fraction of the loop where each foot is lowest (lands). */
function footStrikes(body: THREE.Object3D, clips: Map<string, THREE.AnimationClip>): AvatarAssets['strikes'] {
  const out: AvatarAssets['strikes'] = {};
  const foot = { r: body.getObjectByName('foot_r')!, l: body.getObjectByName('foot_l')! };
  const p = new THREE.Vector3();
  for (const name of ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop'] as Clip[]) {
    const clip = clips.get(name);
    if (!clip) continue;
    const mixer = new THREE.AnimationMixer(body);
    mixer.clipAction(clip).play();
    const low = { r: [9, 0], l: [9, 0] };
    const n = 120;
    for (let i = 0; i < n; i++) {
      mixer.setTime((i / n) * clip.duration);
      body.updateMatrixWorld(true);
      for (const s of ['r', 'l'] as const) {
        const y = foot[s].getWorldPosition(p).y;
        if (y < low[s][0]) low[s] = [y, i / n];
      }
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(body);
    out[name] = { r: low.r[1], l: low.l[1] };
  }
  return out;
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

type Clip = 'Idle_Loop' | 'Walk_Loop' | 'Jog_Fwd_Loop' | 'Sprint_Loop' | 'Crouch_Idle_Loop' | 'Crouch_Fwd_Loop' | 'Jump_Start' | LocoLoop;

/** Nominal ground speed (m/s at model scale 1) each locomotion clip was authored for. */
const CLIP_SPEED: Partial<Record<Clip, number>> = {
  Walk_Loop: 1.4,
  Jog_Fwd_Loop: 3.4,
  Sprint_Loop: 6.2,
  Crouch_Fwd_Loop: 1.3,
  ...Object.fromEntries(Object.entries(LOCO_LOOPS).map(([n, l]) => [n, l.speed])),
};

export class Avatar {
  readonly root = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly weights = new Map<string, number>();
  private readonly anchor: HandAnchor;
  private readonly dunkLift: number;
  /** Lift of the body while hanging on the rim (where the drop after a dunk starts from). */
  private hangY: number | null = null;
  private moveSeq = -1;
  private readonly bones: Record<string, THREE.Bone> = {};
  private readonly scale: number;
  private armW = 0;
  /** IK on this character's own skeleton (the dribbling arm). */
  private readonly ik: Rig;
  private readonly strikes: AvatarAssets['strikes'];
  private dribW = 0;
  private dribblePhase = 0;
  private dribbling = false;
  /** Where this frame's pose has the ball while dribbling (null when not). */
  private dribbleBall: THREE.Vector3 | null = null;
  /** The chest as the animation had it this frame (the dribble lean goes on top of this). */
  private chestBase: THREE.Quaternion | null = null;

  /** `jumpM`: the player's best vertical jump (m), which caps how high a dunk goes. */
  constructor(assets: AvatarAssets, kit: { jersey: string; shorts: string; trim: string }, skin: number, heightM: number, jumpM = 0.9) {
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
    this.ik = new Rig(body, false); // still in the rest pose here
    this.strikes = assets.strikes;
    // Lift dunkers whose slam leaves the ball short of the rim, but never past what their legs
    // can do: the clip's own jump plus the lift stays within the player's vertical.
    const need = DUNK_BALL_Y - assets.dunkBallY * this.scale;
    this.dunkLift = THREE.MathUtils.clamp(need, 0, Math.max(0, jumpM - assets.dunkRise * this.scale));
    this.mixer = new THREE.AnimationMixer(body);
    for (const [name, clip] of assets.moves) {
      const a = this.mixer.clipAction(clip);
      a.setLoop(THREE.LoopOnce, 1);
      a.clampWhenFinished = true;
      a.timeScale = 0; // driven from the engine's clock
      this.actions.set(name, a);
    }
    const loops: Clip[] = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Start'];
    for (const name of [...loops, ...(Object.keys(LOCO_LOOPS) as LocoLoop[])]) {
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
        this.hangY = null;
        a.reset().play();
        a.timeScale = 0;
      }
      a.time = Math.min(p.actionT, a.getClip().duration - 1e-3);
      target.set(p.move!, 1);
    } else if (p.action === 'jump' || this.contestAir(p) > 0) target.set('Jump_Start', 1);
    else this.locomotion(p, speed, target);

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
      a.timeScale = nominal ? THREE.MathUtils.clamp(speed / nominal, 0.6, 1.8) : name === 'Jump_Start' ? 1.3 : 1;
    }

    // Jump: lift the whole body a little while airborne.
    const air = p.action === 'jump' ? Math.max(0, Math.sin(Math.min(1, p.actionT / 0.75) * Math.PI)) : 0;
    this.root.position.y = air * 0.45 + this.contestAir(p) * 0.5 * this.scale;
    if (moving && p.move === 'dunk') {
      // Extra lift over the clip's own jump, peaking from the slam through the hang.
      const t = p.actionT;
      const up = THREE.MathUtils.smoothstep(t, 0.3, 0.6);
      // After letting go of the rim the drop starts from where the body hung and speeds up
      // like a fall (the clip lands at 1.24).
      const k = THREE.MathUtils.clamp((t - 0.9) / (1.22 - 0.9), 0, 1);
      this.root.position.y = t < 0.9 ? this.dunkLift * up : (this.hangY ?? this.dunkLift) * (1 - k * k);
    }

    this.mixer.update(dt);
    this.root.updateMatrixWorld(true);
    if (moving && p.move === 'dunk') this.rimGrab(p);
    this.contestArm(p, dt);
    this.screenArms(p, dt);
    this.boxOutArms(p, dt);
    this.reboundHands(p, holding);

    // Dribbling: the hand rides the ball (IK on top of the clip).
    const dribbling = holding && !moving && !p.triple && p.action !== 'pass' && p.action !== 'jump' && p.action !== 'catch';
    if (dribbling && !this.dribbling) this.dribblePhase = 0; // the ball is in the hand now
    this.dribbling = dribbling;
    this.dribW += ((dribbling ? 1 : 0) - this.dribW) * Math.min(1, dt * 15);
    this.dribbleBall = dribbling ? this.dribble(p, dt, speed * this.scale) : null;

    this.passArms(p, dt, holding);
  }

  /**
   * Arms for passing and catching. Passer: from the chest (chest), from the waist pushed
   * down (bounce) or from over the head (lob, overhead), arms extending after the ball with
   * the thumbs turning down. Receiver: hands up and out to the ball, then the catch held at
   * the chest.
   */
  private catchBall: THREE.Vector3 | null = null;
  private passArms(p: SimPlayer, dt: number, holding: boolean) {
    this.catchBall = null;
    const s = this.scale;
    const fwd = new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
    const base = this.root.position;
    const at = (f: number, y: number) => base.clone().addScaledVector(fwd, f * s).setY(base.y + y * s);
    let target: THREE.Vector3 | null = null;
    if (p.action === 'pass') {
      const k = THREE.MathUtils.smoothstep(p.actionT, 0, 0.22);
      const high = p.passKind === 'lob' || p.passKind === 'overhead';
      const [y0, y1] = high ? [1.95, 1.9] : p.passKind === 'bounce' ? [1.05, 0.8] : [1.3, 1.28];
      target = at(0.3 + 0.32 * k, y0 + (y1 - y0) * k);
    } else if (p.passIn) target = at(0.5, 1.3);
    else if (p.action === 'catch' && holding) {
      target = at(0.32, 1.28);
      this.catchBall = target;
    } else if (p.triple && holding && p.action === 'none') {
      // Triple threat: ball tucked at the right hip, both hands on it, ready to go any way.
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
      target = at(0.24, 1.0).addScaledVector(right, 0.16 * s);
      this.catchBall = target;
    }
    this.armW += ((target ? 1 : 0) - this.armW) * Math.min(1, dt * 14);
    if (this.armW < 0.02 || !target) return;
    this.twoHands(target, p.facing, this.armW);
  }

  /** Both hands to a point (wrists placed so a ball would sit between the palms). */
  private twoHands(at: THREE.Vector3, facing: number, w: number, spread = 0.13) {
    const fwd = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(fwd, up);
    for (const [k, side] of [['r', 1], ['l', -1]] as const) {
      const palm = right.clone().multiplyScalar(-side); // facing the ball between the hands
      const toBall = at.clone().sub(this.bones[`upperarm_${k}`].getWorldPosition(new THREE.Vector3())).normalize();
      const fingers = toBall.clone().addScaledVector(palm, -toBall.dot(palm)).normalize();
      const wrist = at
        .clone()
        .addScaledVector(right, side * spread * this.scale)
        .addScaledVector(fingers, -0.075 * this.scale);
      const pole = right.clone().multiplyScalar(side).addScaledVector(up, -0.6);
      const names = [`upperarm_${k}`, `lowerarm_${k}`, `hand_${k}`];
      const before = names.map((n) => this.bones[n].quaternion.clone());
      this.ik.reach(k, wrist, pole, fingers, palm, 0.15);
      if (w < 0.999) names.forEach((n, i) => this.bones[n].quaternion.slerpQuaternions(before[i], this.bones[n].quaternion.clone(), w));
      this.root.updateMatrixWorld(true);
    }
  }

  /**
   * Rebound: both hands go up to where the ball is taken, then pull it down under the chin
   * (elbows out) for the landing. While it is in the air the ball sits between the hands.
   */
  private reboundBall: THREE.Vector3 | null = null;
  private reboundHands(p: SimPlayer, holding: boolean) {
    this.reboundBall = null;
    if (p.action !== 'jump' || !p.reach || !holding) return;
    const t = p.actionT;
    const s = this.scale;
    const fwd = new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
    const chin = this.root.position.clone().addScaledVector(fwd, 0.28 * s).setY(this.root.position.y + 1.42 * s);
    // The grab point, but within reach of the shoulders.
    const sh = this.bones.upperarm_r.getWorldPosition(new THREE.Vector3()).add(this.bones.upperarm_l.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    const grab = new THREE.Vector3(p.reach.x, p.reach.y, p.reach.z);
    const arm = 0.6 * s;
    if (grab.distanceTo(sh) > arm) grab.copy(sh).addScaledVector(grab.clone().sub(sh).normalize(), arm);
    const k = THREE.MathUtils.smoothstep(t, 0.15, 0.45);
    const at = grab.lerp(chin, k);
    const w = Math.min(1, t / 0.08) * (1 - THREE.MathUtils.smoothstep(t, 0.7, 0.8));
    this.twoHands(at, p.facing, w, 0.13 + 0.03 * k);
    // The ball was taken where the engine found it (often above these hands at take-off):
    // it comes down into them over the first moments instead of jumping there.
    const caught = THREE.MathUtils.smoothstep(t, 0, 0.2);
    this.reboundBall = new THREE.Vector3(p.reach.x, p.reach.y, p.reach.z).lerp(at, caught);
  }

  /** Box-out: arms spread wide at the hips, elbows up and out, holding the space. */
  private boxW = 0;
  private boxOutArms(p: SimPlayer, dt: number) {
    this.boxW += ((p.boxOut ? 1 : 0) - this.boxW) * Math.min(1, dt * 8);
    if (this.boxW < 0.01) return;
    const s = this.scale;
    const fwd = new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(fwd, up);
    for (const [k, side] of [['r', 1], ['l', -1]] as const) {
      const wrist = this.root.position.clone().addScaledVector(right, side * 0.62 * s).addScaledVector(fwd, 0.05 * s).setY(this.root.position.y + 1.08 * s);
      const fingers = right.clone().multiplyScalar(side).addScaledVector(up, 0.5).normalize();
      const palm = fwd.clone().negate();
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      const pole = right.clone().multiplyScalar(side).addScaledVector(up, 0.4).addScaledVector(fwd, -0.4);
      const names = [`upperarm_${k}`, `lowerarm_${k}`, `hand_${k}`];
      const before = names.map((n) => this.bones[n].quaternion.clone());
      this.ik.reach(k, wrist, pole, fingers, palm);
      if (this.boxW < 0.999) names.forEach((n, i) => this.bones[n].quaternion.slerpQuaternions(before[i], this.bones[n].quaternion.clone(), this.boxW));
      this.root.updateMatrixWorld(true);
    }
  }

  /** Setting a screen: wide, low, arms crossed in front of the hips (no hands out to hold). */
  private screenW = 0;
  private screenArms(p: SimPlayer, dt: number) {
    this.screenW += ((p.action === 'screen' ? 1 : 0) - this.screenW) * Math.min(1, dt * 10);
    if (this.screenW < 0.01) return;
    const s = this.scale;
    const fwd = new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(fwd, up);
    const base = this.root.position.clone();
    for (const [k, side] of [['r', 1], ['l', -1]] as const) {
      // Each hand across to the other hip, the right one in front.
      const wrist = base
        .clone()
        .addScaledVector(right, -side * 0.1 * s)
        .addScaledVector(fwd, (side > 0 ? 0.26 : 0.22) * s)
        .setY((side > 0 ? 0.92 : 0.96) * s);
      const fingers = right.clone().multiplyScalar(-side).addScaledVector(up, -0.4).normalize();
      const palm = fwd.clone().negate();
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      const pole = right.clone().multiplyScalar(side).addScaledVector(up, -0.5).addScaledVector(fwd, 0.3);
      const names = [`upperarm_${k}`, `lowerarm_${k}`, `hand_${k}`];
      const before = names.map((n) => this.bones[n].quaternion.clone());
      this.ik.reach(k, wrist, pole, fingers, palm);
      if (this.screenW < 0.999) names.forEach((n, i) => this.bones[n].quaternion.slerpQuaternions(before[i], this.bones[n].quaternion.clone(), this.screenW));
      this.root.updateMatrixWorld(true);
    }
  }

  /** 0..1..0 over a contest's jump (0 on the floor). */
  private contestAir(p: SimPlayer): number {
    const c = p.action === 'contest' ? p.contest : null;
    if (!c || c.jumpAt === null) return 0;
    const k = (p.actionT - c.jumpAt) / CONTEST_JUMP_SEC;
    return k > 0 && k < 1 ? Math.sin(k * Math.PI) : 0;
  }

  /** Contest: the arm nearer the ball goes up at it, straight, palm to the shooter. */
  private contestW = 0;
  private contestArm(p: SimPlayer, dt: number) {
    const c = p.action === 'contest' ? p.contest : null;
    this.contestW += ((c ? 1 : 0) - this.contestW) * Math.min(1, dt * 10);
    if (this.contestW < 0.01 || !c) return;
    const aim = new THREE.Vector3(c.aim.x, c.aim.y, c.aim.z);
    // The hand on the ball's side (the shooter's right hand is in front of our left).
    const fwd = new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const toBall = aim.clone().sub(this.root.position);
    const k = toBall.dot(right) >= 0 ? 'r' : 'l';
    const sh = this.bones[`upperarm_${k}`].getWorldPosition(new THREE.Vector3());
    const reach =
      sh.distanceTo(this.bones[`lowerarm_${k}`].getWorldPosition(new THREE.Vector3())) +
      this.bones[`lowerarm_${k}`].getWorldPosition(new THREE.Vector3()).distanceTo(this.bones[`hand_${k}`].getWorldPosition(new THREE.Vector3()));
    // Straight at the ball, but never below shoulder height (a contest goes up).
    const dir = aim.clone().sub(sh);
    dir.y = Math.max(dir.y, 0.6 * Math.hypot(dir.x, dir.z) + 0.2);
    dir.normalize();
    const wrist = sh.clone().addScaledVector(dir, reach * 0.97);
    const palm = fwd.clone().addScaledVector(dir, -fwd.dot(dir)).normalize(); // facing the shooter
    const pole = right.clone().multiplyScalar(k === 'r' ? 1 : -1).addScaledVector(new THREE.Vector3(0, 1, 0), -0.5);
    const fingerBones = ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap((f) => ['01', '02', '03'].map((j) => `${f}_${j}_${k}`)).filter((n) => this.bones[n]);
    const names = [`upperarm_${k}`, `lowerarm_${k}`, `hand_${k}`, ...fingerBones];
    const before = names.map((n) => this.bones[n].quaternion.clone());
    // Open hand, fingers spread up at the ball.
    this.ik.reach(k, wrist, pole, dir, palm.lengthSq() > 1e-6 ? palm : fwd, 0.05);
    if (this.contestW < 0.999) names.forEach((n, i) => this.bones[n].quaternion.slerpQuaternions(before[i], this.bones[n].quaternion.clone(), this.contestW));
    this.root.updateMatrixWorld(true);
  }

  /**
   * Which loops to play for the way the player is moving relative to where they face:
   * forward is walk/jog/sprint (crouched in a defensive stance), sideways a defensive slide,
   * backwards a backpedal, blended by direction so a diagonal mixes the two nearest.
   */
  private locomotion(p: SimPlayer, speed: number, target: Map<string, number>) {
    const add = (name: string, w: number) => w > 0 && target.set(name, (target.get(name) ?? 0) + w);
    if (speed < 0.35) {
      if (p.stance) {
        add('Crouch_Idle_Loop', 0.5);
        add('Idle_Loop', 0.5);
      } else add('Idle_Loop', 1);
      return;
    }
    // Velocity in the body's frame (model scale): forward and to the character's left.
    const s = Math.sin(p.facing);
    const c = Math.cos(p.facing);
    const f = (p.vx * s + p.vz * c) / this.scale;
    const l = (p.vx * c - p.vz * s) / this.scale;
    const sum = Math.abs(f) + Math.abs(l) || 1;
    const wf = Math.max(0, f) / sum;
    if (wf > 0) {
      if (p.stance) {
        add('Crouch_Fwd_Loop', 0.5 * wf);
        add('Walk_Loop', 0.5 * wf);
      } else add(speed < 1.9 ? 'Walk_Loop' : speed < 4.6 ? 'Jog_Fwd_Loop' : 'Sprint_Loop', wf);
    }
    add('Backpedal_Loop', Math.max(0, -f) / sum);
    add('Slide_L_Loop', Math.max(0, l) / sum);
    add('Slide_R_Loop', Math.max(0, -l) / sum);
  }

  /**
   * After the slam the hands take hold of the rim: two grips on the front of the ring
   * (the side facing the player), palms over it, fingers curled round. The body hangs at
   * a height the arms can reach from, then lets go and drops to the landing.
   */
  private rimGrab(p: SimPlayer) {
    const t = p.actionT;
    const slam = MOVE_TIMING.dunk.release;
    const letGo = 1 - THREE.MathUtils.smoothstep(t, 0.88, 0.95);
    // Hands snap onto the rim; the body settles into the hang more slowly (it is falling).
    const w = THREE.MathUtils.smoothstep(t, slam - 0.02, slam + 0.05) * letGo;
    const wHang = THREE.MathUtils.smoothstep(t, slam, slam + 0.22) * letGo;
    if (w < 0.01) return;
    const hoop = attackHoop(p.team);
    const C = new THREE.Vector3(hoop.x, hoop.y, hoop.z);
    const up = new THREE.Vector3(0, 1, 0);
    // From the player to the rim (horizontal), and across.
    const u = C.clone().sub(this.root.position).setY(0);
    if (u.lengthSq() < 1e-6) u.set(Math.sin(p.facing), 0, Math.cos(p.facing));
    u.normalize();
    const across = new THREE.Vector3().crossVectors(u, up); // the player's right
    const R = HOOP.rimInnerDiameterM / 2 + HOOP.rimTubeRadiusM;
    const ang = THREE.MathUtils.degToRad(32);
    const grip = (side: number) =>
      C.clone()
        .addScaledVector(u, -R * Math.cos(ang))
        .addScaledVector(across, side * R * Math.sin(ang))
        .setY(hoop.y + HOOP.rimTubeRadiusM);

    // Hang: lift or lower the body so the shoulders are within reach below the grips.
    const bones = this.bones;
    const sh = bones.upperarm_r.getWorldPosition(new THREE.Vector3()).add(bones.upperarm_l.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    const g = grip(1).add(grip(-1)).multiplyScalar(0.5);
    const arm =
      bones.upperarm_r.getWorldPosition(new THREE.Vector3()).distanceTo(bones.lowerarm_r.getWorldPosition(new THREE.Vector3())) +
      bones.lowerarm_r.getWorldPosition(new THREE.Vector3()).distanceTo(bones.hand_r.getWorldPosition(new THREE.Vector3()));
    const reach = 0.92 * arm; // arms nearly straight, as when hanging
    const dh = Math.hypot(g.x - sh.x, g.z - sh.z);
    const below = Math.sqrt(Math.max(0, reach * reach - dh * dh));
    this.root.position.y += wHang * (g.y - below - sh.y);
    if (wHang > 0.5 && t < 0.9) this.hangY = this.root.position.y;
    this.root.updateMatrixWorld(true);

    // Hands over the ring: wrist on the court side of the tube, fingers over it and down.
    for (const [k, side] of [['r', 1], ['l', -1]] as const) {
      const gp = grip(side);
      const toCentre = C.clone().sub(gp).setY(0).normalize();
      const fingers = toCentre.clone().multiplyScalar(0.55).addScaledVector(up, -0.85).normalize();
      const palm = toCentre.clone().negate().addScaledVector(up, -0.2);
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      const wrist = gp.clone().addScaledVector(toCentre, -0.05 * this.scale).addScaledVector(up, 0.06 * this.scale);
      const pole = across.clone().multiplyScalar(side * 0.7).addScaledVector(u, -0.5).addScaledVector(up, -0.3);
      const names = [`upperarm_${k}`, `lowerarm_${k}`, `hand_${k}`];
      const before = names.map((n) => bones[n].quaternion.clone());
      this.ik.reach(k, wrist, pole, fingers, palm);
      if (w < 0.999) names.forEach((n, i) => bones[n].quaternion.slerpQuaternions(before[i], bones[n].quaternion.clone(), w));
      this.root.updateMatrixWorld(true);
    }
  }

  /**
   * One frame of the dribble: advance its rhythm, put the dribbling hand where the ball (or
   * the hand coming back up for it) is, and return the ball's position. `speed` in m/s.
   */
  private dribble(p: SimPlayer, dt: number, speed: number): THREE.Vector3 {
    const s = this.scale;
    // Rhythm: on the move, locked to the steps: a whole number of bounces per loop, nearest
    // to ~2.3 a second, with a bounce landing on the dribbling-side foot (at a jog that is
    // a bounce on every step). Standing, a steady ~2.3 bounces a second.
    let loco: Clip | null = null;
    let best = 0.5;
    for (const name of ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop'] as Clip[]) {
      const w = this.weights.get(name) ?? 0;
      if (w > best && this.strikes[name]) [loco, best] = [name, w];
    }
    let freq = 2.3;
    let lock: { u: number; strike: number; n: number } | null = null;
    if (loco) {
      const a = this.actions.get(loco)!;
      const dur = a.getClip().duration;
      const cycle = a.timeScale / dur; // loops per second
      const n = Math.max(1, Math.round(2.3 / cycle)); // bounces per loop
      freq = n * cycle;
      lock = { u: a.time / dur, strike: this.strikes[loco]![p.hand > 0 ? 'r' : 'l'], n };
    }
    const period = THREE.MathUtils.clamp(1 / freq, 0.3, 0.8);
    // Higher on the run (the ball is pushed out ahead), lower standing.
    const run = THREE.MathUtils.clamp(speed / 5, 0, 1);
    const catchY = (0.84 + 0.12 * run) * s;
    const d = makeDribble(period, catchY, catchY - 0.09 * s);
    this.dribblePhase += dt / period;
    if (lock) {
      const bounce = d.contact + d.tFall / d.period; // phase of the bounce
      const want = lock.n * (lock.u - lock.strike) + bounce;
      let diff = want - this.dribblePhase;
      diff -= Math.round(diff);
      this.dribblePhase += diff * Math.min(1, dt * 3);
    }
    this.dribblePhase -= Math.floor(this.dribblePhase);
    const smp = sampleDribble(d, this.dribblePhase);

    const fwd = new THREE.Vector3(Math.sin(p.facing), 0, Math.cos(p.facing));
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(fwd, up);
    const side = p.hand > 0 ? 1 : -1;
    const base = new THREE.Vector3(p.x, 0, p.z).addScaledVector(right, side * 0.3 * s);
    const handFwd = 0.2 * s + 0.05 * Math.min(speed, 6);
    const ball = base.clone().addScaledVector(fwd, handFwd + 0.08 * Math.min(speed, 6) * smp.out).setY(smp.ballY);

    if (this.dribW > 0.01) {
      // Lean over the ball: chest forward and down towards the dribbling side.
      const chest = this.bones.spine_02;
      if (chest) {
        // From the animation's pose every frame, never on top of last frame's lean: with the
        // clock stopped (paused) the mixer leaves the bones as they are, and a lean applied
        // again and again would fold the player in half.
        if (dt > 0 || !this.chestBase) this.chestBase = chest.quaternion.clone();
        else chest.quaternion.copy(this.chestBase);
        chest.updateMatrixWorld(true);
        const lean = new THREE.Quaternion()
          .setFromAxisAngle(fwd, THREE.MathUtils.degToRad(8) * side * this.dribW)
          .multiply(new THREE.Quaternion().setFromAxisAngle(right, -THREE.MathUtils.degToRad(12) * this.dribW));
        const world = chest.getWorldQuaternion(new THREE.Quaternion()).premultiply(lean);
        chest.quaternion.copy(chest.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
        chest.updateMatrixWorld(true);
      }
      // Palm on top of the ball, fingers forward and down; elbow out and back.
      const fingers = fwd.clone().multiplyScalar(0.75).addScaledVector(up, -0.45).addScaledVector(right, 0.15 * side).normalize();
      // Palm faces down, made square to the fingers the way the rig will (else the hand ends up
      // off the spot the wrist was worked out for).
      const palm = up.clone().negate();
      palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
      const held = base.clone().addScaledVector(fwd, handFwd).setY(smp.handY);
      const wrist = held.addScaledVector(fingers, -0.075 * s).addScaledVector(palm, -(BALL_R + 0.015) * s);
      const pole = right.clone().multiplyScalar(0.8 * side).addScaledVector(fwd, -0.5).addScaledVector(up, -0.3);
      const k = side > 0 ? 'r' : 'l';
      const names = [`upperarm_${k}`, `lowerarm_${k}`, `hand_${k}`];
      const before = names.map((n) => this.bones[n].quaternion.clone());
      this.ik.reach(k, wrist, pole, fingers, palm);
      if (this.dribW < 0.999) {
        names.forEach((n, i) => this.bones[n].quaternion.slerpQuaternions(before[i], this.bones[n].quaternion.clone(), this.dribW));
        this.root.updateMatrixWorld(true);
      }
    }
    // In the hand, the ball is wherever the hand actually is (also while the arm blends in).
    return smp.inHand ? this.anchor.hand(side > 0 ? 'r' : 'l', ball) : ball;
  }

  /** Where the ball is while this player's move holds it (null once released, or no move). */
  ballAnchor(p: SimPlayer, out = new THREE.Vector3()): THREE.Vector3 | null {
    if (p.action !== 'move' || !p.move) return null;
    return this.anchor.track(MOVE_CLIPS[p.move].ball, p.actionT, out);
  }

  /** Where this player has the ball in this frame's pose: in a move, dribbling, or a rebound in both hands. */
  heldBall(p: SimPlayer, out = new THREE.Vector3()): THREE.Vector3 | null {
    const b = this.dribbleBall ?? this.reboundBall ?? this.catchBall;
    return this.ballAnchor(p, out) ?? (b ? out.copy(b) : null);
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
