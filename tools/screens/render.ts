// Renders the static images shown on the centre-hung scoreboard and LED ribbons
// into public/assets/screens/. Built from the approved logo files only.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = resolve(root, 'public/assets/screens');
mkdirSync(outDir, { recursive: true });

const BLUE = '#1d428a';
const GOLD = '#ffc72c';

function logo(file: string): string | null {
  const p = resolve(root, 'assets/logos', file);
  return existsSync(p) ? `data:image/svg+xml;base64,${readFileSync(p).toString('base64')}` : null;
}
const primary = logo('warriors_primary.svg');

function render(name: string, w: number, h: number, body: string): void {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b5fc4"/><stop offset="1" stop-color="#0f2a63"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#bg)"/>${body}</svg>`;
  const png = new Resvg(svg, { font: { loadSystemFonts: true, defaultFontFamily: 'Arial' } }).render().asPng();
  writeFileSync(resolve(outDir, `${name}.png`), png);
  console.log(`wrote screens/${name}.png (${w}x${h})`);
}

const img = (x: number, y: number, s: number) => (primary ? `<image href="${primary}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet"/>` : '');
const text = (x: number, y: number, size: number, fill: string, t: string, anchor = 'middle') =>
  `<text x="${x}" y="${y}" font-family="Arial Black" font-weight="900" font-style="italic" font-size="${size}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="central">${t}</text>`;

// Long faces of the scoreboard (~25 m x 8 m main screen).
render('scoreboard_long', 2048, 656, [img(70, 78, 500), text(1300, 220, 190, '#ffffff', 'WARRIORS'), text(1300, 450, 120, GOLD, 'GSW 0 · 0 VIS')].join(''));
// End faces (~16 m x 8 m).
render('scoreboard_end', 1312, 656, [img(406, 40, 500), text(656, 590, 70, GOLD, 'DUBNATION')].join(''));
// Underside / lower ring band.
render('scoreboard_band', 2048, 256, [img(40, 28, 200), text(1100, 128, 140, '#ffffff', 'GOLDEN STATE WARRIORS')].join(''));
// Tileable LED ribbon segment: logo + wordmark on a blue band with gold edges.
render('ribbon', 1024, 96, [
  `<rect y="0" width="1024" height="6" fill="${GOLD}"/><rect y="90" width="1024" height="6" fill="${GOLD}"/>`,
  img(30, 8, 80),
  text(560, 48, 54, '#ffffff', 'WARRIORS'),
].join(''));
