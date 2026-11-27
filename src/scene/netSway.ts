import type * as THREE from 'three';

/**
 * Net wobble after a make. k runs 1 -> 0 over the sway. The glb is meshopt-quantized, so
 * each node's real size lives in its scale: always scale relative to `base`.
 */
export function applyNetSway(net: THREE.Object3D, base: THREE.Vector3, k: number): void {
  net.scale.set(base.x * (1 - 0.12 * k), base.y * (1 + 0.18 * k * Math.sin(k * 30)), base.z * (1 - 0.12 * k));
}
