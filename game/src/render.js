// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 view shows a window of the 3200x2000 star map through a
// camera that follows the ship (or, on the title screen, frames the whole
// map). The HUD panels are DOM (hud.js); everything in space is canvas.
import { BELT, FIELD, FONT, PALETTE, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const NEBULAE = [
  { x: 500, y: 400, r: 520, color: '124, 58, 237' },
  { x: 2700, y: 1500, r: 620, color: '13, 148, 136' },
  { x: 1500, y: 1700, r: 480, color: '190, 24, 93' },
  { x: 2600, y: 300, r: 420, color: '217, 119, 6' },
];

const YIELD_TAG = { he3: 'He-3', titanium: 'Titanium', xenocrystal: 'Xenocrystal', data: 'Data' };

export function createRenderer(canvas, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: FIELD.width / 2, y: FIELD.height / 2, zoom: 0.36, mode: 'map' };

  // Fixed starfield, seeded so every visit paints the same sky.
  const stars = [];
  for (let i = 0; i < 260; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 0.5 + random() * 1.4, a: 0.35 + random() * 0.65, p: random() < 0.3 ? 0.4 : 1 });
  }
  const rocks = [];
  for (let i = 0; i < BELT.count; i += 1) {
    const verts = [];
    const n = 7;
    for (let v = 0; v < n; v += 1) verts.push(0.75 + random() * 0.5);
    rocks.push(verts);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function setCamera(state) {
    if (camera.mode === 'map') {
      camera.zoom = Math.min(VIEW.width / FIELD.width, VIEW.height / FIELD.height);
      camera.x = FIELD.width / 2;
      camera.y = FIELD.height / 2;
    } else {
      camera.zoom = 1;
      const s = state.ship;
      const hw = VIEW.width / 2;
      const hh = VIEW.height / 2;
      camera.x = Math.max(hw, Math.min(FIELD.width - hw, s.x));
      camera.y = Math.max(hh, Math.min(FIELD.height - hh, s.y));
    }
  }

  /** Screen pixels (canvas CSS pixels) to world coordinates. */
  function screenToWorld(px, py) {
    const vx = (px - view.x / (window.devicePixelRatio || 1)) / view.scale;
    const vy = (py - view.y / (window.devicePixelRatio || 1)) / view.scale;
    return {
      x: camera.x + (vx - VIEW.width / 2) / camera.zoom,
      y: camera.y + (vy - VIEW.height / 2) / camera.zoom,
    };
  }

  function applyView() {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.setTransform(
      view.scale * camera.zoom, 0, 0, view.scale * camera.zoom,
      view.x + view.scale * (VIEW.width / 2 - camera.x * camera.zoom),
      view.y + view.scale * (VIEW.height / 2 - camera.y * camera.zoom),
    );
  }

  function drawSky(state) {
    context.fillStyle = '#04060d';
    context.fillRect(camera.x - VIEW.width / 2 / camera.zoom - 10, camera.y - VIEW.height / 2 / camera.zoom - 10, VIEW.width / camera.zoom + 20, VIEW.height / camera.zoom + 20);
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const n of NEBULAE) {
      const g = context.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      g.addColorStop(0, `rgba(${n.color}, 0.20)`);
      g.addColorStop(1, `rgba(${n.color}, 0)`);
      context.fillStyle = g;
      context.beginPath();
      context.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    for (const s of stars) {
      const sx = camera.x + (s.x - camera.x) * s.p;
      const sy = camera.y + (s.y - camera.y) * s.p;
      context.globalAlpha = s.a;
      context.fillStyle = '#dbeafe';
      context.beginPath();
      context.arc(sx, sy, s.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawOrbits(state) {
    context.strokeStyle = 'rgba(125, 211, 252, 0.14)';
    context.lineWidth = 1 / camera.zoom;
    for (const body of state.bodies) {
      const def = body.def;
      if (def.orbit > 0 && def.period > 0) {
        context.beginPath();
        context.ellipse(FIELD.width / 2, FIELD.height / 2, def.orbit, def.orbit * def.ySquash, 0, 0, Math.PI * 2);
        context.stroke();
      }
    }
    context.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    context.beginPath();
    context.ellipse(FIELD.width / 2, FIELD.height / 2, BELT.orbit, BELT.orbit * BELT.ySquash, 0, 0, Math.PI * 2);
    context.stroke();
  }

  function drawSun(state) {
    const sun = state.bodies[0];
    const flare = state.flarePhase !== 'idle';
    const pulse = flare ? 1 + 0.12 * Math.sin(state.elapsed * 9) : 1;
    const g = context.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sun.def.radius * 2.6 * pulse);
    g.addColorStop(0, flare ? 'rgba(255, 90, 60, 0.85)' : 'rgba(255, 179, 71, 0.8)');
    g.addColorStop(0.4, 'rgba(255, 94, 58, 0.25)');
    g.addColorStop(1, 'rgba(255, 94, 58, 0)');
    context.fillStyle = g;
    context.beginPath();
    context.arc(sun.x, sun.y, sun.def.radius * 2.6 * pulse, 0, Math.PI * 2);
    context.fill();
    const core = context.createRadialGradient(sun.x - 30, sun.y - 30, 10, sun.x, sun.y, sun.def.radius);
    core.addColorStop(0, '#fff7cc');
    core.addColorStop(0.55, '#ffb347');
    core.addColorStop(1, '#ff5e3a');
    context.fillStyle = core;
    context.beginPath();
    context.arc(sun.x, sun.y, sun.def.radius, 0, Math.PI * 2);
    context.fill();
    text('Vela Prime', sun.x, sun.y + sun.def.radius + 26, 15, PALETTE.muted, 'center');
  }

  function drawBody(state, body) {
    const def = body.def;
    if (def.kind === 'sun') return;
    const { x, y } = body;
    if (def.kind === 'station') {
      context.save();
      context.translate(x, y);
      context.rotate(state.elapsed * 0.4);
      context.strokeStyle = '#7dd3fc';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(0, 0, def.radius, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(0, 0, def.radius * 0.55, 0, Math.PI * 2);
      context.stroke();
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        context.beginPath();
        context.moveTo(Math.cos(a) * def.radius * 0.55, Math.sin(a) * def.radius * 0.55);
        context.lineTo(Math.cos(a) * def.radius, Math.sin(a) * def.radius);
        context.stroke();
      }
      context.restore();
      context.fillStyle = '#e0f2fe';
      context.beginPath();
      context.arc(x, y, 6, 0, Math.PI * 2);
      context.fill();
    } else if (def.kind === 'derelict') {
      context.save();
      context.translate(x, y);
      context.rotate(0.5);
      context.fillStyle = '#78716c';
      context.fillRect(-26, -8, 52, 16);
      context.fillStyle = '#a8a29e';
      context.fillRect(-14, -13, 20, 10);
      context.fillStyle = body.surveyed ? '#4ade80' : '#fbbf24';
      context.beginPath();
      context.arc(18, 0, 3.5, 0, Math.PI * 2);
      context.fill();
      context.restore();
    } else if (def.kind === 'anomaly') {
      const pulse = 1 + 0.18 * Math.sin(state.elapsed * 2.4);
      const g = context.createRadialGradient(x, y, 0, x, y, def.radius * 2.2 * pulse);
      g.addColorStop(0, 'rgba(240, 171, 252, 0.5)');
      g.addColorStop(1, 'rgba(240, 171, 252, 0)');
      context.fillStyle = g;
      context.beginPath();
      context.arc(x, y, def.radius * 2.2 * pulse, 0, Math.PI * 2);
      context.fill();
      context.save();
      context.translate(x, y);
      context.rotate(state.elapsed * 0.8);
      context.strokeStyle = '#f0abfc';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(0, -def.radius * 0.8);
      context.lineTo(def.radius * 0.8, 0);
      context.lineTo(0, def.radius * 0.8);
      context.lineTo(-def.radius * 0.8, 0);
      context.closePath();
      context.stroke();
      context.restore();
    } else {
      // Planet: lit from the sun, atmosphere rim, optional ring.
      const sunDx = FIELD.width / 2 - x;
      const sunDy = FIELD.height / 2 - y;
      const sunD = Math.hypot(sunDx, sunDy) || 1;
      const lx = x + (sunDx / sunD) * def.radius * 0.35;
      const ly = y + (sunDy / sunD) * def.radius * 0.35;
      if (def.ring) {
        context.save();
        context.translate(x, y);
        context.rotate(-0.35);
        context.strokeStyle = 'rgba(216, 180, 254, 0.55)';
        context.lineWidth = 7;
        context.beginPath();
        context.ellipse(0, 0, def.radius * 1.9, def.radius * 0.5, 0, 0, Math.PI * 2);
        context.stroke();
        context.restore();
      }
      const g = context.createRadialGradient(lx, ly, def.radius * 0.1, x, y, def.radius);
      g.addColorStop(0, def.color);
      g.addColorStop(0.7, def.color);
      g.addColorStop(1, def.color2);
      context.fillStyle = g;
      context.beginPath();
      context.arc(x, y, def.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = def.color;
      context.globalAlpha = 0.5;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, def.radius + 1.5, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    // Label + yield tag + surveyed tick.
    const labelY = y + def.radius + 22;
    text(def.name, x, labelY, 15, PALETTE.text, 'center');
    if (def.yield) {
      const tags = Object.keys(def.yield).map((k) => YIELD_TAG[k]).join(' · ');
      text(tags, x, labelY + 17, 12, PALETTE.muted, 'center');
    }
    if (body.surveyed) {
      context.fillStyle = '#4ade80';
      context.beginPath();
      context.arc(x + def.radius * 0.7, y - def.radius * 0.7, 10, 0, Math.PI * 2);
      context.fill();
      text('✓', x + def.radius * 0.7, y - def.radius * 0.7 + 4.5, 13, '#052e16', 'center');
    }
  }

  function drawAsteroids(state) {
    context.fillStyle = '#78716c';
    for (let i = 0; i < state.asteroids.length; i += 1) {
      const rock = state.asteroids[i];
      const verts = rocks[i];
      context.beginPath();
      for (let v = 0; v < verts.length; v += 1) {
        const a = (v / verts.length) * Math.PI * 2 + rock.spin;
        const px = rock.x + Math.cos(a) * rock.r * verts[v];
        const py = rock.y + Math.sin(a) * rock.r * verts[v];
        if (v === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
    }
  }

  function drawShip(state) {
    const s = state.ship;
    if (s.invuln > 0 && Math.floor(s.invuln * 10) % 2 === 0) return; // blink after a hit
    context.save();
    context.translate(s.x, s.y);
    context.rotate(s.angle);
    if (s.thrusting > 0.05) {
      const len = 20 + 14 * s.thrusting + Math.random() * 8;
      const g = context.createLinearGradient(-14, 0, -14 - len, 0);
      g.addColorStop(0, 'rgba(255, 200, 80, 0.95)');
      g.addColorStop(1, 'rgba(255, 90, 40, 0)');
      context.fillStyle = g;
      context.beginPath();
      context.moveTo(-12, -5);
      context.lineTo(-14 - len, 0);
      context.lineTo(-12, 5);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#e8f1ff';
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-12, -11);
    context.lineTo(-7, 0);
    context.lineTo(-12, 11);
    context.closePath();
    context.fill();
    context.fillStyle = '#38bdf8';
    context.beginPath();
    context.arc(6, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Survey progress ring.
    if (state.surveyTarget) {
      context.strokeStyle = '#4ade80';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(s.x, s.y, 30, -Math.PI / 2, -Math.PI / 2 + state.surveyProgress * Math.PI * 2);
      context.stroke();
      text('SURVEYING…', s.x, s.y - 42, 13, '#4ade80', 'center');
    }
    // Harvest beam.
    if (state.harvesting) {
      context.strokeStyle = 'rgba(251, 191, 36, 0.8)';
      context.lineWidth = 2;
      context.setLineDash([6, 6]);
      context.beginPath();
      context.moveTo(s.x, s.y);
      context.lineTo(state.harvesting.x, state.harvesting.y);
      context.stroke();
      context.setLineDash([]);
    }
    // Autopilot path.
    if (state.autopilot) {
      const target = state.bodies.find((b) => b.def.id === state.autopilot);
      if (target) {
        context.strokeStyle = 'rgba(125, 211, 252, 0.7)';
        context.lineWidth = 2;
        context.setLineDash([10, 8]);
        context.beginPath();
        context.moveTo(s.x, s.y);
        context.lineTo(target.x, target.y);
        context.stroke();
        context.setLineDash([]);
        context.strokeStyle = '#7dd3fc';
        context.beginPath();
        context.arc(target.x, target.y, target.def.radius + 14, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawMinimap(state) {
    const mw = 208;
    const mh = 130;
    const mx = 16;
    const my = VIEW.height - mh - 16;
    const sx = mw / FIELD.width;
    const sy = mh / FIELD.height;
    context.save();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = 'rgba(5, 10, 24, 0.78)';
    context.strokeStyle = 'rgba(125, 211, 252, 0.4)';
    context.lineWidth = 1;
    context.beginPath();
    context.rect(mx, my, mw, mh);
    context.fill();
    context.stroke();
    for (const body of state.bodies) {
      context.fillStyle = body.def.color;
      context.beginPath();
      context.arc(mx + body.x * sx, my + body.y * sy, body.def.kind === 'sun' ? 5 : 3, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(mx + state.ship.x * sx, my + state.ship.y * sy, 3.5, 0, Math.PI * 2);
    context.fill();
    // Viewport rectangle.
    const vw = (VIEW.width / camera.zoom) * sx;
    const vh = (VIEW.height / camera.zoom) * sy;
    const vx = mx + (camera.x - VIEW.width / 2 / camera.zoom) * sx;
    const vy = my + (camera.y - VIEW.height / 2 / camera.zoom) * sy;
    context.strokeStyle = 'rgba(232, 241, 255, 0.65)';
    context.strokeRect(vx, vy, vw, vh);
    context.fillStyle = PALETTE.muted;
    context.font = `11px ${FONT}`;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.fillText('VELA REACH — SYSTEM MAP', mx, my - 6);
    context.restore();
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineH = 30;
    const height = 150 + lines.length * lineH + 64;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.save();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.beginPath();
    context.rect(x, y, width, height);
    context.fill();
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 72, 44, accent || PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 128 + i * lineH, 20, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 30, 20, PALETTE.gold, 'center');
    context.restore();
  }

  /** Paint one frame: space, then the screen's panel or the minimap. */
  function draw(state, screen, best, over) {
    setCamera(state);
    applyView();
    drawSky(state);
    drawOrbits(state);
    drawSun(state);
    drawAsteroids(state);
    for (const body of state.bodies) drawBody(state, body);
    drawShip(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawMinimap(state);
    if (state.flarePhase !== 'idle' && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      context.save();
      context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      const msg = state.flarePhase === 'warn' ? '⚠ SOLAR FLARE INCOMING — KEEP CLEAR OF VELA PRIME' : '☀ SOLAR FLARE ACTIVE';
      text(msg, VIEW.width / 2, 34, 18, '#fca5a5', 'center');
      context.restore();
    }
    if (screen === SCREEN_TITLE) {
      const surveyed = 0;
      void surveyed;
      drawPanel(
        'VELA REACH',
        [
          'Pilot the ISV Kestrel across a living star system.',
          'Survey all 8 sites, harvest 150 He-3, and bring it home.',
          'WASD / arrows to fly · Space to brake · E to survey · F to harvest',
          'Click a planet to autopilot there · P to pause · M to mute',
          best > 0 ? `Best expedition score: ${best}` : 'A new expedition awaits.',
        ],
        'Press Enter or click to launch',
      );
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The Reach will wait for you.'], 'Press P or Enter to resume');
    } else if (screen === SCREEN_OVER) {
      if (over && over.won) {
        drawPanel(
          'EXPEDITION COMPLETE',
          [
            `All 8 sites surveyed · ${Math.floor(state.res.he3)} He-3 delivered home`,
            `Data ${Math.floor(state.res.data)} · Titanium ${Math.floor(state.res.titanium)} · Xenocrystal ${Math.floor(state.res.xeno)}`,
            `Score ${state.score}   ·   Best ${Math.max(best, state.score)}`,
            'The Anchorage lights welcome the Kestrel home.',
          ],
          'Press Enter to fly again',
          PALETTE.green,
        );
      } else {
        drawPanel(
          'EXPEDITION LOST',
          [
            (over && over.reason) || 'The Kestrel is gone.',
            `Score ${state.score}   ·   Best ${Math.max(best, state.score)}`,
            'The Reach keeps its secrets — for now.',
          ],
          'Press Enter to try again',
          PALETTE.red,
        );
      }
    }
  }

  return {
    draw,
    screenToWorld,
    setMode(mode) { camera.mode = mode; },
    get mode() { return camera.mode; },
  };
}
