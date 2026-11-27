// Writes the shared dimension constants to pipeline/spec.json so the Blender
// scripts read exactly the same numbers as the web app.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COURT, HOOP, BALL, ARENA, hoopCenter } from '../src/court/spec';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'pipeline/spec.json');

const spec = {
  COURT,
  HOOP,
  BALL,
  ARENA,
  hoopCenters: { home: hoopCenter('home'), away: hoopCenter('away') },
};

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(spec, null, 2) + '\n');
console.log(`wrote ${out}`);
