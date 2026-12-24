# Pram Panic — professional-quality M1 upgrade contract

**Status:** approved planning contract for the existing M1 First Walk vertical slice. This is a quality upgrade, not a claim that the prototype is already professional. It preserves the M0–M7 sequence in `docs/BUILD_PLAN.md`, starts with the unfinished M1 vertical slice, and does not add M8 monetisation, analytics, account, or native scope.

## 1. Audit findings (2026-11-20)

### What exists

- A Phaser/Vite/TypeScript PWA with a title screen and a single playable First Walk route.
- Pure run, sleep, feed-clock, progress, control, feedback, and placeholder-sound modules with 34 passing unit tests.
- The deployed page loads and starts First Walk. The live title route is visibly a sparse cream/green card; live play is a narrow footpath with simple vector primitives.
- The current scene has both a canvas HUD and a visible DOM HUD copy; it has canvas HUD status/progress plus DOM steering, shush, and pause controls. This is a duplicated **visible status owner** and must be resolved. Canvas interactive controls are deliberately disabled, which is the correct direction for buttons.
- Scene collision is in `FirstWalkScene.ts`; unit tests cover the pure grace/depletion paths, but no browser test proves a real route collision. The old visual collision assertion was removed. It must be replaced, not left absent.
- Current Playwright cannot launch locally because its Chromium executable is absent. This is an environment failure, not a passing E2E result. CI installs Chromium and must remain the deployment gate.

### Baseline commands run locally

- `npm run lint`: passed.
- `npm test`: passed (10 files, 34 tests).
- `npm run build`: passed; Vite warned that the vendor Phaser `<script>` cannot be bundled because it is non-module.
- `npm run test:e2e`: failed before tests ran because `chromium_headless_shell` is missing. Do not treat the suite as green until Chromium is installed and all tests execute.

### Quality gaps to address

1. The current street, hazards, actors, title, and results read as a functional prototype rather than a believable, cohesive suburban world.
2. Motion is limited to a pram rotation; there is no intentionally authored movement language, depth, lighting, or route telegraphing.
3. Finger play is contradicted by visible left/right button controls, while the intended primary model is left-thumb drag. Pointer cleanup currently belongs to individual DOM button forwarding rather than a single, explicit pointer-state owner.
4. Placeholder sounds fire for only a few events and create/resume an `AudioContext` opportunistically. There is no mute setting, user-gesture unlock lifecycle, wake-state layer mapping, or recorded-file fallback chain.
5. Adaptive tuning constants exist but there is no adaptive state/transition module, save/reset rule, or test coverage.
6. Browser tests mostly use keyboard and test-only finish buttons; they do not demonstrate a physical or synthetic finger-drag route, collision outcome, scaled layout, audio state, or cache refresh.

## 2. Product-quality target

Create an **original stylised Australian-suburban cartoon**, not photorealism and not an imitation of an existing show. It should look like a coherent Saturday-morning illustrated street seen from a slight top-down angle: warm concrete, grass/verges, painted kerbs, eucalypt shade, letterboxes, wheelie bins, awnings, and recognisable local street rhythm. Bill, Lulu, and the pram remain clear at 390×844, with strong black ink, warm morning light, and restrained textured/vector detail.

The player should understand at a glance: where the safe line is, which route is smoother/shadier, what is coming next, how close Lulu is to waking, how far home is, and whether a finger action registered. “Professional” means that coherence and tested player feedback, not a statement made solely from automated checks.

### Visual language

- Preserve the existing original late-90s rubbery-cartoon direction, palette tokens, and Bill’s jumper-cape signature. Do not copy a show, mascot, brand, stock character, or living artist’s distinctive style.
- Use hand-authored SVG/vector components and Phaser graphics first. A texture/atlas is permitted only when it improves animation or loading; never add a paid generator or remote runtime dependency.
- Use a 3-layer scrolling world: far verge/buildings, playable pavement, foreground edge/props. Apply parallax subtly (no seizure-prone motion); lights/shade have a clear gameplay meaning and are never camouflage.
- Every hazard has a readable silhouette, colour/value separation, and a pre-impact telegraph: pothole edge/shadow, kerb stripe, sprinkler arc, bin placement, sun/shade boundary, and magpie warning. Visual cue accompanies every sound/haptic cue.
- Motion vocabulary: pram wheel roll and gentle cruise bob; low-amplitude cape flutter at speed; anticipatory lean on steering; 120–180 ms squash/recoil on bump; 250–350 ms pickup sparkle; Z particles and Lulu facial state change. Respect reduced-motion by retaining the state change/contrast while disabling camera shake and nonessential particles.
- Typography is high-contrast, large, and compact. Use a bundled/system-safe fallback unless a font file has a documented permissive licence. Gameplay labels stay legible at 390×844; tip copy remains a readable rounded sans.

### Asset contract and budget

Create `src/data/assets.manifest.json` and `docs/ASSET_PROVENANCE.md` before final art integration.

Required v1 First Walk asset IDs:

- `street/footpath`, `street/verge`, `street/kerb`, `street/eucalypt-canopy`, `street/awning`, `street/letterbox`
- `bill/push`, `bill/slow`, `bill/shush`, `bill/panic`; `bill/eyes-fresh`, `bill/eyes-tired`, `bill/eyes-bloodshot`
- `lulu/sleeping`, `lulu/stirring`, `lulu/grunting`, `lulu/awake`, `lulu/crying`
- `pram/body`, `pram/hood`, `pram/wheel`
- `hazard/pothole`, `hazard/kerb`, `hazard/bin`, `hazard/sprinkler`, `hazard/magpie`, `zone/sun`, `zone/shade`, `pickup/hood`
- `fx/z`, `fx/dust`, `fx/sparkle`, `ui/logo`, `ui/wake-face`, `ui/progress-home`

Each manifest entry must state: `id`, source path, type (`svg`, `atlas`, `generated-vector`, or `audio`), render dimensions, animation states if any, licence/provenance, and fallback. Project-authored items use `provenance: "Project original"`; generated procedural assets identify their local source code. External assets require a compatible licence, source URL, attribution need, and a checked-in licence note. Do not use unlicensed web images, prompts that mimic IP, actual child imagery, or externally hosted production assets.

Budgets at 390×844: initial art/audio payload ≤1.5 MB gzip excluding Phaser/PWA runtime; individual SVG ≤80 KB; initial texture atlas ≤1024×1024 and ≤512 KB gzip; no more than 80 active decorative objects and 24 active particles; target 60 fps on a mid-range Android. A CI/local validation script must reject absent manifest IDs, absent provenance, unsupported size/format, and missing fallbacks.

## 3. Input and UI ownership contract

### Primary phone interaction

- **Single input owner:** `Controls` owns raw pointer state and emits the four verbs. Phaser/canvas supplies one full-gameplay-surface pointer target; DOM must not translate pointer input into synthetic keyboard events.
- **Movement:** touch and drag on the left 60% of the active game surface. Horizontal displacement relative to initial touch maps to a bounded steer value with a small dead zone; holding continues automatic forward push. Lifting the left pointer invokes slow/smooth movement. This makes speed-versus-smoothness intentional rather than button choreography.
- **Actions:** right 40% is a one-tap `shush`; it does not become a continuous right-side hold. Tapping the pram invokes `peek`; it must not also steer/shush. Pause is the sole visible DOM `<button>` at top-right. Mute is the sole visible DOM `<button>` beside pause. Keyboard A/D/S/Space/W/Escape/P remains parity support only.
- Each active pointer uses `setPointerCapture`, and always clears on `pointerup`, `pointercancel`, and `lostpointercapture`. Multi-touch must not cross-trigger verbs. Use `touch-action: manipulation` only on explicit DOM controls and `touch-action: none` on the game interaction surface; prevent Default only for game-owned pointer gestures. Do not globally disable browser zoom outside the game.
- Remove the visible DOM left/right steering buttons and canvas-visible equivalents. DOM accessibility supplies semantic non-visible/live descriptions only, except pause/mute/results/title buttons. There is one visible owner for each control/status: canvas owns HUD/status/progress; DOM owns buttons/results and an accessible live region.
- Validate at 390×844, 360×640, 412×915, a wider scaled desktop viewport, and portrait landscape-change recovery. No double-tap zoom, text selection, stuck movement, button overlap, or unreachable target. DOM targets are at least 44 CSS pixels.

### HUD and result hierarchy

- Canvas HUD: Lulu wake face + label, feed clock, compact `NN% HOME` route gauge with destination icon, concise hazard/cue callouts. The full meter is hidden by default; accessibility/debug setting controls exact meter display.
- DOM live region mirrors canvas state for screen readers but is visually hidden. It must never occupy the same visible position as the canvas HUD.
- Results: one result card owner only (canvas or DOM; choose DOM for semantic focus management). It includes outcome, cause, reward, Retry, Title/Next, and only existing approved/verified tip copy. Focus moves to the heading, retry creates a clean route state, and no tip wording/verification status is rewritten.

## 4. Audio, haptic, and feedback lifecycle

`AudioDirector` becomes the only playback owner. `sounds.json` remains the slot registry and all audio is optional/fallback-safe.

1. User first presses Start: create/resume the browser audio context, read the persisted mute/SFX/music setting, then enable playback. If unavailable/blocked, mark audio unavailable and continue silently without console errors.
2. `AudioDirector.play(event)` resolves in this order: checked-in `.ogg`/`.mp3` local recording → local generated placeholder recipe → safe no-op. It must never fetch a remote asset or require a missing file.
3. Mute is visible, manual, persisted locally, and immediately stops/zeros active loops. Unmute resumes only after a qualifying user gesture. The title and play HUD show current mute state with an icon/text/aria-label.
4. Wake state drives the defined layer plan: lullaby + snore; random stir; grunt; whimper; cry plus detuned lullaby. One-shots include UI tap, shush, bump, hood pickup, win, and loss. Limit concurrent one-shots, use short fade-outs, and honour reduced motion/haptic settings.
5. Each sound event has a visual feedback equivalent and an optional haptic plan; haptic failure is a no-op. Placeholder source is clearly labelled in the sound/provenance catalogue and can be replaced by Bill’s recordings using the existing naming convention/normaliser.

## 5. Fair adaptive-state contract

Only in-game performance is used, stored locally, and reset predictably. No analytics, real-baby data, player profile, spending, or engagement manipulation is introduced.

Create pure `src/systems/adaptive.ts` with a versioned serialisable shape:

```ts
type AdaptiveLevelState = {
  consecutiveFails: number;
  consecutivePerfectRuns: number;
  easingStep: 0 | 1 | 2;
  lastOutcome?: 'win' | 'loss';
};
```

Rules (all values sourced from `TUNING.adaptive`):

- A collision/feed/sleep loss increments `consecutiveFails`, resets `consecutivePerfectRuns`, and applies one easing step only when the failure threshold is newly crossed; cap at two steps.
- A win resets `consecutiveFails`. A perfect run increments `consecutivePerfectRuns`; on its threshold it reduces easing by one step (never increases difficulty above base) and resets that counter. Non-perfect wins reset the perfect counter.
- `effectiveOptionalHazardDensity = clamp(baseDensity * (1 - easeStep * easeStep), minDensity, baseDensity)`. Existing required tutorial/safety hazards are never removed. If no optional hazards exist, the state is still valid but no density change is rendered.
- Telegraph readability eases in the same bounded direction (longer lead time/stronger contrast), while core controls, timer, safety content, and rewards do not change.
- Reset rules: new level starts with retained level state; explicit “Reset difficulty” in Settings and a version migration reset state to base; level-data revision reset is deterministic. No hidden decay.
- Unit tests cover threshold crossing, caps, perfect recovery, non-perfect win, persistence/migration, determinism, and optional-hazard filtering.

## 6. Build sequence and evidence gates

1. **Foundation:** Replace duplicate/competing control paths, add pointer-capture touch integration, one visible ownership model, settings/mute lifecycle, and stable real drag tests. Keep M1 scope.
2. **World and art:** Add original vector/atlas asset contract, suburban route layers, readable actors/hazards, and motion/reduced-motion polish. Validate provenance/budget.
3. **Feedback and fairness:** Add AudioDirector fallback layer, haptic/visual mapping, adaptive pure state and tests; integrate actual collision/path outcome rather than a time guess.
4. **Player-path integration:** Build the complete M1 vertical slice against the contract: title → first walk → finger drag/slow/shush/peek → collision/pickup → success/loss/retry. Record repeatable automation screenshots/video and a physical-device checklist.
5. **Review/release gate:** Run lint, unit, installed-browser E2E, build, and format. Inspect deployed HTTPS route and service-worker/cache behaviour after a CI-green deployment. Report automated evidence separately from physical-device evidence; do not deploy/claim professional quality if device evidence is absent.

### Definition of acceptance

A release candidate is acceptable only when all are true:

- it remains a safe M1 First Walk game with approved exact tip content and no M8 expansion;
- all visible controls/statuses have exactly one owner and the accessible mirror is non-visible/non-interactive;
- real pointer-drag tests prove steering, lift-to-slow, pointer cancellation cleanup, shush isolation/cooldown, peek isolation, no double-tap zoom, and collision/pickup integration on the actual route;
- unit tests cover pure route progress, collision outcomes, audio plans/fallback decisions, and adaptive transitions;
- 390×844 plus small, large, and scaled layout screenshots show no clipping/overlap and readable HUD/progress;
- audio can unlock/mute/fallback harmlessly; visual/haptic counterparts are observable or explicitly no-op;
- art/audio provenance and budgets pass the validation script;
- browser evidence includes title-to-results player path, collision, retry, screenshots, and video/traces; a human has a short physical-device checklist for touch/audio/zoom/performance;
- CI/build/deployed cache status is checked after the implementation, with any unavailable physical-device result stated honestly.
