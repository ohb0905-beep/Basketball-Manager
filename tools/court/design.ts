// Court artwork description: everything that is team-specific about the floor.
// Positions are in court metres (same frame as src/court/spec.ts: X along the
// length, home basket on -X, Z across the width, origin at centre court).

export type LogoPlacement = {
  file: string; // file name inside assets/logos
  xM: number;
  zM: number;
  widthM: number;
  rotationDeg: number;
};

export type TextPlacement = {
  text: string;
  xM: number;
  zM: number;
  heightM: number; // cap height on the floor
  color: string;
  font: string;
  rotationDeg: number;
  italic?: boolean;
  letterSpacingM?: number;
};

export type CourtDesign = {
  woodTint: string;
  paintColor: string;
  lineColor: string;
  apronColor: string;
  centerLogo: LogoPlacement;
  texts: TextPlacement[];
  logos: LogoPlacement[];
};
