// Keyboard and pointer input for Sunset Strikers. Held keys give a movement vector, a sprint
// flag and a shoot button (held to charge, released to fire); one-shot presses (confirm, pause,
// pass, tackle) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_TACKLE = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const SHOOT = new Set(['Space', 'KeyK']);
const PASS = new Set(['KeyJ', 'KeyX']);
const TACKLE = new Set(['KeyL', 'KeyC']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;

  window.addEventListener('keydown', (event) => {
    if (SHOOT.has(event.code)) {
      shootHeld = true;
      if (!event.repeat) actions |= ACTION_CONFIRM; // Space also starts a match from the menus
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (TACKLE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_TACKLE;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code) || SPRINT.has(event.code)) {
      held.add(event.code);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (SHOOT.has(event.code)) shootHeld = false;
    else held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    shootHeld = false;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  const anyHeld = (set) => [...set].some((code) => held.has(code));

  return {
    /** The movement vector, each axis -1, 0 or 1 (the world normalises diagonals). */
    vector() {
      return {
        x: (anyHeld(RIGHT) ? 1 : 0) - (anyHeld(LEFT) ? 1 : 0),
        y: (anyHeld(DOWN) ? 1 : 0) - (anyHeld(UP) ? 1 : 0),
      };
    },
    sprint() {
      return anyHeld(SPRINT);
    },
    shootHeld() {
      return shootHeld;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
