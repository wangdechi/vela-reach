// The DOM HUD: resource bar, objectives, discovery log and the context
// actions (SCAN / HARVEST / docked). The canvas draws space; this keeps
// the numbers and the log legible at any window size. Values are only
// written when they change, so a frame allocates nothing.
import { RES, SURVEY_SITES } from './config.js';

function fmtClock(elapsed) {
  const total = Math.floor(elapsed);
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `T+${m}:${s}`;
}

export function createHud() {
  const el = (id) => document.getElementById(id);
  const fuelFill = el('fuel-fill');
  const fuelNum = el('fuel-num');
  const hullFill = el('hull-fill');
  const hullNum = el('hull-num');
  const he3 = el('res-he3');
  const ti = el('res-ti');
  const xeno = el('res-xeno');
  const data = el('res-data');
  const score = el('score');
  const clock = el('clock');
  const objectives = el('objectives');
  const logList = el('log');
  const actions = el('actions');
  const scanBtn = el('btn-scan');
  const harvestBtn = el('btn-harvest');
  const dockNote = el('dock-note');
  const banner = el('banner');
  const upgradesPanel = el('upgrades-panel');
  const upgradesBox = el('upgrades');

  const cache = new Map();
  function set(node, value) {
    if (cache.get(node) !== value) {
      cache.set(node, value);
      node.textContent = value;
    }
  }
  function setWidth(node, pct) {
    const v = pct.toFixed(1);
    if (cache.get(node) !== v) {
      cache.set(node, v);
      node.style.width = `${pct}%`;
    }
  }

  let lastLogLength = -1;
  let lastSurveyedKey = '';
  let lastUpgradesKey = '';

  function costText(cost) {
    const parts = [];
    if (cost.titanium) parts.push(`${cost.titanium} Ti`);
    if (cost.data) parts.push(`${cost.data} Data`);
    if (cost.xeno) parts.push(`${cost.xeno} Xeno`);
    return parts.join(' + ');
  }

  /** Sync every HUD element from the world state. `near` is { survey, harvest, docked }. */
  function update(state, screen, near) {
    const visible = screen === 'play' || screen === 'paused';
    const hud = el('hud');
    if (hud.style.display !== (visible ? '' : 'none')) hud.style.display = visible ? '' : 'none';
    if (!visible) return;

    const res = state.res;
    setWidth(fuelFill, (res.fuel / state.fuelMax) * 100);
    set(fuelNum, `${Math.floor(res.fuel)}`);
    setWidth(hullFill, (res.hull / state.hullMax) * 100);
    set(hullNum, `${Math.floor(res.hull)}`);
    fuelFill.classList.toggle('low', res.fuel < 20);
    hullFill.classList.toggle('low', res.hull < 30);
    set(he3, `${Math.floor(res.he3)} / ${RES.he3Goal}`);
    set(ti, `${Math.floor(res.titanium)}`);
    set(xeno, `${Math.floor(res.xeno)}`);
    set(data, `${Math.floor(res.data)}`);
    set(score, `Score ${state.score}`);
    set(clock, fmtClock(state.elapsed));

    const surveyed = state.bodies.filter((b) => SURVEY_SITES.includes(b.def.id) && b.surveyed);
    const beaconsDone = state.beacons.filter((b) => b.done).length;
    const key = surveyed.map((b) => b.def.id).join(',') + '|' + Math.floor(res.he3) + '|' + beaconsDone;
    if (key !== lastSurveyedKey) {
      lastSurveyedKey = key;
      const names = { cinder: 'Cinder', thalassa: 'Thalassa', ferrum: 'Ferrum', zephyria: 'Zephyria', myrrh: 'Myrrh', glacies: 'Glacies', aurelia: 'Aurelia', meridian: 'SS Meridian', halcyon: 'SS Halcyon', whisper: 'The Whisper' };
      objectives.innerHTML = SURVEY_SITES.map((id) => {
        const done = surveyed.some((b) => b.def.id === id);
        return `<li class="${done ? 'done' : ''}">${done ? '✓' : '○'} ${names[id]}</li>`;
      }).join('') + `<li class="${res.he3 >= RES.he3Goal ? 'done' : ''}">${res.he3 >= RES.he3Goal ? '✓' : '○'} Deliver ${RES.he3Goal} He-3 home</li>`
        + `<li class="${beaconsDone === state.beacons.length ? 'done' : ''}">${beaconsDone === state.beacons.length ? '✓' : '○'} ◈ Beacons ${beaconsDone}/${state.beacons.length}</li>`;
    }

    if (state.log.length !== lastLogLength) {
      lastLogLength = state.log.length;
      const tail = state.log.slice(-6);
      logList.innerHTML = tail.map((e) => `<li><span class="t">${fmtClock(e.t)}</span> ${e.text}</li>`).join('');
      logList.scrollTop = logList.scrollHeight;
    }

    const showActions = near && (near.survey || near.harvest);
    actions.style.display = showActions ? '' : 'none';
    if (near) {
      scanBtn.disabled = !near.survey;
      scanBtn.textContent = near.survey ? `SCAN ${near.survey.def.name.toUpperCase()} (E)` : 'SCAN (E)';
      harvestBtn.disabled = !near.harvest;
      harvestBtn.textContent = near.harvest ? `HARVEST ${near.harvest.toUpperCase()} (hold F)` : 'HARVEST (hold F)';
    }
    dockNote.style.display = near && near.docked ? '' : 'none';
    const showUpgrades = near && near.docked && near.upgrades;
    upgradesPanel.style.display = showUpgrades ? '' : 'none';
    if (showUpgrades) {
      const ukey = near.upgrades.map((u) => `${u.kind}${u.level}${u.affordable ? 1 : 0}`).join('|') + '|' + Math.floor(res.titanium) + '|' + Math.floor(res.data);
      if (ukey !== lastUpgradesKey) {
        lastUpgradesKey = ukey;
        upgradesBox.innerHTML = near.upgrades.map((u) => {
          const maxed = u.level >= u.max;
          const label = maxed
            ? `${u.name} — MAX (Mk ${u.level})`
            : `${u.name} — <span class="cost">${costText(u.cost)}</span> · ${u.desc} (Mk ${u.level}/${u.max})`;
          return `<button type="button" data-kind="${u.kind}" ${u.affordable ? '' : 'disabled'}>${label}</button>`;
        }).join('');
      }
    }
    if (state.flarePhase === 'warn') {
      banner.style.display = '';
      banner.textContent = '⚠ SOLAR FLARE INCOMING — KEEP CLEAR OF VELA PRIME';
    } else if (state.flarePhase === 'active') {
      banner.style.display = '';
      banner.textContent = '☀ SOLAR FLARE ACTIVE';
    } else banner.style.display = 'none';
  }

  return {
    update,
    bindActions(handlers) {
      scanBtn.addEventListener('click', handlers.onSurvey);
      harvestBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); handlers.onHarvestDown(); });
      harvestBtn.addEventListener('pointerup', handlers.onHarvestUp);
      harvestBtn.addEventListener('pointerleave', handlers.onHarvestUp);
      upgradesBox.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-kind]');
        if (btn && handlers.onUpgrade) handlers.onUpgrade(btn.dataset.kind);
      });
    },
  };
}
