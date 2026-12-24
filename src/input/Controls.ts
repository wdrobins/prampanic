export type SteerDirection = -1 | 0 | 1;

export type ControlState = {
  steer: SteerDirection;
  smooth: boolean;
  shush: boolean;
  peek: boolean;
};

export type ControlsOptions = {
  /** Static horizontal boundary for non-DOM targets and unit tests. */
  splitX?: number;
  /** A pram tap is isolated from the route gesture zones. */
  isPeekTarget?: (clientX: number, clientY: number) => boolean;
};

type PointerLikeEvent = Event & { pointerId: number; clientX: number; clientY: number };
type KeyLikeEvent = Event & { key: string };
type LeftPointer = { startX: number; direction: SteerDirection };
type PointerCaptureTarget = EventTarget & {
  setPointerCapture?: (pointerId: number) => void;
  releasePointerCapture?: (pointerId: number) => void;
  getBoundingClientRect?: () => DOMRect;
};

const INITIAL_STATE: ControlState = { steer: 0, smooth: false, shush: false, peek: false };

/**
 * Scene-agnostic keyboard and pointer commands for the shared movement verbs.
 * The gameplay surface is the sole raw-pointer target; DOM controls never
 * translate pointer input into synthetic keyboard events.
 */
export class Controls {
  public state: ControlState = { ...INITIAL_STATE };

  private readonly splitX: number;
  private readonly isPeekTarget?: (clientX: number, clientY: number) => boolean;
  private subscribed = false;
  private hasLiftedLeftDrag = false;
  private shushRequested = false;
  private peekRequested = false;
  private readonly keys = new Set<string>();
  private readonly leftPointers = new Map<number, LeftPointer>();
  private readonly rightPointers = new Set<number>();

  public constructor(
    private readonly target: EventTarget,
    options: ControlsOptions = {}
  ) {
    this.splitX = options.splitX ?? 195;
    this.isPeekTarget = options.isPeekTarget;
  }

  public subscribe(): this {
    if (this.subscribed) return this;
    this.subscribed = true;
    this.target.addEventListener('keydown', this.onKeyDown);
    this.target.addEventListener('keyup', this.onKeyUp);
    this.target.addEventListener('pointerdown', this.onPointerDown);
    this.target.addEventListener('pointermove', this.onPointerMove);
    this.target.addEventListener('pointerup', this.onPointerEnd);
    this.target.addEventListener('pointercancel', this.onPointerEnd);
    this.target.addEventListener('lostpointercapture', this.onPointerEnd);
    return this;
  }

  public dispose(): void {
    if (this.subscribed) {
      this.target.removeEventListener('keydown', this.onKeyDown);
      this.target.removeEventListener('keyup', this.onKeyUp);
      this.target.removeEventListener('pointerdown', this.onPointerDown);
      this.target.removeEventListener('pointermove', this.onPointerMove);
      this.target.removeEventListener('pointerup', this.onPointerEnd);
      this.target.removeEventListener('pointercancel', this.onPointerEnd);
      this.target.removeEventListener('lostpointercapture', this.onPointerEnd);
    }
    this.subscribed = false;
    this.hasLiftedLeftDrag = false;
    this.shushRequested = false;
    this.peekRequested = false;
    this.keys.clear();
    this.leftPointers.clear();
    this.rightPointers.clear();
    this.updateState();
  }

  /** Consume the one-tap right-zone action without turning it into a hold. */
  public consumeShush(): boolean {
    const requested = this.shushRequested;
    this.shushRequested = false;
    this.updateState();
    return requested;
  }

  /** Consume an isolated tap on the pram. */
  public consumePeek(): boolean {
    const requested = this.peekRequested;
    this.peekRequested = false;
    this.updateState();
    return requested;
  }

  private readonly onKeyDown = (event: Event): void => {
    const key = normaliseKey((event as KeyLikeEvent).key);
    if (key) {
      this.keys.add(key);
      if (key === 'space') this.shushRequested = true;
      if (key === 'w') this.peekRequested = true;
    }
    this.updateState();
  };

  private readonly onKeyUp = (event: Event): void => {
    const key = normaliseKey((event as KeyLikeEvent).key);
    if (key) this.keys.delete(key);
    this.updateState();
  };

  private readonly onPointerDown = (event: Event): void => {
    event.preventDefault();
    const pointer = event as PointerLikeEvent;
    const target = this.target as PointerCaptureTarget;
    try {
      target.setPointerCapture?.(pointer.pointerId);
    } catch {
      // Synthetic events have no active browser pointer to capture.
    }
    if (this.isPeekTarget?.(pointer.clientX, pointer.clientY)) {
      this.peekRequested = true;
    } else if (pointer.clientX < this.pointerSplitX()) {
      this.leftPointers.set(pointer.pointerId, { startX: pointer.clientX, direction: 0 });
      this.hasLiftedLeftDrag = false;
    } else {
      this.rightPointers.add(pointer.pointerId);
      this.shushRequested = true;
    }
    this.updateState();
  };

  private readonly onPointerMove = (event: Event): void => {
    event.preventDefault();
    const pointer = event as PointerLikeEvent;
    const trackedPointer = this.leftPointers.get(pointer.pointerId);
    if (!trackedPointer) return;
    const delta = pointer.clientX - trackedPointer.startX;
    trackedPointer.direction = delta === 0 ? 0 : delta < 0 ? -1 : 1;
    this.updateState();
  };

  private readonly onPointerEnd = (event: Event): void => {
    event.preventDefault();
    const pointerId = (event as PointerLikeEvent).pointerId;
    const leftPointerEnded = this.leftPointers.delete(pointerId);
    if (leftPointerEnded) this.hasLiftedLeftDrag = true;
    this.rightPointers.delete(pointerId);
    try {
      (this.target as PointerCaptureTarget).releasePointerCapture?.(pointerId);
    } catch {
      // Synthetic events have no active browser pointer to release.
    }
    this.updateState();
  };

  private updateState(): void {
    const keyboardSteer = this.keys.has('a') ? -1 : this.keys.has('d') ? 1 : 0;
    const touchSteer = this.touchSteer();
    this.state = {
      steer: keyboardSteer || touchSteer,
      smooth: this.keys.has('s') || (this.hasLiftedLeftDrag && this.leftPointers.size === 0),
      shush: this.keys.has('space') || this.shushRequested,
      peek: this.keys.has('w') || this.peekRequested
    };
  }

  private touchSteer(): SteerDirection {
    const directions = [...this.leftPointers.values()].map((pointer) => pointer.direction);
    return directions.find((direction) => direction !== 0) ?? 0;
  }

  private pointerSplitX(): number {
    const bounds = (this.target as PointerCaptureTarget).getBoundingClientRect?.();
    return bounds && bounds.width > 0 ? bounds.left + bounds.width * 0.6 : this.splitX;
  }
}

function normaliseKey(key: string): 'a' | 'd' | 's' | 'space' | 'w' | undefined {
  const lower = key.toLowerCase();
  if (lower === ' ' || lower === 'spacebar' || lower === 'space') return 'space';
  return lower === 'a' || lower === 'd' || lower === 's' || lower === 'w' ? lower : undefined;
}
