import { ARENA, HOOP } from '../src/court/spec';
import { loadGlb, nodeWorldBounds, nodesMatching } from './helpers/glb';

const SB = ARENA.scoreboard;

test('Scoreboard bounds are 25.22 x 16.05 x 14.53 with the long side on X', async () => {
  const b = nodeWorldBounds(await loadGlb(), 'Scoreboard');
  expect(Math.abs(b.max[0] - b.min[0] - SB.widthM)).toBeLessThanOrEqual(0.05);
  expect(Math.abs(b.max[2] - b.min[2] - SB.lengthM)).toBeLessThanOrEqual(0.05);
  expect(Math.abs(b.max[1] - b.min[1] - SB.heightM)).toBeLessThanOrEqual(0.05);
});

test('Scoreboard is centered over (0, *, 0)', async () => {
  const b = nodeWorldBounds(await loadGlb(), 'Scoreboard');
  expect(Math.abs((b.min[0] + b.max[0]) / 2)).toBeLessThanOrEqual(0.05);
  expect(Math.abs((b.min[2] + b.max[2]) / 2)).toBeLessThanOrEqual(0.05);
});

test('Scoreboard bottom is above rim height + 15 m', async () => {
  const b = nodeWorldBounds(await loadGlb(), 'Scoreboard');
  expect(b.min[1]).toBeGreaterThan(HOOP.rimHeightM + 15);
});

test('every Scoreboard_Screen_* and LEDRing_* has emissive extras', async () => {
  const doc = await loadGlb();
  const nodes = [...nodesMatching(doc, /^Scoreboard_Screen_/), ...nodesMatching(doc, /^LEDRing_/)];
  expect(nodesMatching(doc, /^Scoreboard_Screen_/).length).toBeGreaterThanOrEqual(4);
  expect(nodesMatching(doc, /^LEDRing_/).length).toBeGreaterThanOrEqual(2);
  for (const n of nodes) expect(n.getExtras(), n.getName()).toMatchObject({ emissive: true });
});
