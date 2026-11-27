// Keyboard + mouse (pointer lock) state for the first-person controls.
export type InputState = {
  /** x: strafe right (+) / left (-); z: forward (+) / back (-). */
  move: { x: number; z: number };
  sprint: boolean;
  /** yaw 0 looks toward +Z; positive yaw turns toward +X. */
  yaw: number;
  pitch: number;
  fireDown: boolean;
  pickup: boolean;
  recall: boolean;
};

const MOUSE_SENS = 0.002; // rad per pixel
const PITCH_LIMIT = 1.45;

export function createInput(canvas: HTMLCanvasElement): {
  state: InputState;
  locked(): boolean;
  onPointerLockLost(cb: () => void): void;
} {
  const state: InputState = { move: { x: 0, z: 0 }, sprint: false, yaw: 0, pitch: 0, fireDown: false, pickup: false, recall: false };
  const keys = new Set<string>();
  const lostCbs: (() => void)[] = [];
  const isLocked = () => document.pointerLockElement === canvas;

  const syncMove = () => {
    state.move.z = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    state.move.x = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    state.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    state.pickup = keys.has('KeyE');
    state.recall = keys.has('KeyR');
  };
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    syncMove();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    syncMove();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    syncMove();
    state.fireDown = false;
    // Alt+Tab can blur before pointerlockchange arrives: cancel a charging shot now.
    lostCbs.forEach((cb) => cb());
  });

  // Listen on the document: the start overlay covers the canvas, so clicks land on it.
  document.addEventListener('click', () => {
    if (!isLocked()) void canvas.requestPointerLock();
  });
  document.addEventListener('pointerlockchange', () => {
    if (!isLocked()) {
      state.fireDown = false;
      keys.clear();
      syncMove();
      lostCbs.forEach((cb) => cb());
    }
  });
  document.addEventListener('mousemove', (e) => {
    if (!isLocked()) return;
    state.yaw -= e.movementX * MOUSE_SENS;
    state.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, state.pitch - e.movementY * MOUSE_SENS));
  });
  canvas.addEventListener('mousedown', (e) => {
    if (isLocked() && e.button === 0) state.fireDown = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) state.fireDown = false;
  });

  return { state, locked: isLocked, onPointerLockLost: (cb) => lostCbs.push(cb) };
}
