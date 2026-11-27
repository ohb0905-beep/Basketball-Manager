// @vitest-environment jsdom
import { createInput } from '../src/input/input';

function setup() {
  const canvas = document.createElement('canvas');
  const overlay = document.createElement('div'); // e.g. the "click to start" screen covering the canvas
  document.body.append(canvas, overlay);
  const requestPointerLock = vi.fn();
  canvas.requestPointerLock = requestPointerLock as unknown as typeof canvas.requestPointerLock;
  const input = createInput(canvas);
  return { canvas, overlay, input, requestPointerLock };
}

test('a click on an overlay covering the canvas still starts pointer lock', () => {
  const { overlay, requestPointerLock } = setup();
  overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(requestPointerLock).toHaveBeenCalledTimes(1);
});

test('losing window focus fires the lock-lost callbacks (cancels a charging shot)', () => {
  const { input } = setup();
  const lost = vi.fn();
  input.onPointerLockLost(lost);
  window.dispatchEvent(new Event('blur'));
  expect(lost).toHaveBeenCalledTimes(1);
  expect(input.state.fireDown).toBe(false);
});
