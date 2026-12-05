// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 view shows a window of the 3200x2000 star map through a
// camera that follows the ship (or, on the title screen, frames the whole
// map). The HUD panels are DOM (hud.js); everything in space is canvas.
import { BELT, FIELD, FLARE, FONT, PALETTE, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const NEBULAE = [
  { x: 500, y: 400, r: 520, color: '124, 58, 237' },
  { x: 2700, y: 1500, r: 620, color: '13, 148, 136' },
  { x: 1500, y: 1700, r: 480, color: '190, 24, 93' },
  { x: 2600, y: 300, r: 420, color: '217, 119, 6' },
  { x: 900, y: 1500, r: 560, color: '56, 189, 248' },
  { x: 2100, y: 900, r: 460, color: '244, 114, 182' },
];

// Deterministic per-body decoration: the same id always paints the same
// craters, bands, clouds and cracks, so screenshots are reproducible.
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const YIELD_TAG = { he3: 'He-3', titanium: 'Titanium', xenocrystal: 'Xenocrystal', data: 'Data' };

export function createRenderer(canvas, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: FIELD.width / 2, y: FIELD.height / 2, zoom: 0.36, mode: 'map' };

  // Fixed starfield, seeded so every visit paints the same sky.
  const stars = [];
  for (let i = 0; i < 260; i += 1) {
    stars.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 0.5 + random() * 1.4, a: 0.35 + random() * 0.65, p: random() < 0.3 ? 0.4 : 1, bright: random() < 0.05 });
  }
  // Distant galaxies: faint tilted ellipses far behind the starfield.
  const galaxies = [];
  for (let i = 0; i < 6; i += 1) {
    galaxies.push({ x: random() * FIELD.width, y: random() * FIELD.height, rx: 26 + random() * 30, ry: 8 + random() * 8, a: random() * Math.PI, alpha: 0.10 + random() * 0.10 });
  }
  const rocks = [];
  for (let i = 0; i < BELT.count; i += 1) {
    const verts = [];
    const n = 7;
    for (let v = 0; v < n; v += 1) verts.push(0.75 + random() * 0.5);
    rocks.push(verts);
  }
  // Surface decoration per body, computed once and cached.
  const detailCache = new Map();
  function bodyDetail(def) {
    if (detailCache.has(def.id)) return detailCache.get(def.id);
    const rng = mulberry(hashSeed(def.id));
    const d = { craters: [], bands: [], clouds: [], cracks: [] };
    for (let i = 0; i < 9; i += 1) {
      const a = rng() * Math.PI * 2;
      const rr = rng() * def.radius * 0.62;
      d.craters.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, r: 2 + rng() * 4.5 });
    }
    for (let i = 0; i < 6; i += 1) {
      d.bands.push({ y: -def.radius * 0.8 + (i / 5) * def.radius * 1.6, h: 3 + rng() * 7, light: rng() < 0.5 });
    }
    for (let i = 0; i < 8; i += 1) {
      const a = rng() * Math.PI * 2;
      const rr = rng() * def.radius * 0.6;
      d.clouds.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, rx: 9 + rng() * 14, ry: 3.5 + rng() * 4.5, a: 0.10 + rng() * 0.12 });
    }
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + rng() * 0.5;
      d.cracks.push({ a, len: def.radius * (0.35 + rng() * 0.4) });
    }
    detailCache.set(def.id, d);
    return d;
  }
  // Engine trail: the last few ship positions, fading behind it.
  const trail = [];
  function pushTrail(x, y) {
    const last = trail[trail.length - 1];
    if (last && Math.hypot(x - last.x, y - last.y) > 300) trail.length = 0;
    if (!last || Math.hypot(x - last.x, y - last.y) > 5) trail.push({ x, y });
    if (trail.length > 18) trail.shift();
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
    for (const g of galaxies) {
      context.save();
      context.translate(g.x, g.y);
      context.rotate(g.a);
      context.globalAlpha = g.alpha;
      context.fillStyle = '#e0e7ff';
      context.beginPath();
      context.ellipse(0, 0, g.rx, g.ry, 0, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = g.alpha * 1.6;
      context.beginPath();
      context.ellipse(0, 0, g.rx * 0.45, g.ry * 0.5, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    context.globalAlpha = 1;
    for (const s of stars) {
      const sx = camera.x + (s.x - camera.x) * s.p;
      const sy = camera.y + (s.y - camera.y) * s.p;
      context.globalAlpha = s.a;
      context.fillStyle = '#dbeafe';
      context.beginPath();
      context.arc(sx, sy, s.r, 0, Math.PI * 2);
      context.fill();
      if (s.bright) {
        context.strokeStyle = 'rgba(219, 234, 254, 0.7)';
        context.lineWidth = 1 / camera.zoom;
        const l = s.r * 4;
        context.beginPath();
        context.moveTo(sx - l, sy);
        context.lineTo(sx + l, sy);
        context.moveTo(sx, sy - l);
        context.lineTo(sx, sy + l);
        context.stroke();
      }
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
    // Corona rays, slowly turning.
    context.save();
    context.translate(sun.x, sun.y);
    context.rotate(state.elapsed * 0.05);
    context.strokeStyle = flare ? 'rgba(255, 90, 60, 0.16)' : 'rgba(255, 179, 71, 0.14)';
    context.lineWidth = 3;
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      context.beginPath();
      context.moveTo(Math.cos(a) * sun.def.radius * 1.05, Math.sin(a) * sun.def.radius * 1.05);
      context.lineTo(Math.cos(a) * sun.def.radius * (2.1 + (i % 2) * 0.5) * pulse, Math.sin(a) * sun.def.radius * (2.1 + (i % 2) * 0.5) * pulse);
      context.stroke();
    }
    context.restore();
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
    // Granulation: darker flecks on the disc.
    const gran = bodyDetail(sun.def).craters;
    context.fillStyle = 'rgba(255, 94, 58, 0.35)';
    for (const c of gran) {
      context.beginPath();
      context.arc(sun.x + c.x * 1.5, sun.y + c.y * 1.5, c.r * 1.6, 0, Math.PI * 2);
      context.fill();
    }
    text('Vela Prime', sun.x, sun.y + sun.def.radius + 26, 15, PALETTE.muted, 'center');
  }

  function drawBody(state, body) {
    const def = body.def;
    if (def.kind === 'sun') return;
    const { x, y } = body;
    // Skip bodies fully outside the view (margin covers rings and labels,
    // so a label can't peek in from a body that is off-screen).
    const vw = VIEW.width / camera.zoom;
    const vh = VIEW.height / camera.zoom;
    const m = def.radius * 2 + 60;
    if (x < camera.x - vw / 2 - m || x > camera.x + vw / 2 + m
      || y < camera.y - vh / 2 - m || y > camera.y + vh / 2 + m) return;
    if (def.kind === 'station') {
      context.save();
      context.translate(x, y);
      // Docking arms.
      context.strokeStyle = '#64748b';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(-def.radius - 26, 0);
      context.lineTo(-def.radius, 0);
      context.moveTo(def.radius, 0);
      context.lineTo(def.radius + 26, 0);
      context.stroke();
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
      // Blinking beacon light on the mast.
      const blink = Math.sin(state.elapsed * 3) > 0 ? 1 : 0.15;
      context.globalAlpha = blink;
      context.fillStyle = '#4ade80';
      context.beginPath();
      context.arc(x, y - def.radius - 30, 4, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    } else if (def.kind === 'derelict') {
      context.save();
      context.translate(x, y);
      context.rotate(0.5);
      context.fillStyle = '#78716c';
      context.fillRect(-26, -8, 52, 16);
      context.fillStyle = '#a8a29e';
      context.fillRect(-14, -13, 20, 10);
      // Broken mast and a torn panel.
      context.strokeStyle = '#57534e';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(26, -8);
      context.lineTo(40, -22);
      context.stroke();
      context.fillStyle = '#57534e';
      context.beginPath();
      context.moveTo(-26, 8);
      context.lineTo(-38, 16);
      context.lineTo(-30, 20);
      context.closePath();
      context.fill();
      context.fillStyle = body.surveyed ? '#4ade80' : '#fbbf24';
      context.beginPath();
      context.arc(18, 0, 3.5, 0, Math.PI * 2);
      context.fill();
      context.restore();
      // Drifting debris, slowly orbiting the hulk.
      context.fillStyle = 'rgba(168, 162, 158, 0.8)';
      for (let i = 0; i < 3; i += 1) {
        const a = state.elapsed * 0.15 + (i / 3) * Math.PI * 2;
        context.beginPath();
        context.arc(x + Math.cos(a) * (def.radius + 22), y + Math.sin(a) * (def.radius + 22), 2.5, 0, Math.PI * 2);
        context.fill();
      }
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
      // Orbiting motes, circling the anomaly.
      context.fillStyle = '#f0abfc';
      for (let i = 0; i < 3; i += 1) {
        const a = state.elapsed * 1.2 + (i / 3) * Math.PI * 2;
        context.beginPath();
        context.arc(x + Math.cos(a) * def.radius * 1.4, y + Math.sin(a) * def.radius * 1.4, 3, 0, Math.PI * 2);
        context.fill();
      }
    } else {
      // Planet: atmosphere glow, lit face, surface detail, optional ring.
      const atm = context.createRadialGradient(x, y, def.radius * 0.9, x, y, def.radius * 1.7);
      atm.addColorStop(0, def.color + '00');
      atm.addColorStop(0.55, def.color + '22');
      atm.addColorStop(1, def.color + '00');
      context.fillStyle = atm;
      context.beginPath();
      context.arc(x, y, def.radius * 1.7, 0, Math.PI * 2);
      context.fill();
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
      // Surface detail, clipped to the disc.
      const det = bodyDetail(def);
      context.save();
      context.beginPath();
      context.arc(x, y, def.radius, 0, Math.PI * 2);
      context.clip();
      if (def.detail === 'bands') {
        for (const b of det.bands) {
          context.fillStyle = b.light ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.22)';
          context.fillRect(x - def.radius, y + b.y - b.h / 2, def.radius * 2, b.h);
        }
      } else if (def.detail === 'craters') {
        context.fillStyle = 'rgba(0, 0, 0, 0.28)';
        for (const c of det.craters) {
          context.beginPath();
          context.arc(x + c.x, y + c.y, c.r, 0, Math.PI * 2);
          context.fill();
        }
        context.fillStyle = 'rgba(255, 255, 255, 0.12)';
        for (const c of det.craters) {
          context.beginPath();
          context.arc(x + c.x - 1.5, y + c.y - 1.5, c.r * 0.5, 0, Math.PI * 2);
          context.fill();
        }
      } else if (def.detail === 'clouds') {
        for (const c of det.clouds) {
          context.fillStyle = `rgba(255, 255, 255, ${c.a})`;
          context.beginPath();
          context.ellipse(x + c.x, y + c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
          context.fill();
        }
      } else if (def.detail === 'cracks') {
        context.strokeStyle = 'rgba(186, 230, 253, 0.5)';
        context.lineWidth = 2;
        for (const c of det.cracks) {
          context.beginPath();
          context.moveTo(x + Math.cos(c.a) * def.radius, y + Math.sin(c.a) * def.radius);
          context.lineTo(x + Math.cos(c.a) * (def.radius - c.len), y + Math.sin(c.a) * (def.radius - c.len));
          context.stroke();
        }
      }
      // Night side shading, away from the sun.
      const night = context.createRadialGradient(
        x - (sunDx / sunD) * def.radius, y - (sunDy / sunD) * def.radius, def.radius * 0.2,
        x - (sunDx / sunD) * def.radius, y - (sunDy / sunD) * def.radius, def.radius * 1.4,
      );
      night.addColorStop(0, 'rgba(2, 6, 18, 0.42)');
      night.addColorStop(1, 'rgba(2, 6, 18, 0)');
      context.fillStyle = night;
      context.fillRect(x - def.radius, y - def.radius, def.radius * 2, def.radius * 2);
      context.restore();
      context.strokeStyle = def.color;
      context.globalAlpha = 0.5;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, def.radius + 1.5, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    // Label + yield tag + surveyed tick. The label is only painted when
    // it lands fully inside the view, so a body just off-screen can't
    // leave a half-cut name at the edge.
    const labelY = y + def.radius + 22;
    const labelInView = x > camera.x - vw / 2 + 40 && x < camera.x + vw / 2 - 40
      && labelY > camera.y - vh / 2 + 10 && labelY < camera.y + vh / 2 - 28;
    if (labelInView) {
      text(def.name, x, labelY, 15, PALETTE.text, 'center');
      if (def.yield) {
        const tags = Object.keys(def.yield).map((k) => YIELD_TAG[k]).join(' · ');
        text(tags, x, labelY + 17, 12, PALETTE.muted, 'center');
      }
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
    pushTrail(s.x, s.y);
    // Engine trail, fading behind the ship.
    for (let i = 0; i < trail.length; i += 1) {
      const p = trail[i];
      const a = (i / trail.length) * 0.22;
      context.fillStyle = `rgba(125, 211, 252, ${a})`;
      context.beginPath();
      context.arc(p.x, p.y, 1 + (i / trail.length) * 3, 0, Math.PI * 2);
      context.fill();
    }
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
      // Engine glow.
      const glow = context.createRadialGradient(-14, 0, 0, -14, 0, 12);
      glow.addColorStop(0, 'rgba(255, 220, 130, 0.9)');
      glow.addColorStop(1, 'rgba(255, 140, 60, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(-14, 0, 12, 0, Math.PI * 2);
      context.fill();
    }
    // Twin side pods.
    context.fillStyle = '#94a3b8';
    context.beginPath();
    context.moveTo(-2, -11);
    context.lineTo(-14, -16);
    context.lineTo(-12, -8);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(-2, 11);
    context.lineTo(-14, 16);
    context.lineTo(-12, 8);
    context.closePath();
    context.fill();
    // Hull: light spine, darker belly.
    context.fillStyle = '#e8f1ff';
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-12, -11);
    context.lineTo(-7, 0);
    context.lineTo(-12, 11);
    context.closePath();
    context.fill();
    context.fillStyle = '#cbd5e1';
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-7, 0);
    context.lineTo(-12, 11);
    context.closePath();
    context.fill();
    context.fillStyle = '#38bdf8';
    context.beginPath();
    context.arc(6, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e0f2fe';
    context.beginPath();
    context.arc(7, -1.5, 1.6, 0, Math.PI * 2);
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

  function drawBeacon(state, b) {
    const pulse = 1 + 0.25 * Math.sin(state.elapsed * 3);
    const ring = (state.elapsed * 24) % 70;
    context.strokeStyle = `rgba(251, 191, 36, ${Math.max(0, 0.6 - ring / 110)})`;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(b.x, b.y, 12 + ring, 0, Math.PI * 2);
    context.stroke();
    context.save();
    context.translate(b.x, b.y);
    context.rotate(state.elapsed * 0.6);
    context.fillStyle = '#fbbf24';
    context.beginPath();
    context.moveTo(0, -11 * pulse);
    context.lineTo(8 * pulse, 0);
    context.lineTo(0, 11 * pulse);
    context.lineTo(-8 * pulse, 0);
    context.closePath();
    context.fill();
    context.restore();
    text('◈ BEACON', b.x, b.y - 24, 12, '#fbbf24', 'center');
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
      context.fillStyle = body.surveyed ? '#4ade80' : body.def.color;
      context.beginPath();
      context.arc(mx + body.x * sx, my + body.y * sy, body.def.kind === 'sun' ? 5 : 3, 0, Math.PI * 2);
      context.fill();
    }
    for (const b of state.beacons) {
      if (b.done) continue;
      context.fillStyle = '#fbbf24';
      context.beginPath();
      context.arc(mx + b.x * sx, my + b.y * sy, 3, 0, Math.PI * 2);
      context.fill();
    }
    // Flare danger ring around the sun.
    if (state.flarePhase !== 'idle') {
      context.strokeStyle = state.flarePhase === 'warn' ? 'rgba(251, 191, 36, 0.8)' : 'rgba(248, 113, 113, 0.9)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(mx + (FIELD.width / 2) * sx, my + (FIELD.height / 2) * sy, FLARE.radius * sx, 0, Math.PI * 2);
      context.stroke();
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
    for (const b of state.beacons) if (!b.done) drawBeacon(state, b);
    drawShip(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawMinimap(state);
    // Hit flash: a red frame while the hull is reeling.
    if (state.ship.invuln > 0.4 && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      context.save();
      context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      context.strokeStyle = 'rgba(248, 113, 113, 0.30)';
      context.lineWidth = 22;
      context.strokeRect(0, 0, VIEW.width, VIEW.height);
      context.restore();
    }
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
          'Survey all 10 sites, harvest 150 He-3, and bring it home.',
          'WASD / arrows to fly · Space to brake · E to survey · F to harvest',
          'Click a planet to autopilot there · P to pause · M to mute',
          'Refit the ship at the Anchorage · answer distress beacons',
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
            `All 10 sites surveyed · ${Math.floor(state.res.he3)} He-3 delivered home`,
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
