// Renders the court artwork to public/assets/court/court_albedo.png.
// Wood: tiles assets/textures/maple_albedo.png when present, otherwise a
// procedural maple-strip floor (seeded, so the output is reproducible).
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { COURT } from '../../src/court/spec';
import { buildCourtSvg, type LogoLoader } from './buildCourtSvg';
import type { CourtDesign } from './design';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PX_PER_M = 192; // keeps the texture under 8192 px wide

const design: CourtDesign = JSON.parse(readFileSync(resolve(root, 'assets/court/warriors-2025-26.json'), 'utf8'));

const loadLogo: LogoLoader = (file) => {
  const p = resolve(root, 'assets/logos', file);
  if (!existsSync(p)) return null;
  const mime = extname(p) === '.svg' ? 'image/svg+xml' : 'image/png';
  return `data:${mime};base64,${readFileSync(p).toString('base64')}`;
};

/** Deterministic PRNG so the procedural floor is identical on every run. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

function woodLayer(widthPx: number, heightPx: number): string {
  const tex = resolve(root, 'assets/textures/maple_albedo.jpg');
  if (existsSync(tex)) {
    const href = `data:image/jpeg;base64,${readFileSync(tex).toString('base64')}`;
    // ambientCG WoodFloor051 has ~22 strips per tile; NBA maple strips are 57 mm wide.
    // Integer pixel tile: a fractional size leaves visible seams between repeats.
    const tile = Math.round(22 * 0.057 * PX_PER_M);
    return [
      `<defs><pattern id="wood" patternUnits="userSpaceOnUse" width="${tile}" height="${tile}">`,
      `<image href="${href}" width="${tile}" height="${tile}"/></pattern>`,
      // The source is a browner oak-like tone; lift it toward pale, warm maple.
      `<filter id="maple" x="0" y="0" width="100%" height="100%"><feComponentTransfer>`,
      `<feFuncR type="linear" slope="1.30" intercept="0.06"/><feFuncG type="linear" slope="1.30" intercept="0.03"/><feFuncB type="linear" slope="1.15" intercept="0.0"/>`,
      `</feComponentTransfer></filter></defs>`,
      `<rect x="0" y="0" width="${widthPx}" height="${heightPx}" fill="url(#wood)" filter="url(#maple)"/>`,
    ].join('');
  }
  // Procedural maple: 57 mm strips running along the court length, staggered board joints.
  const rand = mulberry32(2025);
  const strip = 0.057 * PX_PER_M;
  const parts: string[] = [`<g data-id="wood">`];
  for (let y = 0, row = 0; y < heightPx; y += strip, row++) {
    let x = -rand() * 2 * PX_PER_M;
    while (x < widthPx) {
      const len = (0.6 + rand() * 1.8) * PX_PER_M;
      const l = 64 + rand() * 9; // lightness %
      const h = 31 + rand() * 6; // hue: warm maple
      const s = 48 + rand() * 14;
      // resvg does not parse hsl(), so convert to hex.
      parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(len - 1).toFixed(1)}" height="${(strip - 0.6).toFixed(1)}" fill="${hslToHex(h, s, l)}"/>`);
      x += len;
    }
  }
  parts.push('</g>');
  // Long, thin grain from stretched turbulence, multiplied over the boards.
  parts.push(
    `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.0015 0.06" numOctaves="3" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.38  0 0 0 0 0.22  0 0 0 0.55 0"/></filter>`,
    `<rect x="0" y="0" width="${widthPx}" height="${heightPx}" filter="url(#grain)" style="mix-blend-mode:multiply" opacity="0.35"/>`,
  );
  return parts.join('\n');
}

const fullW = Math.round((COURT.lengthM + 2 * COURT.apronM) * PX_PER_M);
const fullH = Math.round((COURT.widthM + 2 * COURT.apronM) * PX_PER_M);
const svg = buildCourtSvg(design, PX_PER_M, loadLogo, { woodLayer: woodLayer(fullW, fullH), paintOpacity: 0.86 });

const png = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: true, defaultFontFamily: 'Arial' } }).render().asPng();
const out = resolve(root, 'public/assets/court/court_albedo.png');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log(`wrote ${out} (${fullW}x${fullH}, ${(png.length / 1e6).toFixed(1)} MB)`);

// The web app tiles the wood's roughness/normal detail over the floor at runtime.
for (const f of ['maple_roughness.jpg', 'maple_normal.jpg']) {
  const src = resolve(root, 'assets/textures', f);
  if (existsSync(src)) copyFileSync(src, resolve(dirname(out), f));
}
