import { audioDirector, feedbackPlanForAudioEvent, type AudioEvent } from '../audio/AudioDirector';
import { drawFirstWalkHazard, drawFirstWalkPath, drawShadePatch, FIRST_WALK_ART_STYLE } from '../art/firstWalkArt';
import { PALETTE } from '../art/palette';
import { TUNING } from '../config/tuning';
import firstWalkLevel from '../data/levels/c1-first-walk.json';
import tips from '../data/tips.json';
import type { LevelData, LevelHazard, Tip } from '../data/types';
import { Bill, DEFAULT_BILL_STYLE } from '../entities/Bill';
import { Lulu, DEFAULT_LULU_STYLE } from '../entities/Lulu';
import { Pram, DEFAULT_PRAM_STYLE } from '../entities/Pram';
import { Controls } from '../input/Controls';
import {
  advanceFirstWalkRun,
  collideFirstWalkRun,
  createFirstWalkRun,
  isPerfectFirstWalkRun,
  scaleFirstWalkSleepDrain,
  shushFirstWalkRun,
  type FirstWalkRun
} from '../systems/firstWalkRun';
import {
  effectiveTelegraph,
  filterAdaptiveHazards,
  loadAdaptiveLevelState,
  saveAdaptiveLevelState,
  transitionAdaptiveLevelState,
  type AdaptiveLevelState
} from '../systems/adaptive';
import { routeProgress } from '../systems/routeProgress';
import { applySleep, wakeState } from '../systems/sleepMeter';
import { platformPrefersReducedMotion, playFeedback, safeHaptic } from '../ui/feedback';
import { DEFAULT_UI_STYLE } from '../ui/components';
import { RunHud } from '../ui/RunHud';

const level = firstWalkLevel as LevelData;
const levelTip = (tips as Tip[]).find((tip) => tip.id === level.tipId);

type RenderedHazard = { data: LevelHazard; view: Phaser.GameObjects.Container; collided: boolean };
type RenderedPickup = { data: LevelData['pickups'][number]; view: Phaser.GameObjects.Container; collected: boolean };

/** The sole M1 playable route: data-driven First Walk around the block. */
export class FirstWalkScene extends Phaser.Scene {
  private run: FirstWalkRun = createFirstWalkRun();
  private controls?: Controls;
  private pram?: Pram;
  private lulu?: Lulu;
  private bill?: Bill;
  private hud?: RunHud;
  private hazards: RenderedHazard[] = [];
  private pickups: RenderedPickup[] = [];
  private domRoot?: HTMLDivElement;
  private hudCopy?: HTMLDivElement;
  private paused = false;
  private hoodRemaining = 0;
  private peekRemaining = 0;
  private collisionCueRemaining = 0;
  private adaptiveState: AdaptiveLevelState = loadAdaptiveLevelState(
    undefined,
    level.id,
    level.adaptiveRevision
  );
  private adaptiveOutcomeRecorded = false;

  public constructor() {
    super('first-walk');
  }

  public create(): void {
    this.run = createFirstWalkRun();
    this.paused = false;
    this.hoodRemaining = 0;
    this.peekRemaining = 0;
    this.collisionCueRemaining = 0;
    this.adaptiveOutcomeRecorded = false;
    this.adaptiveState = loadAdaptiveLevelState(this.localStorage(), level.id, level.adaptiveRevision);
    this.hazards = [];
    this.pickups = [];
    this.cameras.main.setBackgroundColor(PALETTE.grass);
    this.drawRoute();
    this.createActors();
    this.createHud();
    this.createAccessibleControls();
    this.controls = new Controls(this.game.canvas, {
      isPeekTarget: (clientX, clientY) => this.isPramPointerTarget(clientX, clientY)
    }).subscribe();
    window.addEventListener('keydown', this.onPauseKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.dispose, this);
  }

  public update(_: number, deltaMs: number): void {
    if (this.paused || this.run.status !== 'running' || !this.controls || !this.pram) return;
    const deltaSeconds =
      (Math.min(deltaMs, TUNING.firstWalk.frame.maxDeltaMs) / 1000) * this.e2eTimeScale();
    const control = this.controls.state;
    const speed = control.smooth ? TUNING.slowSpeed : TUNING.pushSpeed;
    const nextX = Phaser.Math.Clamp(
      this.pram.view.x + control.steer * TUNING.steerSpeed * deltaSeconds,
      TUNING.firstWalk.pram.minX,
      TUNING.firstWalk.pram.maxX
    );
    this.pram.setPosition(nextX, TUNING.firstWalk.screen.pramY);
    this.run = advanceFirstWalkRun(this.run, {
      elapsedSeconds: deltaSeconds,
      progressPx: speed * deltaSeconds
    });
    this.hoodRemaining = Math.max(0, this.hoodRemaining - deltaSeconds);
    this.pram.setHoodColour(
      this.hoodRemaining > 0 ? PALETTE.cream : DEFAULT_PRAM_STYLE.hood
    );
    this.peekRemaining = this.controls.consumePeek() ? TUNING.peek.seconds : Math.max(0, this.peekRemaining - deltaSeconds);
    this.collisionCueRemaining = Math.max(0, this.collisionCueRemaining - deltaSeconds);
    this.applyRouteSleep(control.smooth, deltaSeconds);
    if (this.controls.consumeShush()) this.requestShush();
    this.updateWorld();
    this.updatePresentation();
    if (this.run.status !== 'running') this.showResult();
  }

  private drawRoute(): void {
    const screen = TUNING.firstWalk.screen;
    drawFirstWalkPath(this, {
      x: screen.width / 2,
      y: screen.height / 2,
      width: screen.width,
      height: screen.height
    }, FIRST_WALK_ART_STYLE);
    for (const segment of level.segments) {
      for (const shade of segment.shade ?? []) {
        const x = shade.x === 'left' ? screen.width * 0.25 : screen.width * 0.75;
        const view = drawShadePatch(this, { x, y: -200, width: 110, height: 76 }, FIRST_WALK_ART_STYLE);
        view.setData('from', shade.from).setData('to', shade.to);
      }
    }
    for (const hazard of filterAdaptiveHazards(level.hazards, this.adaptiveState)) {
      const routeY = hazard.y ?? hazard.from ?? 0;
      const x = hazard.x === undefined ? screen.width / 2 : TUNING.firstWalk.pram.minX + (TUNING.firstWalk.pram.maxX - TUNING.firstWalk.pram.minX) * hazard.x;
      const kind = hazard.type === 'sunPatch' ? 'sun' : hazard.type;
      const view = drawFirstWalkHazard(this, kind, { x, y: -200, width: TUNING.firstWalk.hazard.width, height: TUNING.firstWalk.hazard.height }, FIRST_WALK_ART_STYLE);
      view.setData('routeY', routeY);
      this.hazards.push({ data: hazard, view, collided: false });
    }
    for (const pickup of level.pickups) {
      const x = TUNING.firstWalk.pram.minX + (TUNING.firstWalk.pram.maxX - TUNING.firstWalk.pram.minX) * pickup.x;
      const view = this.add.container(x, -200, [
        this.add.arc(-8, 4, 18, 185, 355, false, PALETTE.hoodYellow).setStrokeStyle(3, PALETTE.ink),
        this.add.rectangle(10, 9, 26, 12, PALETTE.hoodYellow).setStrokeStyle(3, PALETTE.ink),
        this.add.text(-22, -17, '✦', { color: '#FFC93C', fontSize: '18px', fontStyle: 'bold', stroke: '#1B1B1F', strokeThickness: 2 }),
        this.add.text(0, 24, 'SUN HOOD', { color: '#1B1B1F', fontSize: '9px', fontStyle: 'bold' }).setOrigin(0.5)
      ]);
      this.pickups.push({ data: pickup, view, collected: false });
    }
  }

  private createActors(): void {
    const pram = TUNING.firstWalk.pram;
    this.pram = new Pram(this, this.scale.width / 2, TUNING.firstWalk.screen.pramY, {
      width: pram.width,
      height: pram.height,
      hoodRadius: pram.hoodRadius,
      wheelRadius: pram.wheelRadius,
      style: DEFAULT_PRAM_STYLE
    });
    const lulu = TUNING.firstWalk.lulu;
    this.lulu = new Lulu(this, this.pram.view.x, this.pram.view.y + lulu.yOffset, {
      headRadius: lulu.headRadius,
      bodyWidth: lulu.bodyWidth,
      bodyHeight: lulu.bodyHeight,
      eyeRadius: lulu.eyeRadius,
      style: DEFAULT_LULU_STYLE
    });
    const bill = TUNING.firstWalk.bill;
    this.bill = new Bill(this, this.pram.view.x, this.pram.view.y + bill.yOffset, {
      torsoWidth: bill.torsoWidth,
      torsoHeight: bill.torsoHeight,
      headRadius: bill.headRadius,
      eyeRadius: bill.eyeRadius,
      style: DEFAULT_BILL_STYLE
    });
  }

  private createHud(): void {
    const layout = TUNING.firstWalk.hud;
    this.hud = new RunHud(this, {
      layout: { ...layout, width: this.scale.width },
      style: DEFAULT_UI_STYLE,
      copy: { feedPrefix: 'Next feed', shushLabel: 'SHHH', pauseLabel: 'Ⅱ' },
      onShush: () => this.requestShush(),
      onPause: () => this.togglePause(),
      showCanvasControls: false
    });
  }

  private applyRouteSleep(smooth: boolean, deltaSeconds: number): void {
    const segment = level.segments.find((candidate) => this.run.progressPx >= candidate.from && this.run.progressPx < candidate.to);
    const inShade = this.isInShade(segment);
    const inSun = level.hazards.some(
      (hazard) =>
        hazard.type === 'sunPatch' &&
        this.run.progressPx >= (hazard.from ?? 0) &&
        this.run.progressPx <= (hazard.to ?? 0) &&
        !inShade &&
        this.hoodRemaining === 0
    );
    const surfaceDrain = segment?.surface === 'cracked' && !smooth ? TUNING.meter.bumpBySurface.cracked * deltaSeconds : 0;
    const recovery = smooth ? TUNING.meter.recoverPerSecSmooth * deltaSeconds : 0;
    const shadeRecovery = inShade ? TUNING.meter.recoverPerSecShade * deltaSeconds : 0;
    const sunDrain = inSun ? TUNING.meter.sunDrainPerSec * TUNING.firstWalk.hazard.sunDrainMultiplier * deltaSeconds : 0;
    this.run = {
      ...this.run,
      sleep: applySleep(
        this.run.sleep,
        recovery + shadeRecovery - scaleFirstWalkSleepDrain(surfaceDrain) - scaleFirstWalkSleepDrain(sunDrain)
      )
    };
  }

  private isInShade(segment: LevelData['segments'][number] | undefined): boolean {
    if (!segment || !this.pram) return false;
    return (segment.shade ?? []).some((shade) => {
      const sideMatches = shade.x === 'left' ? this.pram!.view.x < this.scale.width / 2 : this.pram!.view.x >= this.scale.width / 2;
      return sideMatches && this.run.progressPx >= shade.from && this.run.progressPx <= shade.to;
    });
  }

  private updateWorld(): void {
    if (!this.pram) return;
    const routeTop = TUNING.firstWalk.screen.routeTop;
    const playerY = this.pram.view.y;
    const adaptiveTelegraph = effectiveTelegraph(this.adaptiveState);
    for (const child of this.children.list) {
      const from = child.getData?.('from');
      const to = child.getData?.('to');
      if (typeof from === 'number' && typeof to === 'number') {
        const centre = (from + to) / 2;
        (child as Phaser.GameObjects.Container).setY(playerY - (centre - this.run.progressPx));
      }
    }
    for (const hazard of this.hazards) {
      const routeY = hazard.data.y ?? hazard.data.from ?? 0;
      hazard.view.y = playerY - (routeY - this.run.progressPx);
      const telegraph = hazard.data.telegraph;
      const leadPx = Math.max(telegraph?.leadPx ?? 0, adaptiveTelegraph.leadPx);
      const contrast = Math.max(telegraph?.contrast ?? 1, adaptiveTelegraph.contrast);
      hazard.view.setScale(contrast);
      hazard.view.setVisible(
        hazard.view.y > routeTop - TUNING.firstWalk.hazard.height - leadPx &&
          hazard.view.y < this.scale.height + TUNING.firstWalk.hazard.height
      );
      const collides = Math.abs(hazard.view.x - this.pram.view.x) < TUNING.firstWalk.hazard.collisionX && Math.abs(hazard.view.y - playerY) < TUNING.firstWalk.hazard.collisionY;
      if (collides && !hazard.collided && hazard.data.type !== 'sunPatch') {
        const drain = hazard.data.type === 'kerb' ? TUNING.meter.bumpByHazard.kerb : TUNING.meter.bumpByHazard.pothole;
        const collision = collideFirstWalkRun(this.run, scaleFirstWalkSleepDrain(drain));
        this.run = collision.run;
        hazard.collided = collision.applied;
        if (collision.applied) {
          this.collisionCueRemaining = TUNING.firstWalk.feedback.collisionCalloutSeconds;
          hazard.view.setScale(1.13, 0.82);
          this.tweens.add({ targets: hazard.view, scaleX: 1, scaleY: 1, duration: TUNING.firstWalk.feedback.bumpDurationMs });
          this.playAudioEvent('bump');
          playFeedback(this, { kind: 'bump', reducedMotion: this.prefersReducedMotion(), durationMs: TUNING.firstWalk.feedback.bumpDurationMs, strength: TUNING.firstWalk.feedback.bumpStrength });
        }
      }
    }
    for (const pickup of this.pickups) {
      pickup.view.y = playerY - (pickup.data.y - this.run.progressPx);
      pickup.view.setVisible(!pickup.collected);
      if (!pickup.collected && Math.abs(pickup.view.x - this.pram.view.x) < TUNING.firstWalk.pickup.collisionX && Math.abs(pickup.view.y - playerY) < TUNING.firstWalk.pickup.collisionY) {
        pickup.collected = true;
        this.hoodRemaining = TUNING.hood.shadeSeconds;
        if (!this.prefersReducedMotion()) {
          this.tweens.add({ targets: pickup.view, scaleX: 1.45, scaleY: 1.45, alpha: 0, duration: 300 });
        }
        this.playAudioEvent('hood');
        playFeedback(this, { kind: 'success', reducedMotion: this.prefersReducedMotion(), durationMs: TUNING.firstWalk.feedback.successDurationMs, strength: 0 });
      }
    }
  }

  private updatePresentation(): void {
    if (!this.pram || !this.lulu || !this.bill || !this.hud) return;
    const state = wakeState(this.run.sleep);
    audioDirector.setWakeState(state);
    this.lulu.setPosition(this.pram.view.x, this.pram.view.y + TUNING.firstWalk.lulu.yOffset);
    this.lulu.setWakeState(state);
    this.bill.setPosition(this.pram.view.x, this.pram.view.y + TUNING.firstWalk.bill.yOffset);
    const moving = !this.controls?.state.smooth;
    this.bill.view.setRotation(this.controls?.state.steer ? this.controls.state.steer * 0.08 : 0);
    this.bill.view.setY(this.bill.view.y + (moving ? Math.sin(this.run.elapsedSeconds * 9) * 2 : 0));
    this.pram.setWobble(
      Math.sin(this.run.elapsedSeconds * TUNING.firstWalk.animation.wobbleFrequency) *
        (this.run.collisionGraceRemainingSeconds > 0
          ? TUNING.firstWalk.animation.collisionWobbleRadians
          : TUNING.firstWalk.animation.cruiseWobbleRadians)
    );
    const feedLabel =
      this.collisionCueRemaining > 0
        ? 'BUMP! Smooth it out'
        : this.hoodRemaining > 0
          ? 'SUN HOOD ON · SHADE'
          : `Next feed ${Math.ceil(this.run.feedRemainingSeconds / 60)}:${String(Math.ceil(this.run.feedRemainingSeconds % 60)).padStart(2, '0')}`;
    this.hud.update({
      wakeState: state,
      feedLabel,
      readyAtMs: TUNING.shush.cooldownSec * 1000,
      nowMs: (TUNING.shush.cooldownSec - this.run.shushCooldownRemainingSeconds) * 1000,
      cooldownMs: TUNING.shush.cooldownSec * 1000,
      routeProgress: routeProgress(this.run.progressPx, level.lengthPx)
    });
    if (this.hudCopy) this.hudCopy.textContent = `LULU: ${state} · ${feedLabel}`;
    if (this.domRoot) {
      this.domRoot.dataset.controlSteer = String(this.controls?.state.steer ?? 0);
      this.domRoot.dataset.controlSmooth = String(this.controls?.state.smooth ?? false);
      this.domRoot.dataset.pramX = String(this.pram.view.x);
      this.domRoot.dataset.routeProgress = String(routeProgress(this.run.progressPx, level.lengthPx));
      this.domRoot.dataset.shushReady = String(this.run.shushCooldownRemainingSeconds === 0);
      this.domRoot.dataset.peekActive = String(this.peekRemaining > 0);
      this.domRoot.dataset.collisionCount = String(this.run.collisionCount);
      this.domRoot.dataset.collisionCue = String(this.collisionCueRemaining > 0);
      this.domRoot.dataset.hoodActive = String(this.hoodRemaining > 0);
      this.domRoot.dataset.audioMuted = String(audioDirector.isMuted);
      this.domRoot.dataset.audioUnlocked = String(audioDirector.isUnlocked);
    }
  }

  private requestShush(): void {
    const outcome = shushFirstWalkRun(this.run);
    this.run = outcome.run;
    if (outcome.applied) {
      this.playAudioEvent('shush');
      playFeedback(this, { kind: 'shush', reducedMotion: this.prefersReducedMotion(), durationMs: TUNING.firstWalk.feedback.shushDurationMs, strength: 0 });
      this.updatePresentation();
    }
  }

  private prefersReducedMotion(): boolean {
    return platformPrefersReducedMotion(window.matchMedia?.bind(window));
  }

  private togglePause(): void {
    this.paused = !this.paused;
    if (this.paused) {
      if (this.hudCopy) this.hudCopy.textContent = 'PAUSED · Press P or Esc to continue';
      return;
    }
    // Restore the semantic HUD immediately rather than waiting for a later
    // animation frame, which can be delayed while the normal parallel CI
    // workers are rendering other phone viewports.
    this.updatePresentation();
  }

  private readonly onPauseKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' || event.key.toLowerCase() === 'p') this.togglePause();
  };

  private showResult(): void {
    if (!this.run.result) return;
    this.recordAdaptiveOutcome();
    const won = this.run.result.outcome === 'win';
    if (won) {
      this.playAudioEvent('win');
      playFeedback(this, { kind: 'success', reducedMotion: this.prefersReducedMotion(), durationMs: TUNING.firstWalk.feedback.successDurationMs, strength: 0 });
    } else {
      this.playAudioEvent('loss');
      playFeedback(this, { kind: 'wake-up', reducedMotion: this.prefersReducedMotion(), durationMs: TUNING.firstWalk.feedback.successDurationMs, strength: 0 });
    }
    this.showAccessibleResult(won);
  }

  private createAccessibleControls(): void {
    const root = document.createElement('div');
    root.dataset.testid = 'first-walk-screen';
    root.setAttribute('aria-label', 'First Walk game status');
    root.className = 'game-dom-overlay first-walk-a11y';
    const hud = document.createElement('div');
    hud.dataset.testid = 'first-walk-hud';
    hud.className = 'first-walk-hud-copy';
    root.append(hud);
    this.hudCopy = hud;
    const pause = document.createElement('button');
    pause.type = 'button';
    pause.className = 'game-dom-button pause-accessible';
    pause.textContent = 'Ⅱ';
    pause.setAttribute('aria-label', 'Pause walk');
    pause.addEventListener('click', () => this.togglePause());
    root.append(pause);
    const mute = document.createElement('button');
    mute.type = 'button';
    mute.dataset.testid = 'audio-mute';
    mute.className = 'game-dom-button mute-accessible';
    const updateMuteLabel = (): void => {
      const muted = audioDirector.isMuted;
      mute.textContent = muted ? '🔇 Muted' : '🔊 Sound';
      mute.setAttribute('aria-label', muted ? 'Sound muted. Turn sound on' : 'Sound on. Mute sound');
      mute.setAttribute('aria-pressed', String(muted));
    };
    updateMuteLabel();
    mute.addEventListener('click', () => {
      void audioDirector.toggleMutedFromGesture().then(() => {
        updateMuteLabel();
        this.updatePresentation();
      });
    });
    root.append(mute);
    if (new URLSearchParams(window.location.search).has('e2e')) {
      root.append(this.createE2eButton('e2e-finish-win', 'Finish win', () => this.finishForE2e('win')));
      root.append(this.createE2eButton('e2e-finish-loss', 'Finish loss', () => this.finishForE2e('loss')));
    }
    this.getDomHost().append(root);
    this.domRoot = root;
    this.updatePresentation();
  }

  private createE2eButton(testId: string, label: string, action: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.testid = testId;
    button.textContent = label;
    button.className = 'game-dom-button e2e-finish';
    button.addEventListener('click', action);
    return button;
  }

  private finishForE2e(outcome: 'win' | 'loss'): void {
    this.run = outcome === 'win'
      ? { ...this.run, status: 'won', result: { outcome: 'win', reason: 'routeComplete' } }
      : { ...this.run, status: 'lost', result: { outcome: 'loss', reason: 'sleepDepleted' } };
    this.showResult();
  }

  private showAccessibleResult(won: boolean): void {
    const card = document.createElement('section');
    card.dataset.testid = 'result-screen';
    card.className = 'result-dom-card';
    const heading = document.createElement('h2');
    heading.tabIndex = -1;
    heading.textContent = won ? 'Home before the feed!' : 'Lulu woke up';
    card.append(heading);
    if (won && levelTip?.verified) {
      const tip = document.createElement('p');
      tip.textContent = `${levelTip.title}: ${levelTip.text} Source: ${levelTip.source}. ${levelTip.footer}`;
      card.append(tip);
    }
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.dataset.testid = 'result-retry';
    retry.className = 'game-dom-button';
    retry.textContent = 'Retry';
    retry.addEventListener('click', () => this.scene.restart());
    const next = document.createElement('button');
    next.type = 'button';
    next.dataset.testid = 'result-next';
    next.className = 'game-dom-button';
    next.textContent = 'Title';
    next.addEventListener('click', () => this.scene.start('title'));
    const actions = document.createElement('div');
    actions.className = 'result-dom-actions';
    actions.append(retry, next);
    card.append(actions);
    this.domRoot?.append(card);
    heading.focus();
  }

  private dispose(): void {
    audioDirector.stopAll();
    this.controls?.dispose();
    this.controls = undefined;
    window.removeEventListener('keydown', this.onPauseKey);
    this.hud?.destroy();
    this.domRoot?.remove();
    this.domRoot = undefined;
  }

  private isPramPointerTarget(clientX: number, clientY: number): boolean {
    if (!this.pram) return false;
    const bounds = this.game.canvas.getBoundingClientRect();
    if (bounds.width === 0 || bounds.height === 0) return false;
    const x = ((clientX - bounds.left) / bounds.width) * this.scale.width;
    const y = ((clientY - bounds.top) / bounds.height) * this.scale.height;
    return (
      Math.abs(x - this.pram.view.x) <= TUNING.firstWalk.pram.width / 2 &&
      Math.abs(y - this.pram.view.y) <= TUNING.firstWalk.pram.height
    );
  }

  private getDomHost(): HTMLElement {
    const host = document.getElementById('game');
    if (!host) throw new Error('Pram Panic game host is missing.');
    return host;
  }

  private localStorage(): Storage | undefined {
    try {
      return window.localStorage;
    } catch {
      return undefined;
    }
  }

  /**
   * Browser evidence can accelerate simulated time on constrained CI runners,
   * but only with both an explicit test flag and a bounded test query value.
   * Input, collision, sleep, feed-clock and result branches remain the normal
   * production path; no outcome is injected or forced.
   */
  private e2eTimeScale(): number {
    const query = new URLSearchParams(window.location.search);
    if (!query.has('e2e') || !query.has('timeScale')) return 1;
    // Do not start the simulated test clock until the test has made an actual
    // player control choice, so slow CI start-up never adds a hidden chunk of
    // automatic route progress before the recorded public interaction.
    if (!this.controls || (!this.controls.state.steer && !this.controls.state.smooth)) return 0;
    const requested =
      query.get('timeScale') === 'max' ? TUNING.firstWalk.e2e.maxTimeScale : Number(query.get('timeScale'));
    if (!Number.isFinite(requested)) return 1;
    return Phaser.Math.Clamp(requested, 1, TUNING.firstWalk.e2e.maxTimeScale);
  }

  private recordAdaptiveOutcome(): void {
    if (this.adaptiveOutcomeRecorded || !this.run.result) return;
    this.adaptiveOutcomeRecorded = true;
    this.adaptiveState = transitionAdaptiveLevelState(
      this.adaptiveState,
      this.run.result.outcome === 'loss'
        ? { outcome: 'loss' }
        : { outcome: 'win', perfect: isPerfectFirstWalkRun(this.run) }
    );
    try {
      saveAdaptiveLevelState(this.localStorage(), level.id, level.adaptiveRevision, this.adaptiveState);
    } catch {
      // Local persistence is optional; gameplay remains deterministic in memory.
    }
  }

  private playAudioEvent(event: AudioEvent): void {
    audioDirector.play(event);
    const feedback = feedbackPlanForAudioEvent(event);
    safeHaptic(feedback.haptic, this.prefersReducedMotion());
  }
}
