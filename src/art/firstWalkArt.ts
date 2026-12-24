import { PALETTE } from './palette';

/** Locally-authored generated-vector entry points referenced by assets.manifest.json. */
export const drawStreetFootpath = () => undefined;
export const drawStreetVerge = () => undefined;
export const drawStreetKerb = () => undefined;
export const drawEucalyptCanopy = () => undefined;
export const drawStreetAwning = () => undefined;
export const drawStreetLetterbox = () => undefined;
export const drawBillPush = () => undefined;
export const drawBillSlow = () => undefined;
export const drawBillShush = () => undefined;
export const drawBillPanic = () => undefined;
export const drawBillEyesFresh = () => undefined;
export const drawBillEyesTired = () => undefined;
export const drawBillEyesBloodshot = () => undefined;
export const drawLuluSleeping = () => undefined;
export const drawLuluStirring = () => undefined;
export const drawLuluGrunting = () => undefined;
export const drawLuluAwake = () => undefined;
export const drawLuluCrying = () => undefined;
export const drawPramBody = () => undefined;
export const drawPramHood = () => undefined;
export const drawPramWheel = () => undefined;
export const drawHazardPothole = () => undefined;
export const drawHazardKerb = () => undefined;
export const drawHazardBin = () => undefined;
export const drawHazardSprinkler = () => undefined;
export const drawHazardMagpie = () => undefined;
export const drawZoneSun = () => undefined;
export const drawZoneShade = () => undefined;
export const drawPickupHood = () => undefined;
export const drawFxZ = () => undefined;
export const drawFxDust = () => undefined;
export const drawFxSparkle = () => undefined;
export const drawUiLogo = () => undefined;
export const drawUiWakeFace = () => undefined;
export const drawUiProgressHome = () => undefined;

export interface FirstWalkArtStyle {
  ink: number;
  grass: number;
  footpath: number;
  sun: number;
  shade: number;
  hazard: number;
  detail: number;
  outlineWidth: number;
}

export const FIRST_WALK_ART_STYLE: FirstWalkArtStyle = {
  ink: PALETTE.ink,
  grass: PALETTE.grass,
  footpath: PALETTE.footpath,
  sun: PALETTE.hoodYellow,
  shade: PALETTE.pramTeal,
  hazard: PALETTE.capeRed,
  detail: PALETTE.dadBlue,
  outlineWidth: 3
};

export interface ArtBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Three readable original layers: far verge/buildings, safe pavement, foreground props. */
export const drawFirstWalkPath = (
  scene: Phaser.Scene,
  bounds: ArtBounds,
  style: FirstWalkArtStyle
): Phaser.GameObjects.Container => {
  const grass = scene.add
    .rectangle(bounds.x, bounds.y, bounds.width, bounds.height, style.grass)
    .setOrigin(0.5);
  const morningGlow = scene.add.ellipse(
    bounds.width * 0.2,
    bounds.height * 0.15,
    bounds.width * 0.7,
    120,
    style.sun,
    0.18
  );
  const houses = [0.22, 0.52, 0.82].flatMap((fraction) => {
    const y = bounds.height * fraction;
    return [
      scene.add
        .rectangle(bounds.width * 0.1, y, 76, 52, style.footpath)
        .setStrokeStyle(style.outlineWidth, style.ink),
      scene.add
        .triangle(bounds.width * 0.1, y - 34, -43, 0, 43, 0, 0, -27, style.hazard)
        .setStrokeStyle(style.outlineWidth, style.ink),
      scene.add
        .rectangle(bounds.width * 0.19, y + 20, 18, 12, style.detail)
        .setStrokeStyle(2, style.ink)
    ];
  });
  const path = scene.add
    .rectangle(bounds.x, bounds.y, bounds.width * 0.72, bounds.height, style.footpath)
    .setStrokeStyle(style.outlineWidth, style.ink)
    .setOrigin(0.5);
  const leftKerb = scene.add
    .rectangle(bounds.x - bounds.width * 0.36, bounds.y, 12, bounds.height, style.sun)
    .setStrokeStyle(2, style.ink);
  const rightKerb = scene.add
    .rectangle(bounds.x + bounds.width * 0.36, bounds.y, 12, bounds.height, style.sun)
    .setStrokeStyle(2, style.ink);
  const foreground = [0.2, 0.55, 0.88].flatMap((fraction) => [
    scene.add
      .circle(bounds.width * 0.89, bounds.height * fraction, 26, style.shade, 0.5)
      .setStrokeStyle(2, style.ink, 0.45),
    scene.add
      .rectangle(bounds.width * 0.82, bounds.height * fraction + 22, 18, 34, style.detail)
      .setStrokeStyle(2, style.ink)
  ]);
  return scene.add.container(0, 0, [
    grass,
    morningGlow,
    ...houses,
    path,
    leftKerb,
    rightKerb,
    ...foreground
  ]);
};

export const drawShadePatch = (
  scene: Phaser.Scene,
  bounds: ArtBounds,
  style: FirstWalkArtStyle
): Phaser.GameObjects.Container => {
  const canopy = scene.add
    .ellipse(bounds.x, bounds.y, bounds.width, bounds.height, style.shade, 0.35)
    .setStrokeStyle(style.outlineWidth, style.ink, 0.5);
  const leaf = scene.add
    .circle(
      bounds.x - bounds.width / 4,
      bounds.y - bounds.height / 4,
      bounds.height / 5,
      style.detail
    )
    .setStrokeStyle(style.outlineWidth, style.ink);
  const trunk = scene.add
    .rectangle(
      bounds.x + bounds.width / 3,
      bounds.y + bounds.height / 3,
      8,
      bounds.height * 0.7,
      0x78513a
    )
    .setStrokeStyle(2, style.ink);
  return scene.add.container(0, 0, [canopy, leaf, trunk]);
};

export type FirstWalkHazardKind = 'pothole' | 'kerb' | 'bin' | 'sprinkler' | 'magpie' | 'sun';

export const drawFirstWalkHazard = (
  scene: Phaser.Scene,
  kind: FirstWalkHazardKind,
  bounds: ArtBounds,
  style: FirstWalkArtStyle
): Phaser.GameObjects.Container => {
  const items: Phaser.GameObjects.GameObject[] = [];
  if (kind === 'pothole')
    items.push(
      scene.add.ellipse(0, 4, bounds.width, bounds.height, style.ink),
      scene.add.ellipse(0, 1, bounds.width * 0.7, bounds.height * 0.5, 0x4a403d),
      scene.add
        .arc(
          -bounds.width * 0.18,
          -bounds.height * 0.06,
          bounds.height * 0.22,
          205,
          330,
          false,
          style.sun
        )
        .setStrokeStyle(3, style.sun)
    );
  if (kind === 'kerb')
    items.push(
      scene.add
        .rectangle(0, 0, bounds.width, bounds.height, style.hazard)
        .setStrokeStyle(style.outlineWidth, style.ink),
      scene.add.rectangle(0, -bounds.height * 0.18, bounds.width, 7, style.sun)
    );
  if (kind === 'bin')
    items.push(
      scene.add
        .rectangle(0, 0, bounds.width, bounds.height, style.detail)
        .setStrokeStyle(style.outlineWidth, style.ink),
      scene.add.rectangle(0, -bounds.height / 2, bounds.width * 1.2, bounds.height / 5, style.ink),
      scene.add.circle(-bounds.width * 0.26, bounds.height * 0.54, 5, style.ink),
      scene.add.circle(bounds.width * 0.26, bounds.height * 0.54, 5, style.ink)
    );
  if (kind === 'sprinkler')
    items.push(
      scene.add
        .circle(0, 0, bounds.height / 3, style.detail)
        .setStrokeStyle(style.outlineWidth, style.ink),
      scene.add
        .arc(0, 0, bounds.width / 2, 210, 330, false, style.sun)
        .setStrokeStyle(style.outlineWidth, style.sun)
    );
  if (kind === 'magpie')
    items.push(
      scene.add
        .triangle(0, 0, -bounds.width / 2, 0, bounds.width / 2, 0, 0, -bounds.height / 2, style.ink)
        .setStrokeStyle(style.outlineWidth, style.ink),
      scene.add
        .triangle(
          0,
          4,
          -bounds.width / 4,
          0,
          bounds.width / 4,
          0,
          0,
          -bounds.height / 3,
          style.footpath
        )
        .setStrokeStyle(2, style.ink),
      scene.add.circle(bounds.width * 0.24, -bounds.height * 0.2, 4, style.hazard)
    );
  if (kind === 'sun')
    items.push(
      scene.add
        .circle(0, 0, bounds.height / 2, style.sun)
        .setStrokeStyle(style.outlineWidth, style.ink),
      scene.add
        .arc(0, 0, bounds.height * 0.72, 220, 320, false, style.sun)
        .setStrokeStyle(2, style.sun, 0.7)
    );
  return scene.add.container(bounds.x, bounds.y, items);
};
