import { describe, expect, it } from 'vitest';
import { Controls } from '../../src/input/Controls';

function keyboard(type: 'keydown' | 'keyup', key: string): KeyboardEvent {
  return Object.assign(new Event(type), { key }) as KeyboardEvent;
}

function pointer(
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'lostpointercapture',
  pointerId: number,
  clientX: number,
  clientY = 100
): PointerEvent {
  return Object.assign(new Event(type), { pointerId, clientX, clientY }) as PointerEvent;
}

describe('Controls', () => {
  it('maps A/D/S/Space/W to the four scene-agnostic commands', () => {
    const target = new EventTarget();
    const controls = new Controls(target).subscribe();

    target.dispatchEvent(keyboard('keydown', 'a'));
    expect(controls.state).toMatchObject({ steer: -1, smooth: false, shush: false, peek: false });
    target.dispatchEvent(keyboard('keyup', 'a'));
    target.dispatchEvent(keyboard('keydown', 'd'));
    expect(controls.state.steer).toBe(1);
    target.dispatchEvent(keyboard('keydown', 's'));
    target.dispatchEvent(keyboard('keydown', ' '));
    target.dispatchEvent(keyboard('keydown', 'w'));
    expect(controls.state).toMatchObject({ steer: 1, smooth: true, shush: true, peek: true });
    expect(controls.consumeShush()).toBe(true);
    expect(controls.consumePeek()).toBe(true);

    target.dispatchEvent(keyboard('keyup', 'd'));
    target.dispatchEvent(keyboard('keyup', 's'));
    target.dispatchEvent(keyboard('keyup', ' '));
    target.dispatchEvent(keyboard('keyup', 'w'));
    expect(controls.state).toEqual({ steer: 0, smooth: false, shush: false, peek: false });
  });

  it('maps a left-surface drag to bounded steering and a right tap to one shush request', () => {
    const captures: number[] = [];
    const releases: number[] = [];
    const target = Object.assign(new EventTarget(), {
      setPointerCapture: (pointerId: number) => captures.push(pointerId),
      releasePointerCapture: (pointerId: number) => releases.push(pointerId),
      getBoundingClientRect: () => ({ left: 10, width: 500 }) as DOMRect
    });
    const controls = new Controls(target, { splitX: 195 }).subscribe();

    target.dispatchEvent(pointer('pointerdown', 4, 80));
    target.dispatchEvent(pointer('pointermove', 4, 20));
    expect(controls.state.steer).toBe(-1);
    target.dispatchEvent(pointer('pointermove', 4, 140));
    expect(controls.state).toMatchObject({ steer: 1, smooth: false, shush: false });
    target.dispatchEvent(pointer('pointerdown', 7, 480));
    expect(controls.state).toMatchObject({ steer: 1, smooth: false, shush: true });
    expect(controls.consumeShush()).toBe(true);
    expect(controls.consumeShush()).toBe(false);

    target.dispatchEvent(pointer('pointerup', 7, 480));
    expect(controls.state).toMatchObject({ steer: 1, smooth: false, shush: false });
    target.dispatchEvent(pointer('pointerup', 4, 140));
    expect(controls.state).toMatchObject({ steer: 0, smooth: true, shush: false });
    expect(captures).toEqual([4, 7]);
    expect(releases).toEqual([7, 4]);
  });

  it('slows after a drag lift and clears steering for cancellation and lost capture', () => {
    const target = new EventTarget();
    const controls = new Controls(target, { splitX: 195 }).subscribe();

    target.dispatchEvent(pointer('pointerdown', 1, 80));
    target.dispatchEvent(pointer('pointerup', 1, 80));
    expect(controls.state).toMatchObject({ steer: 0, smooth: true, shush: false });

    target.dispatchEvent(pointer('pointerdown', 2, 80));
    target.dispatchEvent(pointer('pointercancel', 2, 80));
    expect(controls.state).toMatchObject({ smooth: true, shush: false, steer: 0 });
    target.dispatchEvent(pointer('pointerdown', 3, 80));
    target.dispatchEvent(pointer('lostpointercapture', 3, 80));
    expect(controls.state).toMatchObject({ smooth: true, shush: false, steer: 0 });
  });

  it('keeps gesture state usable when synthetic pointer events cannot capture or release', () => {
    const target = Object.assign(new EventTarget(), {
      setPointerCapture: () => {
        throw new Error('No active pointer');
      },
      releasePointerCapture: () => {
        throw new Error('No active pointer');
      }
    });
    const controls = new Controls(target).subscribe();

    expect(() => target.dispatchEvent(pointer('pointerdown', 1, 80))).not.toThrow();
    target.dispatchEvent(pointer('pointermove', 1, 20));
    expect(controls.state.steer).toBe(-1);
    expect(() => target.dispatchEvent(pointer('pointercancel', 1, 20))).not.toThrow();
    expect(controls.state).toMatchObject({ steer: 0, smooth: true });
  });

  it('keeps a pram peek isolated from left drag and right shush zones', () => {
    const target = new EventTarget();
    const controls = new Controls(target, {
      splitX: 195,
      isPeekTarget: (clientX, clientY) => clientX === 80 && clientY === 100
    }).subscribe();

    target.dispatchEvent(pointer('pointerdown', 1, 80));
    expect(controls.state).toMatchObject({ steer: 0, shush: false, peek: true });
    expect(controls.consumePeek()).toBe(true);
    target.dispatchEvent(pointer('pointermove', 1, 20));
    expect(controls.state).toMatchObject({ steer: 0, shush: false, peek: false });
    target.dispatchEvent(pointer('pointerdown', 2, 300));
    expect(controls.state).toMatchObject({ steer: 0, shush: true, peek: false });
  });

  it('subscribes once and dispose removes every listener and clears state', () => {
    const target = new EventTarget();
    const controls = new Controls(target);
    expect(controls.state).toEqual({ steer: 0, smooth: false, shush: false, peek: false });

    controls.subscribe().subscribe();
    target.dispatchEvent(keyboard('keydown', 'a'));
    expect(controls.state.steer).toBe(-1);
    controls.dispose();
    expect(controls.state).toEqual({ steer: 0, smooth: false, shush: false, peek: false });
    target.dispatchEvent(keyboard('keydown', 'd'));
    expect(controls.state.steer).toBe(0);
  });
});
