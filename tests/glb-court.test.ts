import { ARENA, COURT, HOOP, hoopCenter } from '../src/court/spec';
import { boundsOf, loadGlb, nodeWorldBounds, nodesMatching } from './helpers/glb';

const L = COURT.lengthM;
const W = COURT.widthM;
const A = COURT.apronM;

test('Court_Floor spans 28.65+2*apronM by 15.24+2*apronM', async () => {
  const doc = await loadGlb();
  const b = nodeWorldBounds(doc, 'Court_Floor');
  expect(b.max[0] - b.min[0]).toBeCloseTo(L + 2 * A, 2);
  expect(b.max[2] - b.min[2]).toBeCloseTo(W + 2 * A, 2);
  expect(b.max[1]).toBeCloseTo(0, 2);
});

test('home rim center at hoopCenter(home)', async () => {
  const doc = await loadGlb();
  const b = nodeWorldBounds(doc, 'Rim_home');
  const h = hoopCenter('home');
  expect((b.min[0] + b.max[0]) / 2).toBeCloseTo(h.x, 2);
  expect((b.min[1] + b.max[1]) / 2).toBeCloseTo(h.y, 2);
  expect((b.min[2] + b.max[2]) / 2).toBeCloseTo(h.z, 2);
});

test('rim inner diameter 0.457', async () => {
  const doc = await loadGlb();
  const b = nodeWorldBounds(doc, 'Rim_away');
  const inner = b.max[2] - b.min[2] - 2 * 2 * HOOP.rimTubeRadiusM;
  expect(inner).toBeCloseTo(HOOP.rimInnerDiameterM, 2);
});

test('net hangs under the rim: rim-sized at the top, about 0.45 m long', async () => {
  const b = nodeWorldBounds(await loadGlb(), 'Net_home');
  expect(b.max[0] - b.min[0]).toBeLessThan(HOOP.rimInnerDiameterM + 0.03);
  expect(b.max[2] - b.min[2]).toBeLessThan(HOOP.rimInnerDiameterM + 0.03);
  expect(b.max[1] - b.min[1]).toBeCloseTo(0.45, 1);
  expect(b.max[1]).toBeLessThanOrEqual(HOOP.rimHeightM + 0.01);
});

test('backboard bottom at 2.90 and face 1.22 from baseline', async () => {
  const doc = await loadGlb();
  const home = nodeWorldBounds(doc, 'Backboard_home');
  expect(home.min[1]).toBeCloseTo(HOOP.backboardBottomM, 2);
  expect(home.max[1] - home.min[1]).toBeCloseTo(HOOP.backboardHeightM, 2);
  expect(home.max[0]).toBeCloseTo(-L / 2 + HOOP.backboardFromBaselineM, 2); // court-facing side
  const away = nodeWorldBounds(doc, 'Backboard_away');
  expect(away.min[0]).toBeCloseTo(L / 2 - HOOP.backboardFromBaselineM, 2);
});

test('wall inner faces match ARENA.walkable (the ball respawn box)', async () => {
  const doc = await loadGlb();
  const wb = (n: string) => nodeWorldBounds(doc, n);
  expect(wb('Collider_Wall_N').min[2]).toBeCloseTo(ARENA.walkable.zMax, 2);
  expect(wb('Collider_Wall_S').max[2]).toBeCloseTo(ARENA.walkable.zMin, 2);
  expect(wb('Collider_Wall_E').min[0]).toBeCloseTo(ARENA.walkable.xMax, 2);
  expect(wb('Collider_Wall_W').max[0]).toBeCloseTo(ARENA.walkable.xMin, 2);
});

test('walkable area is enclosed by Collider_* boxes on all four sides', async () => {
  const doc = await loadGlb();
  const colliders = nodesMatching(doc, /^Collider_/).map((n) => ({ n, b: boundsOf(n) }));
  expect(colliders.length).toBeGreaterThanOrEqual(4);
  for (const c of colliders) expect(c.n.getExtras()).toMatchObject({ collider: 'static' });
  const xEdge = L / 2 + A;
  const zEdge = W / 2 + A;
  // Each side needs a wall entirely beyond the floor edge that spans the floor along that edge.
  const spansX = (b: { min: number[]; max: number[] }) => b.min[0] <= -xEdge && b.max[0] >= xEdge;
  const spansZ = (b: { min: number[]; max: number[] }) => b.min[2] <= -zEdge && b.max[2] >= zEdge;
  expect(colliders.some(({ b }) => b.min[2] >= zEdge && spansX(b))).toBe(true);
  expect(colliders.some(({ b }) => b.max[2] <= -zEdge && spansX(b))).toBe(true);
  expect(colliders.some(({ b }) => b.min[0] >= xEdge && spansZ(b))).toBe(true);
  expect(colliders.some(({ b }) => b.max[0] <= -xEdge && spansZ(b))).toBe(true);
});
