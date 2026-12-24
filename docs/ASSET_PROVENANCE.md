# First Walk asset provenance

All First Walk assets are original project-authored vector geometry. They are deliberately generated at runtime from `src/art/firstWalkArt.ts`; no stock art, web images, copied characters, brands, real-child imagery, external runtime URL, or style-imitation prompt is used. The fallback for every item is the named local draw function in that checked-in source file. Licence: **Project-owned original artwork**. Author/date: Pram Panic team, 2026-11-20. External source/attribution: none.

| Asset IDs | Source and fallback | Origin / licence | External source |
| --- | --- | --- | --- |
| `street/footpath`, `street/verge`, `street/kerb` | `firstWalkArt.ts`: `drawStreetFootpath`, `drawStreetVerge`, `drawStreetKerb` | Project original / Project-owned original artwork | None |
| `street/eucalypt-canopy`, `street/awning`, `street/letterbox` | `firstWalkArt.ts`: `drawEucalyptCanopy`, `drawStreetAwning`, `drawStreetLetterbox` | Project original / Project-owned original artwork | None |
| `bill/push`, `bill/slow`, `bill/shush`, `bill/panic` | `firstWalkArt.ts`: `drawBillPush`, `drawBillSlow`, `drawBillShush`, `drawBillPanic` | Project original / Project-owned original artwork | None |
| `bill/eyes-fresh`, `bill/eyes-tired`, `bill/eyes-bloodshot` | `firstWalkArt.ts`: `drawBillEyesFresh`, `drawBillEyesTired`, `drawBillEyesBloodshot` | Project original / Project-owned original artwork | None |
| `lulu/sleeping`, `lulu/stirring`, `lulu/grunting`, `lulu/awake`, `lulu/crying` | `firstWalkArt.ts`: `drawLuluSleeping`, `drawLuluStirring`, `drawLuluGrunting`, `drawLuluAwake`, `drawLuluCrying` | Project original / Project-owned original artwork | None |
| `pram/body`, `pram/hood`, `pram/wheel` | `firstWalkArt.ts`: `drawPramBody`, `drawPramHood`, `drawPramWheel` | Project original / Project-owned original artwork | None |
| `hazard/pothole`, `hazard/kerb`, `hazard/bin`, `hazard/sprinkler`, `hazard/magpie` | `firstWalkArt.ts`: `drawHazardPothole`, `drawHazardKerb`, `drawHazardBin`, `drawHazardSprinkler`, `drawHazardMagpie` | Project original / Project-owned original artwork | None |
| `zone/sun`, `zone/shade`, `pickup/hood` | `firstWalkArt.ts`: `drawZoneSun`, `drawZoneShade`, `drawPickupHood` | Project original / Project-owned original artwork | None |
| `fx/z`, `fx/dust`, `fx/sparkle` | `firstWalkArt.ts`: `drawFxZ`, `drawFxDust`, `drawFxSparkle` | Project original / Project-owned original artwork | None |
| `ui/logo`, `ui/wake-face`, `ui/progress-home` | `firstWalkArt.ts`: `drawUiLogo`, `drawUiWakeFace`, `drawUiProgressHome` | Project original / Project-owned original artwork | None |

Run `node scripts/validate-assets.mjs src/data/assets.manifest.json` to validate the exact required-ID set, local source/fallback paths and exports, provenance/licence fields, finite render sizes, permitted formats and payload budget. Generated-vector source code is not a runtime download payload; checked-in SVG/atlas/audio entries are counted as gzip bytes when introduced.
