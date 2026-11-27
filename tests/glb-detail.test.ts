// Realism pass: the arena details that make the stands, ceiling and hoops read as real.
import { HOOP } from '../src/court/spec';
import { boundsOf, loadGlb, nodeWorldBounds, nodesMatching } from './helpers/glb';

const tris = (n: ReturnType<typeof nodesMatching>[number]) =>
  (n.getMesh()?.listPrimitives() ?? []).reduce((t, p) => t + (p.getIndices()?.getCount() ?? 0) / 3, 0);

test('a shot clock sits on top of each backboard', async () => {
  const doc = await loadGlb();
  for (const side of ['home', 'away']) {
    const clock = nodeWorldBounds(doc, `ShotClock_${side}`);
    const board = nodeWorldBounds(doc, `Backboard_${side}`);
    expect(clock.min[1]).toBeGreaterThanOrEqual(HOOP.backboardBottomM + HOOP.backboardHeightM - 0.01);
    expect(clock.min[1]).toBeLessThan(HOOP.backboardBottomM + HOOP.backboardHeightM + 0.2);
    expect(Math.abs((clock.min[0] + clock.max[0]) / 2 - (board.min[0] + board.max[0]) / 2)).toBeLessThan(0.3);
  }
  expect(nodesMatching(doc, /^ShotClock_Screen_/).length).toBeGreaterThanOrEqual(2);
});

test('nets are strung (many thin strands), not a solid cone', async () => {
  const doc = await loadGlb();
  for (const net of nodesMatching(doc, /^Net_(home|away)$/)) expect(tris(net)).toBeGreaterThan(500);
});

test('seven championship banners and the retired numbers hang from the ceiling', async () => {
  const doc = await loadGlb();
  const champs = nodesMatching(doc, /^Banner_Champ_/);
  expect(champs.length).toBe(7);
  expect(nodesMatching(doc, /^Banner_Retired_/).length).toBeGreaterThanOrEqual(6);
  for (const b of champs) expect(boundsOf(b).min[1]).toBeGreaterThan(20);
});

test('aisles have handrails and levels have glass fronts', async () => {
  const doc = await loadGlb();
  expect(nodesMatching(doc, /^Rails_/).length).toBeGreaterThanOrEqual(2);
  expect(nodesMatching(doc, /^Glass_/).length).toBeGreaterThanOrEqual(2);
  for (const g of nodesMatching(doc, /^Glass_/)) {
    expect(g.getMesh()!.listPrimitives()[0].getMaterial()!.getAlphaMode()).toBe('BLEND');
  }
});

test('ceiling has a catwalk and speaker clusters around the scoreboard', async () => {
  const doc = await loadGlb();
  expect(nodesMatching(doc, /^Catwalk$/).length).toBe(1);
  expect(nodesMatching(doc, /^Speakers$/).length).toBe(1);
});

test('stand concrete and seats carry real material textures', async () => {
  const doc = await loadGlb();
  const mats = doc.getRoot().listMaterials();
  const byName = (n: string) => mats.find((m) => m.getName() === n);
  // Painted concrete: photo roughness/normal detail on a dark base colour.
  expect(byName('Bowl_Concrete')?.getNormalTexture()).toBeTruthy();
  expect(byName('Seat_Lower')?.getNormalTexture()).toBeTruthy();
  // dedup() merges identical metal materials, so check the Truss node's own material.
  const truss = nodesMatching(doc, /^Truss$/)[0];
  expect(truss.getMesh()!.listPrimitives()[0].getMaterial()!.getBaseColorTexture()).toBeTruthy();
});
