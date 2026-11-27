import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadGlb } from './helpers/glb';

const ASSETS = resolve(__dirname, '../public/assets');
const UNBAKED = /^(Collider_|Net_|Backboard_(home|away)$|Glass_|SuiteGlow|ShotClock_Screen|Scoreboard_Screen_|LEDRing_|ScorersTable_Screen|CourtLights)/;

test('every mesh except Collider_*, Net, glass backboard, emissive screens has TEXCOORD_1 and a lightmap extras entry', async () => {
  const doc = await loadGlb();
  const meshNodes = doc.getRoot().listNodes().filter((n) => n.getMesh() && !UNBAKED.test(n.getName()));
  expect(meshNodes.length).toBeGreaterThan(10);
  for (const n of meshNodes) {
    const extras = n.getExtras() as { lightmap?: string; lightmapScale?: number };
    expect(extras.lightmap, `${n.getName()} lightmap extras`).toMatch(/\.png$/);
    expect(extras.lightmapScale, `${n.getName()} lightmapScale`).toBeGreaterThan(0);
    for (const p of n.getMesh()!.listPrimitives()) {
      expect(p.getAttribute('TEXCOORD_1'), `${n.getName()} TEXCOORD_1`).not.toBeNull();
    }
  }
});

test('every referenced lightmap file exists and is non-empty', async () => {
  const doc = await loadGlb();
  const files = new Set(
    doc
      .getRoot()
      .listNodes()
      .map((n) => (n.getExtras() as { lightmap?: string }).lightmap)
      .filter((f): f is string => !!f),
  );
  expect(files.size).toBeGreaterThan(0);
  for (const f of files) {
    const p = resolve(ASSETS, 'lightmaps', f);
    expect(existsSync(p), p).toBe(true);
    expect(statSync(p).size).toBeGreaterThan(1000);
  }
});

test('env map exists with 2:1 aspect', () => {
  const p = resolve(ASSETS, 'env/court_center.hdr');
  expect(existsSync(p)).toBe(true);
  const head = readFileSync(p).subarray(0, 200).toString('latin1');
  const m = head.match(/-Y (\d+) \+X (\d+)/);
  expect(m).not.toBeNull();
  expect(Number(m![2]) / Number(m![1])).toBe(2);
});
