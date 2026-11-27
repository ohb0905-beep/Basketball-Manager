// Builds the floor artwork as SVG from the NBA spec plus a team CourtDesign.
// SVG origin is the -X/-Z corner of the floor (court + apron); 1 m = pxPerM px.
// Court X maps to SVG x, court Z maps to SVG y.
import { COURT, HOOP } from '../../src/court/spec';
import type { CourtDesign, LogoPlacement } from './design';

/** Returns a data URI for a logo file, or null when the file is not available. */
export type LogoLoader = (file: string) => string | null;

const r = (v: number) => Math.round(v * 100) / 100;

export type CourtSvgOptions = {
  /** SVG markup covering the whole floor (wood), drawn under everything else. */
  woodLayer?: string;
  /** Opacity of painted areas (apron, lane) so the wood grain shows through like stain. */
  paintOpacity?: number;
};

export function buildCourtSvg(
  design: CourtDesign,
  pxPerM: number,
  loadLogo: LogoLoader = () => null,
  opts: CourtSvgOptions = {},
): string {
  const L = COURT.lengthM;
  const W = COURT.widthM;
  const A = COURT.apronM;
  const X = (xM: number) => r((xM + L / 2 + A) * pxPerM);
  const Y = (zM: number) => r((zM + W / 2 + A) * pxPerM);
  const P = (m: number) => r(m * pxPerM);
  const lw = P(COURT.lineWidthM);
  const stroke = `stroke="${design.lineColor}" stroke-width="${lw}" fill="none"`;
  const out: string[] = [];

  const fullW = P(L + 2 * A);
  const fullH = P(W + 2 * A);
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${fullW}" height="${fullH}" viewBox="0 0 ${fullW} ${fullH}">`);
  const paintOpacity = opts.paintOpacity ?? 1;
  if (opts.woodLayer) out.push(opts.woodLayer);
  // Apron = full floor minus the court rectangle (even-odd hole), so wood shows inside the court.
  const cx0 = X(-L / 2);
  const cy0 = Y(-W / 2);
  out.push(
    `<path data-id="apron" fill-rule="evenodd" fill="${design.apronColor}" fill-opacity="${paintOpacity}" style="mix-blend-mode:multiply" d="M0 0 H${fullW} V${fullH} H0 Z M${cx0} ${cy0} h${P(L)} v${P(W)} h${-P(L)} Z"/>`,
  );
  out.push(
    `<rect data-id="court" x="${cx0}" y="${cy0}" width="${P(L)}" height="${P(W)}" fill="${design.woodTint}" style="mix-blend-mode:multiply"/>`,
  );

  for (const side of ['home', 'away'] as const) {
    const s = side === 'home' ? -1 : 1; // which end of the court
    const baseX = s * (L / 2);
    const inward = -s; // direction from this baseline toward centre court
    const hoopX = baseX + inward * HOOP.rimCenterFromBaselineM;
    const ftX = baseX + inward * COURT.ftLineFromBaselineM;
    const halfLane = COURT.laneWidthM / 2;

    // Paint first so the lines sit on top of it.
    const laneBox = `x="${X(Math.min(baseX, ftX))}" y="${Y(-halfLane)}" width="${P(COURT.ftLineFromBaselineM)}" height="${P(COURT.laneWidthM)}"`;
    // Fill is multiplied over the wood like stain; the outline is plain paint on top.
    out.push(`<rect data-id="lane-${side}" ${laneBox} fill="${design.paintColor}" fill-opacity="${paintOpacity}" style="mix-blend-mode:multiply"/>`);
    out.push(`<rect data-id="lane-outline-${side}" ${laneBox} ${stroke}/>`);
    out.push(`<line data-id="baseline-${side}" x1="${X(baseX)}" y1="${Y(-W / 2)}" x2="${X(baseX)}" y2="${Y(W / 2)}" ${stroke}/>`);

    // Free-throw circle: solid half toward centre court, dashed half inside the lane.
    const ftR = COURT.ftCircleRadiusM;
    const outerSweep = side === 'home' ? 1 : 0;
    out.push(`<path data-id="ft-circle-${side}" d="M ${X(ftX)} ${Y(-ftR)} A ${P(ftR)} ${P(ftR)} 0 0 ${outerSweep} ${X(ftX)} ${Y(ftR)}" ${stroke}/>`);
    out.push(
      `<path data-id="ft-circle-${side}-dashed" d="M ${X(ftX)} ${Y(-ftR)} A ${P(ftR)} ${P(ftR)} 0 0 ${1 - outerSweep} ${X(ftX)} ${Y(ftR)}" ${stroke} stroke-dasharray="${P(0.38)} ${P(0.38)}"/>`,
    );

    // Restricted area: semicircle around the hoop, opening toward the baseline.
    const ra = COURT.restrictedRadiusM;
    out.push(`<path data-id="restricted-${side}" d="M ${X(hoopX)} ${Y(-ra)} A ${P(ra)} ${P(ra)} 0 0 ${outerSweep} ${X(hoopX)} ${Y(ra)}" ${stroke}/>`);

    // Three-point line: straight corner segments, then the arc around the hoop.
    const cornerEndX = baseX + inward * COURT.cornerStraightLenM;
    const cz = COURT.cornerThreeM;
    out.push(`<line data-id="three-corner-${side}-left" x1="${X(Math.min(baseX, cornerEndX))}" y1="${Y(-cz)}" x2="${X(Math.max(baseX, cornerEndX))}" y2="${Y(-cz)}" ${stroke}/>`);
    out.push(`<line data-id="three-corner-${side}-right" x1="${X(Math.min(baseX, cornerEndX))}" y1="${Y(cz)}" x2="${X(Math.max(baseX, cornerEndX))}" y2="${Y(cz)}" ${stroke}/>`);
    const tr = COURT.threePtRadiusM;
    // From the corner junction the arc spans ~136 degrees around the hoop (its centre sits
    // behind the chord, toward the baseline), so it is the minor arc: large-arc = 0.
    out.push(`<path data-id="three-arc-${side}" d="M ${X(cornerEndX)} ${Y(-cz)} A ${P(tr)} ${P(tr)} 0 0 ${outerSweep} ${X(cornerEndX)} ${Y(cz)}" ${stroke}/>`);
  }

  out.push(`<line data-id="center-line" x1="${X(0)}" y1="${Y(-W / 2)}" x2="${X(0)}" y2="${Y(W / 2)}" ${stroke}/>`);
  out.push(`<circle data-id="center-circle" cx="${X(0)}" cy="${Y(0)}" r="${P(COURT.centerCircleRadiusM)}" ${stroke}/>`);
  out.push(`<rect data-id="boundary" x="${X(-L / 2)}" y="${Y(-W / 2)}" width="${P(L)}" height="${P(W)}" ${stroke}/>`);

  const image = (logo: LogoPlacement): string | null => {
    const href = loadLogo(logo.file);
    if (!href) {
      console.warn(`court: logo ${logo.file} not available, skipped`);
      return null;
    }
    const w = P(logo.widthM);
    const cx = X(logo.xM);
    const cy = Y(logo.zM);
    return `<image data-file="${logo.file}" href="${href}" x="${r(cx - w / 2)}" y="${r(cy - w / 2)}" width="${w}" height="${w}" preserveAspectRatio="xMidYMid meet" transform="rotate(${logo.rotationDeg} ${cx} ${cy})"/>`;
  };
  for (const logo of [design.centerLogo, ...design.logos]) {
    const tag = image(logo);
    if (tag) out.push(tag);
  }

  for (const t of design.texts) {
    const cx = X(t.xM);
    const cy = Y(t.zM);
    const fontSize = r(P(t.heightM) / 0.72); // cap height is ~72% of the em size
    const spacing = t.letterSpacingM ? ` letter-spacing="${P(t.letterSpacingM)}"` : '';
    const italic = t.italic ? ' font-style="italic"' : '';
    out.push(
      `<text x="${cx}" y="${cy}" font-family="${t.font}" font-size="${fontSize}" font-weight="900"${italic}${spacing} fill="${t.color}" text-anchor="middle" dominant-baseline="central" transform="rotate(${t.rotationDeg} ${cx} ${cy})">${escapeXml(t.text)}</text>`,
    );
  }

  out.push('</svg>');
  return out.join('\n');
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
