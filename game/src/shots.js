// The screenshot scenes behind ?shot=start|play|survey|end. Each one
// plays the real rules forward from a fresh world, steered by the same
// autopilot the player gets from clicking a body, so every frame is what a
// real game looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Fly to a body (autopilot) until the ship holds off at its standoff. */
function flyTo(world, bodyId, maxSeconds) {
  const limit = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    world.step(STEP, { setTarget: bodyId }, false);
    if (world.state.autopilot === null && world.state.surveyTarget === null) {
      const body = world.bodyById(bodyId);
      const d = Math.hypot(world.state.ship.x - body.x, world.state.ship.y - body.y);
      if (d < body.def.radius + 90) return true;
    }
    if (world.state.won || world.state.lost) return false;
  }
  return false;
}

/** Fly to a body and complete its survey. */
function surveyAt(world, bodyId, maxSeconds) {
  const body = world.bodyById(bodyId);
  const limit = Math.floor(maxSeconds / STEP);
  let pressed = false;
  for (let i = 0; i < limit; i += 1) {
    const gap = Math.hypot(world.state.ship.x - body.x, world.state.ship.y - body.y) - body.def.radius;
    const survey = !pressed && gap < 90 && !body.surveyed;
    if (survey) pressed = true;
    world.step(STEP, { setTarget: bodyId, survey }, false);
    if (body.surveyed) return true;
    if (world.state.won || world.state.lost) return false;
  }
  return body.surveyed;
}

/** Fly to a body and harvest there for up to `seconds` (or until `done`). */
function harvestFor(world, bodyId, seconds, done) {
  const limit = Math.floor(seconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    world.step(STEP, { setTarget: bodyId, harvest: true }, false);
    if (done && done(world.state)) return true;
    if (world.state.won || world.state.lost) return false;
  }
  return true;
}

/** Dock at the Anchorage until refuelled (and repaired). */
function refuel(world, maxSeconds) {
  const limit = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    world.step(STEP, { setTarget: 'anchorage' }, false);
    if (world.state.docked && world.state.res.fuel > 95) return true;
    if (world.state.won || world.state.lost) return false;
  }
  return world.state.res.fuel > 80;
}

/** Fly toward a body for `seconds` without needing to arrive (mid-flight frame). */
function flyToward(world, bodyId, seconds) {
  const limit = Math.floor(seconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    world.step(STEP, { setTarget: bodyId }, false);
    if (world.state.won || world.state.lost) return;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: title over the whole system. play: mid-expedition, two surveys
 * done and He-3 in the hold, flying for the outer system. survey:
 * mid-survey at Aurelia, ring half full. end: the full expedition tour,
 * won and docked at home.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'survey' && name !== 'end') {
    for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, {}, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'survey') {
    // Fly to Aurelia and freeze the frame mid-survey: the scan ring half
    // full, the log showing the approach, the SCAN button live.
    flyTo(world, 'aurelia', 90);
    const body = world.bodyById('aurelia');
    let pressed = false;
    for (let i = 0; i < 30 / STEP; i += 1) {
      const gap = Math.hypot(world.state.ship.x - body.x, world.state.ship.y - body.y) - body.def.radius;
      const survey = !pressed && gap < 90 && !body.surveyed;
      if (survey) pressed = true;
      world.step(STEP, { setTarget: 'aurelia', survey }, false);
      if (world.state.surveyProgress > 0.5 || body.surveyed) break;
      if (world.state.won || world.state.lost) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    const tour = ['cinder', 'zephyria', 'thalassa', 'myrrh', 'ferrum', 'glacies', 'aurelia', 'halcyon', 'meridian', 'whisper'];
    for (const id of tour) {
      if (world.state.res.fuel < 30) refuel(world, 30);
      surveyAt(world, id, 90);
      if (id === 'zephyria') harvestFor(world, 'zephyria', 30, (s) => s.res.he3 >= 135);
      if (id === 'glacies') harvestFor(world, 'glacies', 18, (s) => s.res.he3 >= 158);
      if (id === 'zephyria') refuel(world, 30);
      if (world.state.won || world.state.lost) break;
    }
    if (!world.state.won && !world.state.lost) {
      if (world.state.res.fuel < 30) refuel(world, 30);
      flyTo(world, 'anchorage', 90);
      refuel(world, 30);
    }
    return { screen: world.state.won ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score, won: world.state.won, reason: world.state.loseReason };
  }
  // play: a lively mid-game frame.
  surveyAt(world, 'zephyria', 90);
  harvestFor(world, 'zephyria', 14, (s) => s.res.he3 >= 60);
  surveyAt(world, 'thalassa', 90);
  flyToward(world, 'aurelia', 8);
  return { screen: SCREEN_PLAY, best: world.state.score };
}
