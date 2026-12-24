import sounds from '../data/sounds.json';
import type { SoundCatalog, SoundSlot } from '../data/types';
import type { WakeState } from '../systems/sleepMeter';
import { TUNING } from '../config/tuning';
import { LOCAL_RECORDINGS } from './localRecordings';

export type AudioEvent = 'ui' | 'shush' | 'bump' | 'hood' | 'win' | 'loss';
export type FeedbackVisual = 'pulse' | 'recoil' | 'sparkle' | 'celebrate' | 'wake';

export interface AudioFeedbackPlan {
  visual: FeedbackVisual;
  haptic?: number | number[];
}

export type SoundSource =
  | { kind: 'recording'; slotId: string; path: string }
  | { kind: 'placeholder'; slotId: string; recipe: SoundSlot['placeholder']['recipe'] }
  | { kind: 'none'; slotId: string };

export interface AudioStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const catalog = sounds as SoundCatalog;
const storageKey = 'pram-panic:audio-muted';
const oneShotSlots: Record<AudioEvent, string> = {
  ui: 'ui_tap',
  shush: 'bill_shhh',
  bump: 'pothole_thud',
  hood: 'ui_unlock',
  win: 'bill_victory',
  loss: 'bill_sigh_defeat'
};
const frequencies: Record<string, number> = {
  music_lullaby: 262,
  music_lullaby_detuned: 232,
  lulu_sleep_snore: 116,
  lulu_stir_sigh: 340,
  lulu_grunt: 180,
  lulu_whimper: 294,
  lulu_cry_wail: 392,
  ui_tap: 620,
  bill_shhh: 520,
  pothole_thud: 120,
  ui_unlock: 660,
  bill_victory: 780,
  bill_sigh_defeat: 150
};

/** Chooses only known local audio paths. Network URLs are never accepted. */
export const resolveSoundSource = (
  sourceCatalog: SoundCatalog,
  slotId: string,
  localFiles: ReadonlySet<string>
): SoundSource => {
  const slot = sourceCatalog.sounds.find((candidate) => candidate.id === slotId);
  if (!slot) return { kind: 'none', slotId };
  for (const file of slot.files) {
    for (const extension of ['ogg', 'mp3']) {
      if (localFiles.has(`${file}.${extension}`)) {
        return { kind: 'recording', slotId, path: `/audio/${file}.${extension}` };
      }
    }
  }
  return { kind: 'placeholder', slotId, recipe: slot.placeholder.recipe };
};

/** Layer order is stable so wake-state changes are deterministic and testable. */
export const wakeLayerPlan = (state: WakeState): string[] => {
  switch (state) {
    case 'Sleeping':
      return ['music_lullaby', 'lulu_sleep_snore'];
    case 'Stirring':
      return ['music_lullaby', 'lulu_stir_sigh'];
    case 'Grunting':
      return ['music_lullaby', 'lulu_grunt'];
    case 'Awake':
      return ['music_lullaby', 'lulu_whimper'];
    case 'Crying':
      return ['music_lullaby_detuned', 'lulu_cry_wail'];
  }
};

export const feedbackPlanForAudioEvent = (event: AudioEvent): AudioFeedbackPlan => {
  switch (event) {
    case 'ui':
      return { visual: 'pulse' };
    case 'shush':
      return { visual: 'pulse', haptic: 20 };
    case 'bump':
      return { visual: 'recoil', haptic: 30 };
    case 'hood':
      return { visual: 'sparkle', haptic: 12 };
    case 'win':
      return { visual: 'celebrate', haptic: 18 };
    case 'loss':
      return { visual: 'wake', haptic: [20, 35, 20] };
  }
};

const browserStorage = (): AudioStorage | undefined => {
  if (typeof window === 'undefined') return undefined;
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};

/**
 * The sole browser playback owner. It is intentionally optional: all failures remain silent
 * so the same game state and visual feedback work on unsupported or blocked browsers.
 */
export class AudioDirector {
  private context?: AudioContext;
  private muted: boolean;
  private unlocked = false;
  private unavailable = false;
  private currentWakeState?: WakeState;
  private readonly activeLoops = new Map<string, () => void>();
  private activeOneShots = 0;

  public constructor(
    private readonly localFiles: ReadonlySet<string> = new Set(LOCAL_RECORDINGS),
    private readonly storage: AudioStorage | undefined = browserStorage()
  ) {
    this.muted = storage?.getItem(storageKey) === 'true';
  }

  public get isMuted(): boolean {
    return this.muted;
  }

  public get isUnlocked(): boolean {
    return this.unlocked && !this.unavailable;
  }

  public get isUnavailable(): boolean {
    return this.unavailable;
  }

  /** Call only from Start or another direct user gesture. */
  public async unlock(): Promise<boolean> {
    if (this.muted || this.unavailable) return false;
    try {
      const Constructor = globalThis.AudioContext;
      if (!Constructor) {
        this.unavailable = true;
        return false;
      }
      this.context ??= new Constructor();
      if (this.context.state === 'suspended') await this.context.resume();
      this.unlocked = this.context.state === 'running';
      return this.unlocked;
    } catch {
      this.unavailable = true;
      return false;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      this.storage?.setItem(storageKey, String(muted));
    } catch {
      // Persistence is optional, matching browser audio support.
    }
    if (muted) {
      this.stopLoops();
      this.currentWakeState = undefined;
    }
  }

  public async toggleMutedFromGesture(): Promise<boolean> {
    this.setMuted(!this.muted);
    if (!this.muted) await this.unlock();
    return this.muted;
  }

  public play(event: AudioEvent): SoundSource {
    const source = resolveSoundSource(catalog, oneShotSlots[event], this.localFiles);
    if (!this.isUnlocked || this.muted || source.kind === 'none') return source;
    if (this.activeOneShots >= TUNING.audio.maxConcurrentOneShots) return source;
    this.playSource(source, false);
    return source;
  }

  public setWakeState(state: WakeState): void {
    if (this.currentWakeState === state) return;
    this.currentWakeState = state;
    const wanted = new Set(wakeLayerPlan(state));
    for (const [slotId] of this.activeLoops) {
      if (!wanted.has(slotId)) this.stopLoop(slotId);
    }
    if (!this.isUnlocked || this.muted) return;
    for (const slotId of wanted) {
      const slot = catalog.sounds.find((candidate) => candidate.id === slotId);
      const source = resolveSoundSource(catalog, slotId, this.localFiles);
      if (slot?.loop && !this.activeLoops.has(slotId) && source.kind !== 'none') {
        this.playSource(source, true);
      } else if (!slot?.loop && source.kind !== 'none') {
        this.playSource(source, false);
      }
    }
  }

  public stopAll(): void {
    this.stopLoops();
  }

  private playPlaceholder(slotId: string, loop: boolean): void {
    const context = this.context;
    if (!context) return;
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      const duration = TUNING.audio.placeholderDurationMs / 1000;
      oscillator.type = slotId.includes('cry') || slotId.includes('thud') ? 'triangle' : 'sine';
      oscillator.frequency.setValueAtTime(frequencies[slotId] ?? 330, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(
        loop ? TUNING.audio.loopVolume : TUNING.audio.oneShotVolume,
        now + TUNING.audio.fadeMs / 1000
      );
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(now);
      if (loop) {
        this.activeLoops.set(slotId, () => {
          const stopAt = (this.context?.currentTime ?? now) + TUNING.audio.fadeMs / 1000;
          gain.gain.cancelScheduledValues(stopAt);
          gain.gain.linearRampToValueAtTime(0.0001, stopAt);
          oscillator.stop(stopAt);
        });
      } else {
        this.activeOneShots += 1;
        oscillator.addEventListener('ended', () => {
          this.activeOneShots = Math.max(0, this.activeOneShots - 1);
          oscillator.disconnect();
          gain.disconnect();
        });
        oscillator.stop(now + duration);
      }
    } catch {
      this.unavailable = true;
    }
  }

  private playSource(source: Exclude<SoundSource, { kind: 'none' }>, loop: boolean): void {
    if (source.kind === 'placeholder') {
      this.playPlaceholder(source.slotId, loop);
      return;
    }
    try {
      const clip = new Audio(source.path);
      clip.loop = loop;
      clip.volume = loop ? TUNING.audio.loopVolume : TUNING.audio.oneShotVolume;
      let released = false;
      const releaseOneShot = (): void => {
        if (loop || released) return;
        released = true;
        this.activeOneShots = Math.max(0, this.activeOneShots - 1);
      };
      const fallback = (): void => {
        clip.pause();
        releaseOneShot();
        if (loop) this.activeLoops.delete(source.slotId);
        this.playPlaceholder(source.slotId, loop);
      };
      clip.addEventListener('error', fallback, { once: true });
      if (loop) {
        this.activeLoops.set(source.slotId, () => {
          clip.pause();
          clip.currentTime = 0;
        });
      } else {
        this.activeOneShots += 1;
        clip.addEventListener('ended', releaseOneShot, { once: true });
      }
      void clip.play().catch(fallback);
    } catch {
      this.playPlaceholder(source.slotId, loop);
    }
  }

  private stopLoops(): void {
    for (const slotId of [...this.activeLoops.keys()]) this.stopLoop(slotId);
  }

  private stopLoop(slotId: string): void {
    const stop = this.activeLoops.get(slotId);
    if (!stop) return;
    try {
      stop();
    } catch {
      // Audio nodes may already be stopped by the platform.
    }
    this.activeLoops.delete(slotId);
  }
}

export const audioDirector = new AudioDirector();
