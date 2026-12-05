// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over. Clicking a body autopilots the ship
// to it; keys always override the autopilot.
//
// ?seed=N fixes the star system. ?shot=start|play|survey|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DOCK, EVENT_FLARE_WARN, EVENT_HARVEST, EVENT_HIT, EVENT_LOSE, EVENT_SURVEY, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SURVEY, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed ^ 0x9e3779b9));
const hud = createHud();
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** What the HUD's context actions show: the surveyable body in range, the harvestable thing in range. */
function nearInfo(state) {
  const near = world.nearestSurveyable();
  const survey = near.body && !near.body.surveyed && near.gap < 90 ? near.body : null;
  let harvest = null;
  if (near.body && near.body.def.yield && near.gap < 70) harvest = near.body.def.name;
  if (!harvest) {
    for (const rock of state.asteroids) {
      const d = Math.hypot(state.ship.x - rock.x, state.ship.y - rock.y) - rock.r;
      if (d < 70) { harvest = 'Asteroid'; break; }
    }
  }
  return { survey, harvest, docked: state.docked, upgrades: world.upgradeInfo() };
}

function runShot(name) {
  const scene = stageShot(name, world);
  renderer.setMode(name === 'start' ? 'map' : 'follow');
  hud.update(world.state, scene.screen, nearInfo(world.state));
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { won: !!scene.won, reason: world.state.loseReason });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let targetId = null;
  let surveyPressed = false;
  let buttonHarvest = false;
  let harvestSoundAt = 0;

  hud.bindActions({
    onSurvey() { surveyPressed = true; audio.unlock(); },
    onHarvestDown() { buttonHarvest = true; audio.unlock(); },
    onHarvestUp() { buttonHarvest = false; },
    onUpgrade(kind) { if (world.applyUpgrade(kind)) audio.dock(); },
  });

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    targetId = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    renderer.setMode('follow');
    announce('Playing. Survey all 10 sites, harvest 150 Helium-3, and bring it home.');
  }

  function endGame(won) {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won ? `Expedition complete. Score ${world.state.score}.` : `Expedition lost. Score ${world.state.score}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_SURVEY) audio.survey();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_FLARE_WARN) audio.flareWarn();
    if (events & EVENT_DOCK) audio.dock();
    if (events & EVENT_HARVEST && performance.now() - harvestSoundAt > 500) {
      harvestSoundAt = performance.now();
      audio.harvest();
    }
    if (events & EVENT_WIN) { audio.win(); endGame(true); }
    if (events & EVENT_LOSE) { audio.lose(); endGame(false); }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_SURVEY) surveyPressed = true;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) { startGame(); return; }
    if (screen !== SCREEN_PLAY) return;
    const w = renderer.screenToWorld(click.x, click.y);
    let hit = null;
    let hitD = Infinity;
    for (const body of world.state.bodies) {
      const d = Math.hypot(w.x - body.x, w.y - body.y);
      if (d < body.def.radius + 30 && d < hitD) { hitD = d; hit = body; }
    }
    if (hit && hit.def.kind !== 'sun') {
      targetId = hit.def.id;
      announce(`Autopilot set: ${hit.def.name}.`);
    } else targetId = null;
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, {}, true);
      return;
    }
    const thrust = input.thrust();
    if (thrust.ux !== 0 || thrust.uy !== 0 || input.brake()) targetId = null;
    const survey = surveyPressed;
    surveyPressed = false;
    const events = world.step(STEP, {
      ux: thrust.ux,
      uy: thrust.uy,
      brake: input.brake(),
      survey,
      harvest: input.harvestHeld() || buttonHarvest,
      setTarget: targetId === null ? '' : targetId,
    }, false);
    handleEvents(events);
    audio.setThrust(world.state.ship.thrusting);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      audio.setThrust(0);
    }
    renderer.draw(world.state, screen, best, { won: world.state.won, reason: world.state.loseReason });
    hud.update(world.state, screen, nearInfo(world.state));
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  renderer.setMode('map');
  announce('Vela Reach. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
