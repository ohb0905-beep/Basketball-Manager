// COLMAP images.txt -> camera centres + view directions (world frame) as JSON.
// Usage: node colmap_cameras.mjs <images.txt> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';

const [, , src, dst] = process.argv;
const lines = readFileSync(src, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
const cams = [];
for (let i = 0; i < lines.length; i += 2) {
  const p = lines[i].trim().split(/\s+/);
  const [qw, qx, qy, qz, tx, ty, tz] = p.slice(1, 8).map(Number);
  const name = p[9];
  // Rotation matrix (world -> camera) from quaternion.
  const R = [
    [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw)],
    [2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw)],
    [2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy)],
  ];
  const t = [tx, ty, tz];
  // Centre C = -R^T t; forward = R^T (0,0,1); up = R^T (0,-1,0) (COLMAP y points down).
  const RT = (v) => [0, 1, 2].map((j) => R[0][j] * v[0] + R[1][j] * v[1] + R[2][j] * v[2]);
  const c = RT(t).map((x) => -x);
  cams.push({ name, center: c, forward: RT([0, 0, 1]), up: RT([0, -1, 0]) });
}
cams.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(dst, JSON.stringify(cams));
console.log(`wrote ${cams.length} cameras to ${dst}`);
