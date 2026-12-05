// VELA REACH rules and state, with no drawing and no browser in it: the
// ship, the star system, surveying, harvesting, docking, flares, asteroids
// and the expedition log. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (sounds, announcements)
// without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns, except log entries.
import { BEACON, BELT, BODIES, FIELD, FLARE, RES, SHIP, SURVEY_SITES, UPGRADES } from './config.js';

export const EVENT_SURVEY = 1;
export const EVENT_HARVEST = 2;
export const EVENT_HIT = 4;
export const EVENT_FLARE_WARN = 8;
export const EVENT_FLARE_HIT = 16;
export const EVENT_DOCK = 32;
export const EVENT_WIN = 64;
export const EVENT_LOSE = 128;
export const EVENT_LOG = 256;
export const EVENT_FUEL_LOW = 512;

const SUN = { x: FIELD.width / 2, y: FIELD.height / 2 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const bodies = BODIES.map((def) => ({
    def,
    x: 0, y: 0,
    surveyed: false,
    harvestAcc: 0,
  }));
  const asteroids = [];
  for (let i = 0; i < BELT.count; i += 1) {
    const a = (i / BELT.count) * Math.PI * 2;
    asteroids.push({
      angle: a,
      orbit: BELT.orbit - 80 + random() * 160, // a band, not a single line: crossings usually miss
      r: BELT.minR + random() * (BELT.maxR - BELT.minR),
      spin: random() * Math.PI * 2,
      x: 0, y: 0,
    });
  }

  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 0, thrusting: 0 };
  const res = { fuel: RES.fuelMax, hull: RES.hullMax, he3: 0, titanium: 0, xeno: 0, data: 0 };
  const log = [];
  const state = {
    ship, res, bodies, asteroids, log,
    elapsed: 0, score: 0, won: false, lost: false, loseReason: '',
    docked: false, autopilot: null, detour: null, surveyTarget: null, surveyProgress: 0,
    harvesting: null, flarePhase: 'idle', flareTimer: FLARE.every, flareWarned: false,
    strandedTimer: 0, fuelWarned: false, harvestTick: 0,
    upgrades: { engine: 0, hull: 0, tank: 0 },
    fuelMax: RES.fuelMax, hullMax: RES.hullMax, maxSpeed: SHIP.maxSpeed,
    beacons: [],
  };

  const BEACON_TEXTS = [
    'a frozen escape pod, its occupant long gone — but the flight recorder survived.',
    'a drifting cargo container stamped with a pre-Expansion logo.',
  ];

  function bodyPos(body, elapsed) {
    const def = body.def;
    if (def.fixed) return { x: def.fixed[0], y: def.fixed[1] };
    if (def.kind === 'sun') return { x: SUN.x, y: SUN.y };
    const a = def.angle0 + (def.period > 0 ? (elapsed / def.period) * Math.PI * 2 : 0);
    return {
      x: SUN.x + Math.cos(a) * def.orbit,
      y: SUN.y + Math.sin(a) * def.orbit * def.ySquash,
    };
  }

  function updateBodies() {
    for (const body of bodies) {
      const p = bodyPos(body, state.elapsed);
      body.x = p.x;
      body.y = p.y;
    }
    for (const rock of asteroids) {
      const a = rock.angle + (state.elapsed / 900) * Math.PI * 2;
      rock.x = SUN.x + Math.cos(a) * rock.orbit;
      rock.y = SUN.y + Math.sin(a) * rock.orbit * BELT.ySquash;
    }
  }

  function addLog(text) {
    log.push({ t: state.elapsed, text });
    if (log.length > 40) log.shift();
    return EVENT_LOG;
  }

  function bodyById(id) {
    for (const body of bodies) if (body.def.id === id) return body;
    return null;
  }

  function nearestSurveyable() {
    let best = null;
    let bestD = Infinity;
    for (const body of bodies) {
      if (body.def.kind === 'sun' || body.def.kind === 'station') continue;
      const d = dist(ship.x, ship.y, body.x, body.y) - body.def.radius;
      if (d < bestD) { bestD = d; best = body; }
    }
    return { body: best, gap: bestD };
  }

  function reset() {
    ship.x = 1050;
    ship.y = 480 - 90;
    ship.vx = 0; ship.vy = 0; ship.angle = -Math.PI / 2; ship.invuln = 0; ship.thrusting = 0;
    res.fuel = RES.fuelMax; res.hull = RES.hullMax;
    res.he3 = 0; res.titanium = 0; res.xeno = 0; res.data = 0;
    for (const body of bodies) { body.surveyed = false; body.harvestAcc = 0; }
    log.length = 0;
    state.elapsed = 0; state.score = 0; state.won = false; state.lost = false; state.loseReason = '';
    state.docked = false; state.autopilot = null; state.detour = null; state.surveyTarget = null; state.surveyProgress = 0;
    state.harvesting = null; state.flarePhase = 'idle'; state.flareTimer = FLARE.every;
    state.flareWarned = false; state.strandedTimer = 0; state.fuelWarned = false; state.harvestTick = 0;
    state.upgrades = { engine: 0, hull: 0, tank: 0 };
    state.fuelMax = RES.fuelMax; state.hullMax = RES.hullMax; state.maxSpeed = SHIP.maxSpeed;
    // Distress beacons, placed away from the sun and from each other.
    state.beacons = [];
    for (let i = 0; i < BEACON.count; i += 1) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 60; tries += 1) {
        x = 300 + random() * (FIELD.width - 600);
        y = 300 + random() * (FIELD.height - 600);
        if (dist(x, y, SUN.x, SUN.y) < 700) continue;
        if (dist(x, y, 1050, 480) < 300) continue;
        if (state.beacons.some((b) => dist(x, y, b.x, b.y) < 500)) continue;
        break;
      }
      state.beacons.push({ x, y, done: false, text: BEACON_TEXTS[i % BEACON_TEXTS.length] });
    }
    updateBodies();
    addLog(`Expedition launched from Kestrel Anchorage. Survey all ${SURVEY_SITES.length} sites and bring home ${RES.he3Goal} He-3.`);
    addLog('Distress beacons detected somewhere in the Reach — worth a detour.');
  }

  /** Buy a ship refit at the Anchorage while docked. Returns true if installed. */
  function applyUpgrade(kind) {
    const def = UPGRADES[kind];
    if (!def || !state.docked || state.won || state.lost) return false;
    const level = state.upgrades[kind];
    if (level >= def.max) return false;
    for (const k of Object.keys(def.cost)) if (res[k] < def.cost[k]) return false;
    for (const k of Object.keys(def.cost)) res[k] -= def.cost[k];
    state.upgrades[kind] = level + 1;
    if (kind === 'engine') state.maxSpeed = SHIP.maxSpeed + 45 * state.upgrades.engine;
    if (kind === 'hull') {
      state.hullMax = RES.hullMax + 25 * state.upgrades.hull;
      res.hull = Math.min(state.hullMax, res.hull + 25);
    }
    if (kind === 'tank') {
      state.fuelMax = RES.fuelMax + 25 * state.upgrades.tank;
      res.fuel = Math.min(state.fuelMax, res.fuel + 25);
    }
    addLog(`${def.name} installed (Mk ${level + 1}). ${def.desc}.`);
    return true;
  }

  /** Upgrade rows for the HUD: cost, level and whether the ship can afford one now. */
  function upgradeInfo() {
    return Object.keys(UPGRADES).map((kind) => {
      const def = UPGRADES[kind];
      const level = state.upgrades[kind];
      const affordable = state.docked && level < def.max
        && Object.keys(def.cost).every((k) => res[k] >= def.cost[k]);
      return { kind, name: def.name, desc: def.desc, cost: def.cost, level, max: def.max, affordable };
    });
  }

  /** Thrust vector (-1..1 each axis) that flies the ship to a point and stops there. */
  function autopilotThrust(tx, ty) {
    const dx = tx - ship.x;
    const dy = ty - ship.y;
    const d = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (d < 24 && speed < 12) return { ux: 0, uy: 0, arrived: true };
    const want = Math.min(state.maxSpeed, 60 + d * 0.9);
    const wvx = (dx / (d || 1)) * want;
    const wvy = (dy / (d || 1)) * want;
    const ux = Math.max(-1, Math.min(1, (wvx - ship.vx) / 90));
    const uy = Math.max(-1, Math.min(1, (wvy - ship.vy) / 90));
    return { ux, uy, arrived: false };
  }

  function applyYield(target, dt) {
    const y = target.def.yield;
    if (!y) return false;
    let got = false;
    for (const key of Object.keys(y)) {
      // Plain float accumulation: flooring every step traps the value
      // (0.7 + 0.1 floors back to 0.7 in binary floating point).
      const before = res[key];
      res[key] += y[key] * dt;
      if (res[key] !== before) got = true;
    }
    return got;
  }

  function scoreNow() {
    const surveyed = bodies.filter((b) => b.surveyed).length;
    let s = res.data * 10 + Math.floor(res.he3) * 2 + Math.floor(res.titanium) + Math.floor(res.xeno) * 3 + surveyed * 100;
    if (state.won) s += 500 + Math.max(0, Math.floor(600 - state.elapsed));
    return s;
  }

  /**
   * One fixed step. `ctl` carries the pilot's wishes for this step:
   * ux/uy thrust (-1..1), brake, survey (pressed this step), harvest
   * (held), and setTarget (a body id to autopilot to, or '' to clear).
   * With `harmless` set (the title backdrop) nothing can hurt the ship.
   */
  function step(dt, ctl, harmless) {
    let events = 0;
    if (state.won || state.lost) return events;
    state.elapsed += dt;

    if (ctl.setTarget !== undefined && ctl.setTarget !== null) {
      state.autopilot = ctl.setTarget === '' ? null : ctl.setTarget;
      if (state.autopilot === null) state.detour = null;
    }

    // --- steering: keys, or the autopilot when it has a destination ---
    let ux = ctl.ux || 0;
    let uy = ctl.uy || 0;
    if (state.autopilot && ux === 0 && uy === 0 && !ctl.brake) {
      const target = bodyById(state.autopilot);
      if (target) {
        // Hold off at a standoff from the body's edge, never inside it.
        const dx = ship.x - target.x;
        const dy = ship.y - target.y;
        const d = Math.hypot(dx, dy) || 1;
        const stand = target.def.radius + 55;
        const aimX = target.x + (dx / d) * stand;
        const aimY = target.y + (dy / d) * stand;
        // Sun avoidance: never fly a straight chord through the star.
        // If the direct leg passes within 230 of the sun, swing around it
        // on a 280 circle until the angles line up, then dive in.
        const DETOUR_R = state.flarePhase === 'idle' ? 280 : 580;
        const CLEAR = state.flarePhase === 'idle' ? 230 : 560;
        const segX = aimX - ship.x;
        const segY = aimY - ship.y;
        const segLen2 = segX * segX + segY * segY;
        const t = segLen2 > 0 ? Math.max(0, Math.min(1, ((SUN.x - ship.x) * segX + (SUN.y - ship.y) * segY) / segLen2)) : 0;
        const closest = Math.hypot(ship.x + segX * t - SUN.x, ship.y + segY * t - SUN.y);
        const shipSunD = Math.hypot(ship.x - SUN.x, ship.y - SUN.y);
        if (!state.detour && (closest < CLEAR || shipSunD < DETOUR_R)) {
          const shipA = Math.atan2(ship.y - SUN.y, ship.x - SUN.x);
          const aimA = Math.atan2(aimY - SUN.y, aimX - SUN.x);
          let diff = aimA - shipA;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) > 0.05) state.detour = { dir: diff > 0 ? 1 : -1 };
        }
        let ap;
        if (state.detour) {
          const shipA = Math.atan2(ship.y - SUN.y, ship.x - SUN.x);
          const aimA = Math.atan2(aimY - SUN.y, aimX - SUN.x);
          let diff = aimA - shipA;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) < 0.12) {
            state.detour = null;
            ap = autopilotThrust(aimX, aimY);
          } else {
            const wa = shipA + state.detour.dir * 0.3;
            ap = autopilotThrust(SUN.x + Math.cos(wa) * DETOUR_R, SUN.y + Math.sin(wa) * DETOUR_R);
          }
        } else {
          ap = autopilotThrust(aimX, aimY);
        }
        ux = ap.ux; uy = ap.uy;
        if (ap.arrived && !state.detour) state.autopilot = null;
      } else state.autopilot = null;
    }
    const mag = Math.hypot(ux, uy);
    if (mag > 1) { ux /= mag; uy /= mag; }
    if (ctl.brake) {
      const sp = Math.hypot(ship.vx, ship.vy);
      if (sp > 0) {
        const cut = Math.min(sp, SHIP.brake * dt);
        ship.vx -= (ship.vx / sp) * cut;
        ship.vy -= (ship.vy / sp) * cut;
      }
      ux = 0; uy = 0;
    }
    if (mag > 0.05 && res.fuel > 0) {
      ship.vx += ux * SHIP.accel * dt;
      ship.vy += uy * SHIP.accel * dt;
      ship.angle = Math.atan2(uy, ux);
      ship.thrusting = mag;
      res.fuel = Math.max(0, res.fuel - SHIP.fuelBurn * mag * dt);
    } else {
      ship.thrusting = 0;
    }
    const dragK = Math.exp(-SHIP.drag * dt);
    ship.vx *= dragK;
    ship.vy *= dragK;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > state.maxSpeed) {
      ship.vx *= state.maxSpeed / speed;
      ship.vy *= state.maxSpeed / speed;
    }
    ship.x = Math.max(20, Math.min(FIELD.width - 20, ship.x + ship.vx * dt));
    ship.y = Math.max(20, Math.min(FIELD.height - 20, ship.y + ship.vy * dt));
    if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);

    updateBodies();

    // --- fuel warnings and stranding ---
    if (!harmless) {
      if (res.fuel < 20 && !state.fuelWarned) {
        state.fuelWarned = true;
        events |= addLog('Warning: fuel below 20. Return to Kestrel Anchorage to refuel.');
        events |= EVENT_FUEL_LOW;
      }
      if (res.fuel >= 25) state.fuelWarned = false;
      if (res.fuel <= 0 && !state.docked) {
        state.strandedTimer += dt;
        if (state.strandedTimer > 8) {
          state.lost = true;
          state.loseReason = 'Stranded — out of fuel, adrift in the dark.';
          events |= addLog('Fuel exhausted. The Kestrel drifts, silent.');
          events |= EVENT_LOSE;
        }
      } else state.strandedTimer = 0;
    }

    // --- solar flares ---
    if (!harmless) {
      state.flareTimer -= dt;
      if (state.flarePhase === 'idle' && state.flareTimer <= 0) {
        state.flarePhase = 'warn';
        state.flareTimer = FLARE.warn;
        events |= addLog('Solar flare building on Vela Prime — keep clear of the star.');
        events |= EVENT_FLARE_WARN;
      } else if (state.flarePhase === 'warn' && state.flareTimer <= 0) {
        state.flarePhase = 'active';
        state.flareTimer = FLARE.duration;
      } else if (state.flarePhase === 'active') {
        if (dist(ship.x, ship.y, SUN.x, SUN.y) < FLARE.radius) {
          res.hull = Math.max(0, res.hull - FLARE.dps * dt);
          if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) events |= EVENT_FLARE_HIT;
          if (res.hull <= 0) {
            state.lost = true;
            state.loseReason = 'Burned out — caught in a solar flare.';
            events |= addLog('The flare caught the Kestrel. Hull failure.');
            events |= EVENT_LOSE;
          }
        }
        if (state.flareTimer <= 0) {
          state.flarePhase = 'idle';
          state.flareTimer = FLARE.every;
        }
      }
    }

    // --- docking at the Anchorage: refuel, repair, and the win check ---
    const station = bodyById('anchorage');
    const dockD = dist(ship.x, ship.y, station.x, station.y);
    const wasDocked = state.docked;
    state.docked = dockD < RES.dockRange + station.def.radius;
    if (state.docked && !wasDocked) {
      events |= addLog('Docked at Kestrel Anchorage.');
      events |= EVENT_DOCK;
    }
    if (state.docked) {
      if (res.fuel < state.fuelMax) res.fuel = Math.min(state.fuelMax, res.fuel + RES.refuelRate * dt);
      if (res.hull < state.hullMax && res.titanium >= 1) {
        const fix = Math.min(RES.repairRate * dt, state.hullMax - res.hull, res.titanium / RES.repairTitaniumPerHull);
        res.hull += fix;
        res.titanium = Math.max(0, res.titanium - fix * RES.repairTitaniumPerHull);
      }
      const surveyed = bodies.filter((b) => SURVEY_SITES.includes(b.def.id) && b.surveyed).length;
      if (!state.won && surveyed === SURVEY_SITES.length && res.he3 >= RES.he3Goal) {
        state.won = true;
        state.score = scoreNow();
        events |= addLog(`Expedition complete — ${surveyed} sites surveyed, ${Math.floor(res.he3)} He-3 delivered.`);
        events |= EVENT_WIN;
      }
    }

    // --- distress beacons: fly within range to recover one ---
    for (const b of state.beacons) {
      if (!b.done && dist(ship.x, ship.y, b.x, b.y) < BEACON.range) {
        b.done = true;
        res.data += BEACON.rewardData;
        events |= addLog(`Distress beacon recovered: ${b.text} (+${BEACON.rewardData} Data)`);
      }
    }

    // --- surveying: hold position in range for RES.surveySeconds ---
    const near = nearestSurveyable();
    if (ctl.survey && near.body && !near.body.surveyed && near.gap < 90) {
      state.surveyTarget = near.body;
      state.surveyProgress = 0;
    }
    if (state.surveyTarget) {
      const t = state.surveyTarget;
      const gap = dist(ship.x, ship.y, t.x, t.y) - t.def.radius;
      if (gap > 130 || t.surveyed) {
        state.surveyTarget = null;
        state.surveyProgress = 0;
      } else {
        state.surveyProgress += dt / RES.surveySeconds;
        if (state.surveyProgress >= 1) {
          t.surveyed = true;
          res.data += RES.surveyData;
          res.titanium += 8; // recovered materials fund hull repairs back home
          state.surveyTarget = null;
          state.surveyProgress = 0;
          events |= addLog(`${t.def.name} surveyed: ${t.def.survey}`);
          events |= EVENT_SURVEY;
        }
      }
    }

    // --- harvesting: hold F (or the HARVEST button) near a body or a rock ---
    state.harvesting = null;
    if (ctl.harvest && !state.won && !state.lost) {
      let target = null;
      if (near.body && near.gap < 70 && near.body.def.yield) target = near.body;
      if (!target) {
        let bestRock = null;
        let bestD = 70;
        for (const rock of asteroids) {
          const d = dist(ship.x, ship.y, rock.x, rock.y) - rock.r;
          if (d < bestD) { bestD = d; bestRock = rock; }
        }
        if (bestRock) {
          res.titanium += BELT.titanium * dt;
          state.harvesting = { kind: 'rock', x: bestRock.x, y: bestRock.y };
          events |= EVENT_HARVEST;
        }
      }
      if (target) {
        if (applyYield(target, dt)) events |= EVENT_HARVEST;
        state.harvesting = { kind: 'body', x: target.x, y: target.y };
      }
    }

    // --- asteroid collisions ---
    if (!harmless && ship.invuln === 0) {
      for (const rock of asteroids) {
        const d = dist(ship.x, ship.y, rock.x, rock.y);
        if (d < rock.r + SHIP.radius) {
          res.hull = Math.max(0, res.hull - 8);
          ship.invuln = 2;
          const push = 140 / (d || 1);
          ship.vx += (ship.x - rock.x) * push;
          ship.vy += (ship.y - rock.y) * push;
          events |= addLog('Hull breach — asteroid strike. Hull down to ' + Math.floor(res.hull) + '.');
          events |= EVENT_HIT;
          if (res.hull <= 0) {
            state.lost = true;
            state.loseReason = 'Hull destroyed in the asteroid belt.';
            events |= addLog('The Kestrel broke apart in the belt.');
            events |= EVENT_LOSE;
          }
          break;
        }
      }
    }

    // --- sun collision (flying into the star) ---
    if (!harmless) {
      const sunD = dist(ship.x, ship.y, SUN.x, SUN.y);
      if (sunD < 150 + SHIP.radius) {
        res.hull = Math.max(0, res.hull - 40 * dt);
        if (res.hull <= 0) {
          state.lost = true;
          state.loseReason = 'Flew into Vela Prime.';
          events |= addLog('The Kestrel fell into the star.');
          events |= EVENT_LOSE;
        }
      }
    }

    state.score = scoreNow();
    return events;
  }

  reset();
  return { state, reset, step, bodyById, nearestSurveyable, autopilotThrust, applyUpgrade, upgradeInfo, SUN };
}
