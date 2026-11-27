import * as THREE from 'three';
import { BAKE_GAIN, applyBakedLighting, prepareArena } from '../src/scene/loadArena';

function mesh(name: string, opts: { uv1?: boolean; extras?: Record<string, unknown> } = {}): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1, 1);
  if (opts.uv1) g.setAttribute('uv1', g.getAttribute('uv').clone());
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
  m.name = name;
  Object.assign(m.userData, opts.extras ?? {});
  return m;
}

test('applyBakedLighting sets lightMap on meshes with lightmap extras and returns count', () => {
  const root = new THREE.Group();
  const lit = mesh('Bowl_Lower', { uv1: true, extras: { lightmap: 'Bowl_Lower.png', lightmapScale: 2 } });
  root.add(lit, mesh('Ceiling'));
  const tex = new THREE.Texture();
  const n = applyBakedLighting(root, (name) => (name === 'Bowl_Lower.png' ? tex : null!));
  expect(n).toBe(1);
  const mat = lit.material as THREE.MeshStandardMaterial;
  expect(mat.lightMap).toBe(tex);
  expect(tex.channel).toBe(1);
  expect(mat.lightMapIntensity).toBeCloseTo(2 * Math.PI * BAKE_GAIN, 5);
});

test('applyBakedLighting reaches child meshes of a multi-material node', () => {
  const root = new THREE.Group();
  const group = new THREE.Group();
  group.name = 'Stanchion_home';
  Object.assign(group.userData, { lightmap: 'Stanchion_home.png', lightmapScale: 1 });
  group.add(mesh('Stanchion_home_1', { uv1: true }), mesh('Stanchion_home_2', { uv1: true }));
  root.add(group);
  expect(applyBakedLighting(root, () => new THREE.Texture())).toBe(2);
});

test('applyBakedLighting skips meshes without uv1', () => {
  const root = new THREE.Group();
  root.add(mesh('Bench_home', { extras: { lightmap: 'Bench_home.png', lightmapScale: 1 } }));
  expect(applyBakedLighting(root, () => new THREE.Texture())).toBe(0);
});

test('Collider_* meshes are hidden and collected', () => {
  const root = new THREE.Group();
  const c1 = mesh('Collider_Wall_N', { extras: { collider: 'static' } });
  const floor = mesh('Court_Floor');
  const hoopHome = new THREE.Group();
  hoopHome.name = 'Hoop_home';
  const hoopAway = new THREE.Group();
  hoopAway.name = 'Hoop_away';
  root.add(c1, floor, hoopHome, hoopAway);
  const arena = prepareArena(root);
  expect(arena.colliders).toEqual([c1]);
  expect(c1.visible).toBe(false);
  expect(arena.floor).toBe(floor);
  expect(arena.hoops.home).toBe(hoopHome);
  expect(arena.hoops.away).toBe(hoopAway);
});
