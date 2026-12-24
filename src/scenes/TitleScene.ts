import { PALETTE } from '../art/palette';
import { audioDirector } from '../audio/AudioDirector';
import firstWalkLevel from '../data/levels/c1-first-walk.json';
import type { LevelData } from '../data/types';
import { resetAdaptiveLevelState } from '../systems/adaptive';

const level = firstWalkLevel as LevelData;

/** Navigation-only title screen. The playable route starts in FirstWalkScene. */
export class TitleScene extends Phaser.Scene {
  private domRoot?: HTMLDivElement;

  public constructor() {
    super('title');
  }

  public create(): void {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(PALETTE.cream);
    this.add.rectangle(width / 2, height / 2, width, height, PALETTE.cream);
    this.add
      .circle(width * 0.8, height * 0.16, 58, PALETTE.hoodYellow, 0.42)
      .setStrokeStyle(3, PALETTE.ink, 0.55);
    this.add.rectangle(width / 2, height * 0.84, width, height * 0.32, PALETTE.grass);
    this.add
      .rectangle(width * 0.2, height * 0.77, 72, 82, PALETTE.footpath)
      .setStrokeStyle(3, PALETTE.ink);
    this.add
      .triangle(width * 0.2, height * 0.7, -46, 0, 46, 0, 0, -34, PALETTE.capeRed)
      .setStrokeStyle(3, PALETTE.ink);
    this.add
      .ellipse(width * 0.72, height * 0.77, 138, 88, PALETTE.pramTeal)
      .setStrokeStyle(5, PALETTE.ink);
    this.add
      .arc(width * 0.66, height * 0.73, 42, 185, 355, false, PALETTE.hoodYellow)
      .setStrokeStyle(5, PALETTE.ink);
    this.add.circle(width * 0.63, height * 0.84, 13, PALETTE.ink).setStrokeStyle(3, PALETTE.cream);
    this.add.circle(width * 0.8, height * 0.84, 13, PALETTE.ink).setStrokeStyle(3, PALETTE.cream);
    this.add
      .text(width / 2, height * 0.25, 'PRAM\nPANIC', {
        align: 'center',
        color: '#E63946',
        fontFamily: 'Arial Black, sans-serif',
        fontSize: '54px',
        fontStyle: 'bold',
        lineSpacing: -12,
        stroke: '#1B1B1F',
        strokeThickness: 5,
        shadow: { offsetX: 4, offsetY: 5, color: '#FFF8E7', fill: true, stroke: false }
      })
      .setOrigin(0.5);
    this.add
      .text(width / 2, height * 0.46, 'Super Dad Bill vs. nap time', {
        color: '#1B1B1F',
        fontSize: '18px',
        fontStyle: 'bold'
      })
      .setOrigin(0.5);
    this.add
      .text(width / 2, height * 0.62, 'First Walk · Week 2', {
        color: '#1B1B1F',
        fontSize: '16px'
      })
      .setOrigin(0.5);
    this.createAccessibleTitleControls();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroyAccessibleTitleControls, this);
  }

  public startFirstWalk(): void {
    void audioDirector.unlock().then(() => {
      audioDirector.play('ui');
      audioDirector.setWakeState('Sleeping');
    });
    this.scene.start('first-walk');
  }

  private createAccessibleTitleControls(): void {
    const root = document.createElement('div');
    root.dataset.testid = 'title-screen';
    root.className = 'game-dom-overlay title-dom-overlay';
    const start = document.createElement('button');
    start.type = 'button';
    start.dataset.testid = 'title-start';
    start.className = 'game-dom-button title-start';
    start.textContent = 'Start First Walk';
    start.setAttribute('aria-label', 'Start First Walk');
    start.addEventListener('click', () => this.startFirstWalk());
    root.append(start);
    const mute = document.createElement('button');
    mute.type = 'button';
    mute.dataset.testid = 'title-audio-mute';
    mute.className = 'game-dom-button title-audio-mute';
    const updateMuteLabel = (): void => {
      const muted = audioDirector.isMuted;
      mute.textContent = muted ? '🔇 Muted' : '🔊 Sound';
      mute.setAttribute(
        'aria-label',
        muted ? 'Sound muted. Turn sound on' : 'Sound on. Mute sound'
      );
      mute.setAttribute('aria-pressed', String(muted));
    };
    updateMuteLabel();
    mute.addEventListener('click', () => {
      void audioDirector.toggleMutedFromGesture().then(updateMuteLabel);
    });
    root.append(mute);
    const resetDifficulty = document.createElement('button');
    resetDifficulty.type = 'button';
    resetDifficulty.dataset.testid = 'reset-difficulty';
    resetDifficulty.className = 'game-dom-button reset-difficulty';
    resetDifficulty.textContent = 'Reset difficulty';
    resetDifficulty.setAttribute('aria-label', 'Reset First Walk local difficulty to base');
    resetDifficulty.addEventListener('click', () => {
      try {
        resetAdaptiveLevelState(window.localStorage, level.id);
      } catch {
        // The local-only reset is optional when browser storage is unavailable.
      }
    });
    root.append(resetDifficulty);
    this.getDomHost().append(root);
    this.domRoot = root;
  }

  private destroyAccessibleTitleControls(): void {
    this.domRoot?.remove();
    this.domRoot = undefined;
  }

  private getDomHost(): HTMLElement {
    const host = document.getElementById('game');
    if (!host) throw new Error('Pram Panic game host is missing.');
    return host;
  }
}
