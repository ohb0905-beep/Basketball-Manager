import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '..');
const licensesPath = resolve(root, 'assets/LICENSES.md');

type Row = { file: string; source: string; license: string; approved: string };

function rows(): Row[] {
  return readFileSync(licensesPath, 'utf8')
    .split('\n')
    .filter((l) => l.startsWith('| assets/'))
    .map((l) => {
      const [file, source, license, approved] = l.split('|').slice(1, 5).map((c) => c.trim());
      return { file, source, license, approved };
    });
}

function assetFiles(): string[] {
  return ['assets/logos', 'assets/textures'].flatMap((dir) =>
    existsSync(resolve(root, dir)) ? readdirSync(resolve(root, dir)).map((f) => `${dir}/${f}`) : [],
  );
}

test('every file in assets/logos and assets/textures has a LICENSES.md row with approved=yes', () => {
  const byFile = new Map(rows().map((r) => [r.file, r]));
  for (const f of assetFiles()) {
    expect(byFile.get(f), `${f} has no LICENSES.md row`).toBeDefined();
    expect(byFile.get(f)!.approved).toBe('yes');
  }
});

test('LICENSES.md has no row whose file is missing', () => {
  for (const r of rows()) {
    expect(existsSync(resolve(root, r.file)), `${r.file} listed but missing`).toBe(true);
  }
});
