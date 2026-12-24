import { TUNING } from '../config/tuning';

export type AdaptiveOutcome = { outcome: 'loss' } | { outcome: 'win'; perfect: boolean };

export type AdaptiveLevelState = {
  consecutiveFails: number;
  consecutivePerfectRuns: number;
  easingStep: 0 | 1 | 2;
  lastOutcome?: 'win' | 'loss';
};

export type AdaptiveStoredLevelState = {
  version: number;
  levelId: string;
  levelRevision: number;
  state: AdaptiveLevelState;
};

export type AdaptiveStorage = Pick<Storage, 'getItem' | 'removeItem' | 'setItem'>;

export const createAdaptiveLevelState = (): AdaptiveLevelState => ({
  consecutiveFails: 0,
  consecutivePerfectRuns: 0,
  easingStep: 0
});

export const transitionAdaptiveLevelState = (
  state: AdaptiveLevelState,
  outcome: AdaptiveOutcome
): AdaptiveLevelState => {
  if (outcome.outcome === 'loss') {
    const consecutiveFails = state.consecutiveFails + 1;
    const nextStep = Math.min(
      TUNING.adaptive.maxEaseSteps,
      Math.floor(consecutiveFails / TUNING.adaptive.failsBeforeEase)
    ) as AdaptiveLevelState['easingStep'];
    return {
      consecutiveFails,
      consecutivePerfectRuns: 0,
      easingStep: Math.max(state.easingStep, nextStep) as AdaptiveLevelState['easingStep'],
      lastOutcome: 'loss'
    };
  }

  if (!outcome.perfect) {
    return {
      ...state,
      consecutiveFails: 0,
      consecutivePerfectRuns: 0,
      lastOutcome: 'win'
    };
  }

  const consecutivePerfectRuns = state.consecutivePerfectRuns + 1;
  if (consecutivePerfectRuns < TUNING.adaptive.perfectRunsBeforeRaise) {
    return {
      ...state,
      consecutiveFails: 0,
      consecutivePerfectRuns,
      lastOutcome: 'win'
    };
  }

  return {
    consecutiveFails: 0,
    consecutivePerfectRuns: 0,
    easingStep: Math.max(0, state.easingStep - 1) as AdaptiveLevelState['easingStep'],
    lastOutcome: 'win'
  };
};

export const effectiveOptionalHazardDensity = (state: AdaptiveLevelState): number =>
  clamp(
    TUNING.adaptive.baseOptionalHazardDensity * (1 - state.easingStep * TUNING.adaptive.easeStep),
    TUNING.adaptive.minOptionalHazardDensity,
    TUNING.adaptive.baseOptionalHazardDensity
  );

export const effectiveTelegraph = (
  state: AdaptiveLevelState
): { leadPx: number; contrast: number } => ({
  leadPx:
    TUNING.adaptive.baseTelegraphLeadPx + state.easingStep * TUNING.adaptive.telegraphLeadPxPerStep,
  contrast:
    TUNING.adaptive.baseTelegraphContrast +
    state.easingStep * TUNING.adaptive.telegraphContrastPerStep
});

/** Required hazards always render. Optional entries are kept in stable data order. */
export const filterAdaptiveHazards = <Hazard extends { optional?: boolean }>(
  hazards: readonly Hazard[],
  state: AdaptiveLevelState
): Hazard[] => {
  const optional = hazards.filter((hazard) => hazard.optional);
  const keptOptionalCount = Math.round(optional.length * effectiveOptionalHazardDensity(state));
  let optionalIndex = 0;
  return hazards.filter((hazard) => {
    if (!hazard.optional) return true;
    const included = optionalIndex < keptOptionalCount;
    optionalIndex += 1;
    return included;
  });
};

export const adaptiveStorageKey = (levelId: string): string =>
  `${TUNING.adaptive.storagePrefix}:${levelId}`;

export const serializeAdaptiveLevelState = (
  levelId: string,
  levelRevision: number,
  state: AdaptiveLevelState
): string =>
  JSON.stringify({
    version: TUNING.adaptive.persistenceVersion,
    levelId,
    levelRevision,
    state
  } satisfies AdaptiveStoredLevelState);

export const deserializeAdaptiveLevelState = (
  serialized: string | null,
  levelId: string,
  levelRevision: number
): AdaptiveLevelState => {
  if (!serialized) return createAdaptiveLevelState();
  try {
    const parsed = JSON.parse(serialized) as Partial<AdaptiveStoredLevelState>;
    if (
      parsed.version !== TUNING.adaptive.persistenceVersion ||
      parsed.levelId !== levelId ||
      parsed.levelRevision !== levelRevision ||
      !isAdaptiveLevelState(parsed.state)
    ) {
      return createAdaptiveLevelState();
    }
    return parsed.state;
  } catch {
    return createAdaptiveLevelState();
  }
};

export const loadAdaptiveLevelState = (
  storage: Pick<AdaptiveStorage, 'getItem'> | undefined,
  levelId: string,
  levelRevision: number
): AdaptiveLevelState =>
  deserializeAdaptiveLevelState(
    storage?.getItem(adaptiveStorageKey(levelId)) ?? null,
    levelId,
    levelRevision
  );

export const saveAdaptiveLevelState = (
  storage: Pick<AdaptiveStorage, 'setItem'> | undefined,
  levelId: string,
  levelRevision: number,
  state: AdaptiveLevelState
): void => {
  storage?.setItem(
    adaptiveStorageKey(levelId),
    serializeAdaptiveLevelState(levelId, levelRevision, state)
  );
};

/** Explicit difficulty reset. A level-data revision mismatch also loads this base state. */
export const resetAdaptiveLevelState = (
  storage: Pick<AdaptiveStorage, 'removeItem'> | undefined,
  levelId: string
): AdaptiveLevelState => {
  storage?.removeItem(adaptiveStorageKey(levelId));
  return createAdaptiveLevelState();
};

const isAdaptiveLevelState = (value: unknown): value is AdaptiveLevelState => {
  if (typeof value !== 'object' || value === null) return false;
  const state = value as Partial<AdaptiveLevelState>;
  return (
    typeof state.consecutiveFails === 'number' &&
    Number.isInteger(state.consecutiveFails) &&
    state.consecutiveFails >= 0 &&
    typeof state.consecutivePerfectRuns === 'number' &&
    Number.isInteger(state.consecutivePerfectRuns) &&
    state.consecutivePerfectRuns >= 0 &&
    (state.easingStep === 0 || state.easingStep === 1 || state.easingStep === 2) &&
    (state.lastOutcome === undefined || state.lastOutcome === 'win' || state.lastOutcome === 'loss')
  );
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
