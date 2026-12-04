// Keyboard and pointer input. Held keys give a thrust vector; one-shot
// presses (survey, pause, mute, confirm) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never
// counted twice. Pointer clicks are reported with their position in screen
// pixels; the caller turns them into world coordinates.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SURVEY = 4;
export const ACTION_MUTE = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SURVEY = new Set(['KeyE']);
const MUTE = new Set(['KeyM']);
const BRAKE = new Set(['Space']);
const HARVEST = new Set(['KeyF']);

export function createInput(target) {
  const held = { left: false, right: false, up: false, down: false, brake: false, harvest: false };
  let actions = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (BRAKE.has(event.code)) held.brake = true;
    else if (HARVEST.has(event.code)) held.harvest = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (SURVEY.has(event.code)) { if (!event.repeat) actions |= ACTION_SURVEY; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (BRAKE.has(event.code)) held.brake = false;
    else if (HARVEST.has(event.code)) held.harvest = false;
  });
  window.addEventListener('blur', () => {
    held.left = held.right = held.up = held.down = held.brake = held.harvest = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });

  return {
    /** Thrust vector from held keys, each axis -1..1. */
    thrust() {
      return {
        ux: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        uy: (held.down ? 1 : 0) - (held.up ? 1 : 0),
      };
    },
    brake() { return held.brake; },
    harvestHeld() { return held.harvest; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last pointer click in canvas pixels, or null; consumed on read. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
  };
}
