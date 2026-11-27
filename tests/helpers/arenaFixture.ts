// Minimal stand-in for the loaded arena: the same collider boxes build_court.py makes,
// plus hoops with Backboard_<side> children, so physics can be tested in Node.
import * as THREE from 'three';
import { COURT, HOOP, hoopCenter, type Side } from '../../src/court/spec';

function box(name: string, center: [number, number, number], size: [number, number, number]): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial());
  m.name = name;
  m.position.set(...center);
  m.updateMatrixWorld(true);
  return m;
}

export function arenaFixture(): { root: THREE.Group; colliders: THREE.Mesh[]; hoops: Record<Side, THREE.Object3D> } {
  const L = COURT.lengthM;
  const W = COURT.widthM;
  const northZ = W / 2 + 3.2;
  const southZ = W / 2 + 2.4;
  const endX = L / 2 + 2.7;
  const colliders = [
    box('Collider_Wall_N', [0, 1.5, northZ + 0.5], [2 * endX + 2, 3, 1]),
    box('Collider_Wall_S', [0, 1.5, -southZ - 0.5], [2 * endX + 2, 3, 1]),
    box('Collider_Wall_E', [endX + 0.5, 1.5, (northZ - southZ) / 2], [1, 3, northZ + southZ + 2]),
    box('Collider_Wall_W', [-endX - 0.5, 1.5, (northZ - southZ) / 2], [1, 3, northZ + southZ + 2]),
    box('Collider_Stanchion_home', [-L / 2 - 1.35, 1.25, 0], [2.7, 2.5, 1.1]),
    box('Collider_Stanchion_away', [L / 2 + 1.35, 1.25, 0], [2.7, 2.5, 1.1]),
  ];
  const root = new THREE.Group();
  root.add(...colliders);
  const hoops = {} as Record<Side, THREE.Object3D>;
  for (const side of ['home', 'away'] as const) {
    const s = side === 'home' ? -1 : 1;
    const hc = hoopCenter(side);
    const hoop = new THREE.Group();
    hoop.name = `Hoop_${side}`;
    hoop.position.set(hc.x, hc.y, hc.z);
    root.add(hoop);
    const faceX = s * (L / 2) - s * HOOP.backboardFromBaselineM;
    const t = HOOP.backboardThicknessM;
    const board = box(`Backboard_${side}`, [faceX + s * (t / 2), HOOP.backboardBottomM + HOOP.backboardHeightM / 2, 0], [t, HOOP.backboardHeightM, HOOP.backboardWidthM]);
    root.add(board);
    root.updateMatrixWorld(true);
    hoop.attach(board); // same parenting as the glb, world placement preserved
    hoops[side] = hoop;
  }
  root.updateMatrixWorld(true);
  return { root, colliders, hoops };
}
