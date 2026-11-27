// pipeline/out/chase_center.raw.glb -> public/assets/chase_center.glb
// Dedup + meshopt compression. Readers must register EXTMeshoptCompression.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'pipeline/out/chase_center.raw.glb');
const dst = resolve(root, 'public/assets/chase_center.glb');

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const doc = await io.read(src);
await doc.transform(dedup(), prune({ keepExtras: true, keepLeaves: true, keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
mkdirSync(dirname(dst), { recursive: true });
await io.write(dst, doc);
console.log(`wrote ${dst}`);
