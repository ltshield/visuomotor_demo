// @vitest-environment jsdom
/**
 * Raw movement (no OS pointer acceleration): asked for first, with fallbacks
 * to ordinary movement when the browser refuses it or the device delivers
 * nothing. Pointer Lock does not exist in the test DOM, so it is simulated.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PointerLockInput } from './pointerLock';

let lockedEl: Element | null = null;
let behaviour: 'accept' | 'refuse-raw' | 'legacy' = 'accept';
const calls: Array<unknown> = [];

function setLocked(el: Element | null) {
  lockedEl = el;
  document.dispatchEvent(new Event('pointerlockchange'));
}

beforeEach(() => {
  lockedEl = null;
  calls.length = 0;
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => lockedEl });
  document.exitPointerLock = vi.fn(() => setLocked(null));
  Element.prototype.requestPointerLock = function (this: Element, options?: { unadjustedMovement?: boolean }) {
    calls.push(options);
    if (behaviour === 'legacy') {
      setLocked(this);
      return undefined;
    }
    if (behaviour === 'refuse-raw' && options?.unadjustedMovement) {
      return Promise.reject(new DOMException('no raw', 'NotSupportedError'));
    }
    setLocked(this);
    return Promise.resolve();
  } as unknown as Element['requestPointerLock'];
});

let input: PointerLockInput;
afterEach(() => input?.dispose());

const flush = () => new Promise((r) => setTimeout(r, 0));

function move(x: number, y: number) {
  const e = new Event(input.source, { bubbles: true });
  Object.defineProperties(e, { movementX: { value: x }, movementY: { value: y } });
  document.body.dispatchEvent(e);
}

describe('raw mouse movement', () => {
  it('asks for raw movement first and reports it when the browser grants it', async () => {
    behaviour = 'accept';
    input = new PointerLockInput(document.body);
    input.setListener({});
    input.request();
    await flush();
    expect(calls).toEqual([{ unadjustedMovement: true }]);
    expect(input.rawMovement).toBe(true);
  });

  it('falls back to an ordinary lock, straight away, when raw movement is not supported', async () => {
    behaviour = 'refuse-raw';
    input = new PointerLockInput(document.body);
    const onLockError = vi.fn();
    input.setListener({ onLockError });
    input.request();
    await flush();
    expect(calls).toEqual([{ unadjustedMovement: true }, undefined]);
    expect(input.isLocked()).toBe(true);
    expect(input.rawMovement).toBe(false);
    expect(onLockError).not.toHaveBeenCalled();
  });

  it('treats a browser without the option (no promise) as ordinary movement', async () => {
    behaviour = 'legacy';
    input = new PointerLockInput(document.body);
    input.setListener({});
    input.request();
    await flush();
    expect(input.isLocked()).toBe(true);
    expect(input.rawMovement).toBe(false);
  });

  it('gives up raw movement when a raw lock delivered nothing and the participant clicks', async () => {
    behaviour = 'accept';
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(1000);
    input = new PointerLockInput(document.body);
    const onInterruption = vi.fn();
    const onButtonDown = vi.fn();
    input.setListener({ onInterruption, onButtonDown });
    input.request();
    await flush();
    expect(input.rawMovement).toBe(true);

    now.mockReturnValue(3000); // two silent seconds later
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(input.isLocked()).toBe(false);
    expect(onInterruption).toHaveBeenCalledWith('pointer-lock-lost', expect.any(Number));
    expect(onButtonDown).not.toHaveBeenCalled();

    // The Resume click captures the mouse the ordinary way.
    input.request();
    await flush();
    expect(calls[calls.length - 1]).toBeUndefined();
    expect(input.rawMovement).toBe(false);
    now.mockRestore();
  });

  it('keeps raw movement when it works, and a click is just a click', async () => {
    behaviour = 'accept';
    const now = vi.spyOn(performance, 'now');
    now.mockReturnValue(1000);
    input = new PointerLockInput(document.body);
    const onButtonDown = vi.fn();
    const onMove = vi.fn();
    input.setListener({ onButtonDown, onMove });
    input.request();
    await flush();
    move(5, -3);
    expect(onMove).toHaveBeenCalledTimes(1);
    now.mockReturnValue(3000);
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(onButtonDown).toHaveBeenCalledTimes(1);
    expect(input.isLocked()).toBe(true);
    expect(input.rawMovement).toBe(true);

    // After Esc, the next capture asks for raw movement again.
    setLocked(null);
    input.request();
    await flush();
    expect(calls[calls.length - 1]).toEqual({ unadjustedMovement: true });
    now.mockRestore();
  });

  it('does not trust raw movement again after a raw lock that ended without any movement', async () => {
    behaviour = 'accept';
    input = new PointerLockInput(document.body);
    input.setListener({});
    input.request();
    await flush();
    setLocked(null); // e.g. Esc pressed because the dot would not move
    input.request();
    await flush();
    expect(calls).toEqual([{ unadjustedMovement: true }, undefined]);
    expect(input.rawMovement).toBe(false);
  });
});
