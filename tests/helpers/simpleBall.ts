import { attackHoop, type BallBody, type V3 } from '../../src/match/engine';

/** Ballistic ball with a floor bounce; no rim, so aimed misses always miss. */
export function simpleBall(): BallBody {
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
