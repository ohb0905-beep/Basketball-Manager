import type { Node } from '@gltf-transform/core';
import { ARENA } from '../src/court/spec';
import { boundsOf, loadGlb, nodesMatching } from './helpers/glb';

// Inner faces of the walkable-area walls built in build_court.py.
const WALK = { xMin: -17.03, xMax: 17.03, zMin: -10.02, zMax: 10.82 };

function worldVertices(node: Node): number[][] {
  const mesh = node.getMesh();
  if (!mesh) return [];
  const m = node.getWorldMatrix();
  const out: number[][] = [];
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION')!;
    const v = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      out.push([
        m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
        m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
        m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
      ]);
    }
  }
  return out;
}

function triangleCount(node: Node): number {
  return (node.getMesh()?.listPrimitives() ?? []).reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0);
}

test('total seatCount within 17,500..18,600', async () => {
  const doc = await loadGlb();
  const seats = nodesMatching(doc, /^Seats_/);
  expect(seats.length).toBeGreaterThan(0);
  const total = seats.reduce((n, s) => n + Number((s.getExtras() as { seatCount?: number }).seatCount ?? 0), 0);
  expect(total).toBeGreaterThanOrEqual(Math.round(ARENA.seatTarget * 0.97));
  expect(total).toBeLessThanOrEqual(Math.round(ARENA.seatTarget * 1.03));
});

test('no seat mesh intersects the walkable area colliders', async () => {
  const doc = await loadGlb();
  const seats = nodesMatching(doc, /^Seats_/);
  expect(seats.length).toBeGreaterThan(0);
  for (const s of seats) {
    for (const [x, , z] of worldVertices(s)) {
      const inside = x > WALK.xMin && x < WALK.xMax && z > WALK.zMin && z < WALK.zMax;
      expect(inside, `${s.getName()} vertex at (${x.toFixed(2)}, ${z.toFixed(2)})`).toBe(false);
    }
  }
});

test('bowl outer bounds fit within 130m x 115m and top row below scoreboard top', async () => {
  const doc = await loadGlb();
  const parts = [...nodesMatching(doc, /^Bowl_/), ...nodesMatching(doc, /^Seats_/)].map(boundsOf);
  expect(nodesMatching(doc, /^Bowl_/).length).toBeGreaterThan(0);
  expect(nodesMatching(doc, /^Seats_/).length).toBeGreaterThan(0);
  const minX = Math.min(...parts.map((b) => b.min[0]));
  const maxX = Math.max(...parts.map((b) => b.max[0]));
  const minZ = Math.min(...parts.map((b) => b.min[2]));
  const maxZ = Math.max(...parts.map((b) => b.max[2]));
  expect(maxX - minX).toBeLessThanOrEqual(130);
  expect(maxZ - minZ).toBeLessThanOrEqual(115);
  const scoreboardTopMin = 3.05 + 15 + ARENA.scoreboard.heightM;
  const topSeat = Math.max(...nodesMatching(doc, /^Seats_/).map((n) => boundsOf(n).max[1]));
  expect(topSeat).toBeLessThan(scoreboardTopMin);
});

test('total triangle count of Seats_* <= 1,200,000', async () => {
  const doc = await loadGlb();
  const tris = nodesMatching(doc, /^Seats_/).reduce((n, s) => n + triangleCount(s), 0);
  expect(tris).toBeGreaterThan(0);
  expect(tris).toBeLessThanOrEqual(1_200_000);
});
