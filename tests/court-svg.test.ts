import { buildCourtSvg } from '../tools/court/buildCourtSvg';
import type { CourtDesign } from '../tools/court/design';

const PX = 100;

const design: CourtDesign = {
  woodTint: '#ffffff',
  paintColor: '#ffc72c',
  lineColor: '#1d428a',
  apronColor: '#ffc72c',
  centerLogo: { file: 'center.svg', xM: 0, zM: 0, widthM: 3.0, rotationDeg: 0 },
  texts: [{ text: 'WARRIORS', xM: -15.2, zM: 0, heightM: 0.9, color: '#1d428a', font: 'Arial Black', rotationDeg: 90 }],
  logos: [{ file: 'nba.svg', xM: 0, zM: 8.4, widthM: 0.5, rotationDeg: 0 }],
};

const stubLoader = (file: string) => `data:image/svg+xml;base64,${Buffer.from(`<svg id="${file}"/>`).toString('base64')}`;
const svg = buildCourtSvg(design, PX, stubLoader);

function el(id: string): string {
  const m = svg.match(new RegExp(`<[a-z]+[^>]*data-id="${id}"[^>]*>`));
  if (!m) throw new Error(`element ${id} not found`);
  return m[0];
}
function num(tag: string, attr: string): number {
  const m = tag.match(new RegExp(`\\s${attr}="(-?[0-9.]+)"`));
  if (!m) throw new Error(`attr ${attr} missing in ${tag}`);
  return Number(m[1]);
}

test('baseline lines at x = apronM and x = apronM + 28.65', () => {
  const home = el('baseline-home');
  const away = el('baseline-away');
  expect(num(home, 'x1')).toBeCloseTo(200, 0);
  expect(num(home, 'x2')).toBeCloseTo(200, 0);
  expect(num(away, 'x1')).toBeCloseTo(200 + 2865, 0);
});

test('three-point arc radius is 7.24m from hoop center', () => {
  const arc = el('three-arc-home');
  const d = arc.match(/\sd="([^"]+)"/)![1];
  const a = d.match(/A\s*([0-9.]+)\s+([0-9.]+)/)!;
  expect(Number(a[1])).toBeCloseTo(724, 0);
  expect(Number(a[2])).toBeCloseTo(724, 0);
});

test('three-point arc is the minor arc bulging toward centre court', () => {
  // From the corner junction the arc spans ~136 degrees around the hoop, so large-arc must be 0.
  for (const side of ['home', 'away']) {
    const d = el(`three-arc-${side}`).match(/\sd="([^"]+)"/)![1];
    const a = d.match(/A\s*[0-9.]+\s+[0-9.]+\s+0\s+([01])\s+([01])/)!;
    expect(a[1]).toBe('0');
  }
});

test('corner three lines are 6.71m from hoop center along z', () => {
  const centerY = (15.24 / 2 + 2) * PX;
  const left = el('three-corner-home-left');
  const right = el('three-corner-home-right');
  expect(Math.abs(num(left, 'y1') - centerY)).toBeCloseTo(671, 0);
  expect(Math.abs(num(right, 'y1') - centerY)).toBeCloseTo(671, 0);
  expect(num(left, 'x2') - num(left, 'x1')).toBeCloseTo(427, 0);
});

test('lane rectangle is 4.88m wide and 5.79m long', () => {
  const lane = el('lane-home');
  expect(num(lane, 'width')).toBeCloseTo(579, 0);
  expect(num(lane, 'height')).toBeCloseTo(488, 0);
  expect(num(lane, 'x')).toBeCloseTo(200, 0);
});

test('lane outline is drawn in the line colour without blending', () => {
  // The paint fill is multiplied over wood; the outline must not be, or it turns near-black.
  const outline = el('lane-outline-home');
  expect(outline).toMatch(/stroke="#1d428a"/);
  expect(outline).not.toMatch(/mix-blend-mode/);
  expect(el('lane-home')).not.toMatch(/stroke=/);
});

test('every LogoPlacement.file is embedded as an <image>', () => {
  for (const f of ['center.svg', 'nba.svg']) {
    expect(svg).toMatch(new RegExp(`<image[^>]*data-file="${f}"`));
  }
});

test('missing logo files are skipped instead of throwing', () => {
  const out = buildCourtSvg(design, PX, () => null);
  expect(out).not.toMatch(/<image/);
  expect(out).toMatch(/data-id="lane-home"/);
});
