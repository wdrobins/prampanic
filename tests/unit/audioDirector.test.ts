import { describe, expect, it } from 'vitest';
import sounds from '../../src/data/sounds.json';
import {
  feedbackPlanForAudioEvent,
  resolveSoundSource,
  wakeLayerPlan,
  type AudioEvent
} from '../../src/audio/AudioDirector';
import type { SoundCatalog } from '../../src/data/types';

const catalog = sounds as SoundCatalog;

describe('AudioDirector decisions', () => {
  it('prefers a checked-in local OGG recording before its MP3 alternate', () => {
    expect(
      resolveSoundSource(catalog, 'bill_shhh', new Set(['bill_shhh_2.mp3', 'bill_shhh_2.ogg']))
    ).toEqual({
      kind: 'recording',
      slotId: 'bill_shhh',
      path: '/audio/bill_shhh_2.ogg'
    });
  });

  it('uses the local placeholder recipe and then a deliberate no-op for unknown slots', () => {
    expect(resolveSoundSource(catalog, 'pothole_thud', new Set())).toMatchObject({
      kind: 'placeholder',
      slotId: 'pothole_thud',
      recipe: 'noise'
    });
    expect(resolveSoundSource(catalog, 'unknown_slot', new Set())).toEqual({
      kind: 'none',
      slotId: 'unknown_slot'
    });
  });

  it('maps each wake state to the bounded lullaby and Lulu layers', () => {
    expect(wakeLayerPlan('Sleeping')).toEqual(['music_lullaby', 'lulu_sleep_snore']);
    expect(wakeLayerPlan('Stirring')).toEqual(['music_lullaby', 'lulu_stir_sigh']);
    expect(wakeLayerPlan('Grunting')).toEqual(['music_lullaby', 'lulu_grunt']);
    expect(wakeLayerPlan('Awake')).toEqual(['music_lullaby', 'lulu_whimper']);
    expect(wakeLayerPlan('Crying')).toEqual(['music_lullaby_detuned', 'lulu_cry_wail']);
  });

  it('keeps visual feedback and haptics available when audio is muted or unavailable', () => {
    const events: AudioEvent[] = ['ui', 'shush', 'bump', 'hood', 'win', 'loss'];
    expect(events.map(feedbackPlanForAudioEvent)).toEqual([
      { visual: 'pulse', haptic: undefined },
      { visual: 'pulse', haptic: 20 },
      { visual: 'recoil', haptic: 30 },
      { visual: 'sparkle', haptic: 12 },
      { visual: 'celebrate', haptic: 18 },
      { visual: 'wake', haptic: [20, 35, 20] }
    ]);
  });
});
