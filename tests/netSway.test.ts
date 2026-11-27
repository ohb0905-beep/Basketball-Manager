import * as THREE from 'three';
import { applyNetSway } from '../src/scene/netSway';

// Meshopt-quantized nodes carry their real size in node.scale, so the sway must
// multiply that base scale, never overwrite it.
test('idle sway leaves the quantized base scale untouched', () => {
  const net = new THREE.Object3D();
  const base = new THREE.Vector3(0.23, 0.22, 0.23);
  applyNetSway(net, base, 0);
  expect(net.scale.toArray()).toEqual(base.toArray());
});

test('sway squeezes the base scale while active', () => {
  const net = new THREE.Object3D();
  const base = new THREE.Vector3(0.23, 0.22, 0.23);
  applyNetSway(net, base, 1);
  expect(net.scale.x).toBeCloseTo(0.23 * 0.88, 6);
  expect(net.scale.z).toBeCloseTo(0.23 * 0.88, 6);
});
