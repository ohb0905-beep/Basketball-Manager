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
// Shot clock face: red LED "24" over a small game-clock line.
render('shotclock', 512, 220, [
  `<rect width="512" height="220" fill="#050505"/>`,
  text(256, 92, 150, '#ff2a1a', '24'),
  text(256, 185, 44, '#ffb000', '12:00'),
].join(''));
// Stanchion pad front: logo on Warriors blue.
render('pad_logo', 512, 512, [`<rect width="512" height="512" fill="${BLUE}"/>`, img(56, 56, 400)].join(''));

// Hanging banners (2.4 m x 4 m): championships and retired numbers.
const bannerBody = (lines: string) =>
  [
    `<rect width="480" height="800" fill="${BLUE}"/>`,
    `<rect x="18" y="18" width="444" height="764" fill="none" stroke="${GOLD}" stroke-width="10"/>`,
    `<polygon points="0,800 240,740 480,800" fill="#0b0c10"/>`,
    lines,
  ].join('');
for (const year of [1947, 1956, 1975, 2015, 2017, 2018, 2022]) {
  render(`banner_champ_${year}`, 480, 800, bannerBody([img(110, 70, 260), text(240, 420, 54, GOLD, 'WORLD'), text(240, 490, 54, GOLD, 'CHAMPIONS'), text(240, 600, 96, '#ffffff', String(year))].join('')));
}
for (const num of [13, 14, 16, 17, 24, 42]) {
  render(`banner_retired_${num}`, 480, 800, bannerBody([img(150, 60, 180), text(240, 430, 230, GOLD, String(num)), text(240, 620, 40, '#ffffff', 'WARRIORS')].join('')));
}

// Tileable LED ribbon segment: logo + wordmark on a blue band with gold edges.
render('ribbon', 1024, 96, [
  `<rect y="0" width="1024" height="6" fill="${GOLD}"/><rect y="90" width="1024" height="6" fill="${GOLD}"/>`,
  img(30, 8, 80),
  text(560, 48, 54, '#ffffff', 'WARRIORS'),
].join(''));
