// Single source of truth for every physical dimension in the project.
// Coordinates: Y-up, metres, origin at centre-court floor, X along the court
// length (home basket on -X), Z along the width.
// scripts/export-spec.ts serialises these to pipeline/spec.json for Blender.

export const COURT = {
  lengthM: 28.65,
  widthM: 15.24,
  threePtRadiusM: 7.24,
  cornerThreeM: 6.71,
  cornerStraightLenM: 4.27,
  laneWidthM: 4.88,
  ftLineFromBaselineM: 5.79,
  ftCircleRadiusM: 1.83,
  centerCircleRadiusM: 1.83,
  restrictedRadiusM: 1.22,
  lineWidthM: 0.0508,
  apronM: 2.0,
} as const;

export const HOOP = {
  rimHeightM: 3.05,
  rimInnerDiameterM: 0.457,
  rimTubeRadiusM: 0.009,
  rimCenterFromBaselineM: 1.6,
  backboardFromBaselineM: 1.22,
  backboardWidthM: 1.83,
  backboardHeightM: 1.07,
  backboardBottomM: 2.9,
  backboardThicknessM: 0.03,
} as const;

export const BALL = {
  diameterM: 0.24,
  massKg: 0.62,
  restitution: 0.85,
  rimRestitution: 0.6,
  backboardRestitution: 0.7,
} as const;

export const ARENA = {
  scoreboard: { widthM: 25.22, lengthM: 16.05, heightM: 14.53 },
  seatTarget: 18064,
  eyeHeightM: 1.75,
  /** Inner faces of the player-only walls (court + apron + bench side). The ball respawns
   * when it stays outside this box, since the stands themselves have no colliders. */
  walkable: {
    xMin: -(COURT.lengthM / 2 + 2.7),
    xMax: COURT.lengthM / 2 + 2.7,
    zMin: -(COURT.widthM / 2 + 2.4),
    zMax: COURT.widthM / 2 + 3.2, // bench / scorer's-table side
  },
} as const;

export type Side = 'home' | 'away';

/** Centre of the rim ring for the given basket. Home is on -X. */
export function hoopCenter(side: Side): { x: number; y: number; z: number } {
  const halfLength = COURT.lengthM / 2;
  const x = halfLength - HOOP.rimCenterFromBaselineM;
  return { x: side === 'home' ? -x : x, y: HOOP.rimHeightM, z: 0 };
}
