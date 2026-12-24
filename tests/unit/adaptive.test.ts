import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/config/tuning';
import {
  createAdaptiveLevelState,
  deserializeAdaptiveLevelState,
  effectiveOptionalHazardDensity,
  effectiveTelegraph,
  filterAdaptiveHazards,
  loadAdaptiveLevelState,
  resetAdaptiveLevelState,
  saveAdaptiveLevelState,
  serializeAdaptiveLevelState,
  transitionAdaptiveLevelState,
  type AdaptiveLevelState
} from '../../src/systems/adaptive';

describe('bounded local adaptive difficulty', () => {
  it('only eases when each failure threshold is newly crossed and caps at two steps', () => {
    let state = createAdaptiveLevelState();
    for (let failure = 0; failure < TUNING.adaptive.failsBeforeEase - 1; failure += 1) {
      state = transitionAdaptiveLevelState(state, { outcome: 'loss' });
    }
    expect(state.easingStep).toBe(0);

    state = transitionAdaptiveLevelState(state, { outcome: 'loss' });
    expect(state).toMatchObject({ consecutiveFails: 3, easingStep: 1, lastOutcome: 'loss' });
    state = transitionAdaptiveLevelState(state, { outcome: 'loss' });
    expect(state.easingStep).toBe(1);

    for (let failure = 0; failure < TUNING.adaptive.failsBeforeEase; failure += 1) {
      state = transitionAdaptiveLevelState(state, { outcome: 'loss' });
    }
    expect(state.easingStep).toBe(TUNING.adaptive.maxEaseSteps);

    for (let failure = 0; failure < TUNING.adaptive.failsBeforeEase * 3; failure += 1) {
      state = transitionAdaptiveLevelState(state, { outcome: 'loss' });
    }
    expect(state.easingStep).toBe(TUNING.adaptive.maxEaseSteps);
  });

  it('recovers one bounded step after perfect wins and resets perfect streaks after a non-perfect win', () => {
    let state: AdaptiveLevelState = { ...createAdaptiveLevelState(), easingStep: 2 };
    state = transitionAdaptiveLevelState(state, { outcome: 'win', perfect: true });
    expect(state).toMatchObject({ consecutiveFails: 0, consecutivePerfectRuns: 1, easingStep: 2 });
    state = transitionAdaptiveLevelState(state, { outcome: 'win', perfect: true });
    expect(state).toMatchObject({ consecutivePerfectRuns: 0, easingStep: 1, lastOutcome: 'win' });
    state = transitionAdaptiveLevelState(
      { ...state, consecutivePerfectRuns: 1 },
      { outcome: 'win', perfect: false }
    );
    expect(state).toMatchObject({ consecutiveFails: 0, consecutivePerfectRuns: 0, easingStep: 1 });
  });

  it('keeps required hazards, deterministically filters optional hazards, and only improves telegraphs', () => {
    const hazards = [
      { id: 'required-a' },
      { id: 'optional-a', optional: true },
      { id: 'required-b' },
      { id: 'optional-b', optional: true },
      { id: 'optional-c', optional: true },
      { id: 'optional-d', optional: true }
    ];
    const eased: AdaptiveLevelState = { ...createAdaptiveLevelState(), easingStep: 2 };

    expect(
      filterAdaptiveHazards(hazards, createAdaptiveLevelState()).map((hazard) => hazard.id)
    ).toEqual(hazards.map((hazard) => hazard.id));
    expect(filterAdaptiveHazards(hazards, eased).map((hazard) => hazard.id)).toEqual([
      'required-a',
      'optional-a',
      'required-b',
      'optional-b'
    ]);
    expect(effectiveOptionalHazardDensity(eased)).toBeLessThan(
      TUNING.adaptive.baseOptionalHazardDensity
    );
    expect(effectiveTelegraph(eased).leadPx).toBeGreaterThan(
      effectiveTelegraph(createAdaptiveLevelState()).leadPx
    );
    expect(effectiveTelegraph(eased).contrast).toBeGreaterThan(
      effectiveTelegraph(createAdaptiveLevelState()).contrast
    );
  });

  it('serializes only local state and resets deterministically for migration, revision changes, and explicit reset', () => {
    const state: AdaptiveLevelState = {
      consecutiveFails: 3,
      consecutivePerfectRuns: 0,
      easingStep: 1,
      lastOutcome: 'loss'
    };
    const serialized = serializeAdaptiveLevelState('c1-first-walk', 1, state);
    expect(deserializeAdaptiveLevelState(serialized, 'c1-first-walk', 1)).toEqual(state);
    expect(deserializeAdaptiveLevelState(serialized, 'c1-first-walk', 2)).toEqual(
      createAdaptiveLevelState()
    );
    expect(deserializeAdaptiveLevelState('{bad json', 'c1-first-walk', 1)).toEqual(
      createAdaptiveLevelState()
    );

    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key)
    };
    saveAdaptiveLevelState(storage, 'c1-first-walk', 1, state);
    expect(loadAdaptiveLevelState(storage, 'c1-first-walk', 1)).toEqual(state);
    expect(resetAdaptiveLevelState(storage, 'c1-first-walk')).toEqual(createAdaptiveLevelState());
    expect(loadAdaptiveLevelState(storage, 'c1-first-walk', 1)).toEqual(createAdaptiveLevelState());
  });
});
