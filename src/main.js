import { GameEngine } from './engine3d.js';
import { WEAPONS, PRIMARY_LIST } from './data/weapons.js';
import {
  loadSettings,
  saveSettings,
  loadProfile,
  saveProfile,
  recordMatchResult,
  loadHistory,
  getLeaderboard,
} from './data/settings.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);

let settings = loadSettings();
let profile = loadProfile();
let selectedMode = 'deathmatch';
let selectedMap = 'drx77';
let maxPlayers = 6;
let lastPlayersData = [];
let bannerTimeout = null;
let lbScope = 'all';

const engine = new GameEngine($('gameCanvas'), $('minimapCanvas'), {
  onHUD: updateHUD,
  onBanner: showBanner,
  onScoreboard: (show) => toggleScoreboard(show),
  onGameOver: showGameOver,
  onPauseToggle: () => {
    engine.paused = !engine.paused;
    toggleScoreboard(engine.paused);
  },
});

function applyAllSettings() {
  sfx.setVolumes(settings.masterVol, settings.sfxVol);
  engine.applySettings(settings);
  document.querySelectorAll('.ch-line').forEach((el) => {
    el.style.background = settings.crosshairColor;
  });
  $('hudFps').style.display = settings.showFps ? 'inline' : 'none';
  if (engine.running) {
    $('mobileControls').classList.toggle('hidden', !settings.mobileHud);
  }
}

// Nav Tabs
document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.init();
    sfx.playUI();
    document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'profile') renderProfile();
    if (btn.dataset.tab === 'leaderboard') renderLeaderboard();
    if (btn.dataset.tab === 'history') renderHistory();
  });
});

// Mode & Map selection (live 3D arena switches immediately!)
document.querySelectorAll('.mode-card').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.playUI();
    document.querySelectorAll('.mode-card').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedMode = btn.dataset.mode;
  });
});

document.querySelectorAll('.map-card').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfx.playUI();
    document.querySelectorAll('.map-card').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedMap = btn.dataset.map;
    engine.loadMap(selectedMap);
  });
});

// Room Controls
$('playerNameInput').value = profile.username;
$('playerNameInput').addEventListener('input', (e) => {
  profile.username = (e.target.value || 'AGENT-1').toUpperCase();
  saveProfile(profile);
  refreshNavChip();
});

$('genCodeBtn').addEventListener('click', () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  $('roomCodeInput').value = 'DRX-' + chars[Math.floor(Math.random() * chars.length)] + chars[Math.floor(Math.random() * chars.length)];
});

$('decPlayersBtn').addEventListener('click', () => {
  maxPlayers = Math.max(2, maxPlayers - 1);
  $('maxPlayersVal').textContent = String(maxPlayers);
});

$('incPlayersBtn').addEventListener('click', () => {
  maxPlayers = Math.min(6, maxPlayers + 1);
  $('maxPlayersVal').textContent = String(maxPlayers);
});

function refreshNavChip() {
  $('navName').textContent = profile.username;
  $('navLvl').textContent = String(profile.level);
  $('navAvatar').style.background = profile.color;
}

// Loadout Grid
function renderLoadout() {
  $('loadoutGrid').innerHTML = PRIMARY_LIST.map((id) => {
    const w = WEAPONS[id];
    const active = profile.primary === id ? 'active' : '';
    return `<div class="weapon-card ${active}" data-w="${id}">
      <small>${w.category}</small>
      <h3>${w.name}</h3>
      <div class="w-stats">
        <span>DMG: ${w.damage} (${w.hsMult}x HS)</span>
        <span>MAG: ${w.magSize} · RLD: ${w.reloadTime}s</span>
        <span>${w.pellets > 1 ? `PELLETS: ${w.pellets}x` : `RANGE: ${w.range}m`}</span>
      </div>
    </div>`;
  }).join('');

  $('loadoutGrid').querySelectorAll('.weapon-card').forEach((card) => {
    card.addEventListener('click', () => {
      sfx.playUI();
      profile.primary = card.dataset.w;
      saveProfile(profile);
      renderLoadout();
    });
  });
}

// Profile, Leaderboard, History
function renderProfile() {
  const kd = profile.deaths > 0 ? (profile.kills / profile.deaths).toFixed(2) : profile.kills.toFixed(2);
  const wr = profile.matches > 0 ? Math.round((profile.wins / profile.matches) * 100) : 0;
  const needXp = profile.level * 500;
  $('profName').textContent = profile.username;
  $('profId').textContent = profile.id;
  $('profRating').textContent = String(profile.rating);
  $('profLevel').textContent = String(profile.level);
  $('profXpFill').style.width = `${Math.min(100, (profile.xp / needXp) * 100)}%`;
  $('profXpText').textContent = `${profile.xp} / ${needXp}`;
  $('profMatches').textContent = String(profile.matches);
  $('profWins').textContent = String(profile.wins);
  $('profKills').textContent = String(profile.kills);
  $('profDeaths').textContent = String(profile.deaths);
  $('profKd').textContent = kd;
  $('profHs').textContent = String(profile.headshots);
  $('profWr').textContent = `${wr}%`;
  $('profBest').textContent = String(profile.bestScore);
}

function renderLeaderboard() {
  const rows = getLeaderboard(profile, lbScope);
  $('lbBody').innerHTML = rows
    .map(
      (r, idx) => `<tr class="${r.isPlayer ? 'is-player' : ''}">
        <td>#${idx + 1}</td>
        <td>${r.name}</td>
        <td>${r.level}</td>
        <td>${r.kills}</td>
        <td>${r.wins}</td>
        <td>${r.kd}</td>
        <td style="color:#ffd166">${r.rating}</td>
      </tr>`
    )
    .join('');
}

document.querySelectorAll('.scope-btns .mini-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.scope-btns .mini-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    lbScope = btn.dataset.scope;
    renderLeaderboard();
  });
});

function renderHistory() {
  const hist = loadHistory();
  if (!hist.length) {
    $('histBody').innerHTML = `<tr><td colspan="7" style="color:#8b9bb4">No matches played yet.</td></tr>`;
    return;
  }
  $('histBody').innerHTML = hist
    .map(
      (m) => `<tr>
        <td>${m.date}</td>
        <td>${m.mode}</td>
        <td>${m.map}</td>
        <td style="color:${m.won ? '#00e5c4' : '#ff4655'}">${m.won ? 'WIN' : 'LOSS'}</td>
        <td>${m.kills}/${m.deaths}</td>
        <td>${m.accuracy}%</td>
        <td>${m.score}</td>
      </tr>`
    )
    .join('');
}

// Settings wiring
function initSettingsUI() {
  $('setGraphics').value = settings.graphics;
  $('setFov').value = settings.fov;
  $('valFov').textContent = String(settings.fov);
  $('setFps').checked = settings.showFps;
  $('setShadows').checked = settings.shadows;
  $('setShake').checked = settings.cameraShake;
  $('setMobileHud').checked = settings.mobileHud;
  $('setSens').value = settings.mouseSens;
  $('valSens').textContent = String(settings.mouseSens);
  $('setMobSens').value = settings.mobileSens;
  $('valMobSens').textContent = String(settings.mobileSens);
  $('setMasterVol').value = Math.round(settings.masterVol * 100);
  $('valVol').textContent = String(Math.round(settings.masterVol * 100));
  $('setSfxVol').value = Math.round(settings.sfxVol * 100);
  $('valSfx').textContent = String(Math.round(settings.sfxVol * 100));
  $('setChColor').value = settings.crosshairColor;

  const bind = (id, ev, fn) => $(id).addEventListener(ev, () => { fn(); saveSettings(settings); applyAllSettings(); });
  bind('setGraphics', 'change', () => (settings.graphics = $('setGraphics').value));
  bind('setFov', 'input', () => { settings.fov = Number($('setFov').value); $('valFov').textContent = String(settings.fov); });
  bind('setFps', 'change', () => (settings.showFps = $('setFps').checked));
  bind('setShadows', 'change', () => (settings.shadows = $('setShadows').checked));
  bind('setShake', 'change', () => (settings.cameraShake = $('setShake').checked));
  bind('setMobileHud', 'change', () => (settings.mobileHud = $('setMobileHud').checked));
  bind('setSens', 'input', () => { settings.mouseSens = Number($('setSens').value); $('valSens').textContent = String(settings.mouseSens); });
  bind('setMobSens', 'input', () => { settings.mobileSens = Number($('setMobSens').value); $('valMobSens').textContent = String(settings.mobileSens); });
  bind('setMasterVol', 'input', () => { settings.masterVol = Number($('setMasterVol').value) / 100; $('valVol').textContent = $('setMasterVol').value; });
  bind('setSfxVol', 'input', () => { settings.sfxVol = Number($('setSfxVol').value) / 100; $('valSfx').textContent = $('setSfxVol').value; });
  bind('setChColor', 'input', () => (settings.crosshairColor = $('setChColor').value));
}

// Launch Match
function launchMatch(modeOverride = null) {
  const mode = modeOverride || selectedMode;
  $('lobbyOverlay').classList.add('hidden');
  $('gameOverOverlay').classList.add('hidden');
  $('scoreboardOverlay').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('mobileControls').classList.toggle('hidden', !settings.mobileHud);
  $('hudMapName').textContent = selectedMap.toUpperCase();
  $('sbMeta').textContent = `ROOM ${$('roomCodeInput').value.toUpperCase()} · ${mode.toUpperCase()} · ${selectedMap.toUpperCase()}`;

  engine.startMatch({
    mode,
    mapId: selectedMap,
    roomCode: $('roomCodeInput').value.toUpperCase(),
    maxPlayers,
    playerName: profile.username,
    playerColor: profile.color,
    primary: profile.primary,
    secondary: profile.secondary,
  });
}

$('deployBtn').addEventListener('click', () => launchMatch());
$('practiceBtn').addEventListener('click', () => launchMatch('practice'));
$('playAgainBtn').addEventListener('click', () => launchMatch());

function goLobby() {
  engine.returnToLobby();
  $('hud').classList.add('hidden');
  $('scoreboardOverlay').classList.add('hidden');
  $('gameOverOverlay').classList.add('hidden');
  $('mobileControls').classList.add('hidden');
  $('lobbyOverlay').classList.remove('hidden');
  refreshNavChip();
}

$('btnExit').addEventListener('click', goLobby);
$('backLobbyBtn').addEventListener('click', goLobby);

function showBanner(title, sub) {
  $('bannerTitle').textContent = title;
  $('bannerSub').textContent = sub;
  $('banner').classList.remove('hidden');
  if (bannerTimeout) clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => $('banner').classList.add('hidden'), 2000);
}

function updateHUD(d) {
  $('hudFps').textContent = `${d.fps} FPS`;
  $('hudBlue').textContent = d.mode === 'tdm' ? `${d.teamScores.blue}-${d.teamScores.red}` : String(d.kills);
  $('hudKills').textContent = `${d.kills}/${d.killLimit}`;
  $('hudScore').textContent = String(d.score);

  if (d.timer === null) {
    $('hudTimer').textContent = 'FREE';
  } else {
    const m = String(Math.floor(d.timer / 60)).padStart(2, '0');
    const s = String(d.timer % 60).padStart(2, '0');
    $('hudTimer').textContent = `${m}:${s}`;
  }

  $('hudShield').textContent = String(d.shield);
  $('hudHp').textContent = String(d.hp);
  $('hudHpBar').style.width = `${Math.max(0, d.hp)}%`;
  $('hudHpBar').style.background = d.hp > 35 ? '#00e5c4' : '#ff4655';
  $('hudWeaponName').textContent = d.weaponName;
  $('hudAmmo').textContent = d.reloading ? '...' : d.magSize === Infinity ? '∞' : String(d.ammo);
  $('hudMag').textContent = d.magSize === Infinity ? '' : `/${d.magSize}`;
  $('cdSmoke').textContent = d.smokeCd > 0 ? `${d.smokeCd}s` : '';
  $('cdDash').textContent = d.dashCd > 0 ? `${d.dashCd}s` : '';

  $('damageVignette').style.opacity = String(d.damageFlash);
  const hm = $('hitMarker');
  hm.classList.toggle('hidden', !d.hitMarker);
  hm.classList.toggle('head', Boolean(d.hitMarkerHead));

  $('killFeed').innerHTML = d.killFeed
    .map((k) => `<div class="kf-item ${k.isPlayerKill ? 'player' : ''}">${k.killer} [${k.weapon}${k.headshot ? ' ★' : ''}] ${k.victim}</div>`)
    .join('');

  lastPlayersData = d.players;
  if (!$('scoreboardOverlay').classList.contains('hidden')) renderScoreboard();
}

function toggleScoreboard(force) {
  const show = typeof force === 'boolean' ? force : $('scoreboardOverlay').classList.contains('hidden');
  $('scoreboardOverlay').classList.toggle('hidden', !show);
  if (show) renderScoreboard();
}

function renderScoreboard() {
  const sorted = [...lastPlayersData].sort((a, b) => b.score - a.score);
  $('sbBody').innerHTML = sorted
    .map(
      (p) => `<tr class="${p.isPlayer ? 'is-player' : ''}">
        <td>${p.name}</td>
        <td style="color:${p.team === 'blue' ? '#00e5c4' : '#ff4655'}">${(p.team || 'RED').toUpperCase()}</td>
        <td>${p.kills}</td>
        <td>${p.deaths}</td>
        <td>${p.headshots}</td>
        <td style="color:#ffd166">${p.score}</td>
        <td>${p.ping}ms</td>
      </tr>`
    )
    .join('');
}

$('btnScoreboard').addEventListener('click', () => toggleScoreboard());
$('goBoardBtn').addEventListener('click', () => toggleScoreboard(true));
$('closeScoreboardBtn').addEventListener('click', () => toggleScoreboard(false));
$('btnMute').addEventListener('click', (e) => {
  e.currentTarget.textContent = sfx.toggleMute() ? 'OFF' : 'SFX';
});

$('abilitySmokeBtn').addEventListener('click', () => engine.useSmoke());
$('abilityDashBtn').addEventListener('click', () => engine.useDash());
document.querySelectorAll('.wslot').forEach((btn) => {
  btn.addEventListener('click', () => {
    const s = btn.dataset.slot;
    engine.switchWeapon(s === '1' ? profile.primary : s === '2' ? profile.secondary : 'knife');
  });
});

function showGameOver(stats) {
  const xpGained = recordMatchResult(profile, stats);
  refreshNavChip();
  $('goResult').textContent = stats.won ? 'VICTORY' : 'DEFEAT';
  $('goResult').style.color = stats.won ? '#00e5c4' : '#ff4655';
  $('goScore').textContent = String(stats.score);
  $('goKills').textContent = String(stats.kills);
  $('goDeaths').textContent = String(stats.deaths);
  $('goHs').textContent = String(stats.headshots);
  $('goAcc').textContent = `${stats.accuracy}%`;
  $('goTime').textContent = `${stats.duration}s`;
  $('goXp').textContent = `+${xpGained}`;
  $('goBest').textContent = String(profile.bestScore);
  $('gameOverOverlay').classList.remove('hidden');
}

// Mobile Touch Controls
const moveJoy = $('moveJoy');
const thumb = moveJoy.querySelector('.joy-thumb');
let moveId = null;
moveJoy.addEventListener('touchstart', (e) => { e.preventDefault(); sfx.init(); moveId = e.changedTouches[0].identifier; }, { passive: false });
moveJoy.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier !== moveId) continue;
    const r = moveJoy.getBoundingClientRect();
    const maxR = r.width * 0.42;
    let dx = t.clientX - (r.left + r.width / 2);
    let dy = t.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    thumb.style.transform = `translate(${dx}px, ${dy}px)`;
    engine.touchMove.x = dx / maxR;
    engine.touchMove.y = dy / maxR;
  }
}, { passive: false });
const endMove = () => { moveId = null; thumb.style.transform = 'translate(0,0)'; engine.touchMove.x = 0; engine.touchMove.y = 0; };
moveJoy.addEventListener('touchend', endMove);
moveJoy.addEventListener('touchcancel', endMove);

// Right-side camera look area
const lookArea = $('lookArea');
let lookId = null;
let lastLook = null;
lookArea.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.changedTouches[0];
  lookId = t.identifier;
  lastLook = { x: t.clientX, y: t.clientY };
}, { passive: false });
lookArea.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier !== lookId) continue;
    engine.touchLookDelta.x += t.clientX - lastLook.x;
    engine.touchLookDelta.y += t.clientY - lastLook.y;
    lastLook = { x: t.clientX, y: t.clientY };
  }
}, { passive: false });
lookArea.addEventListener('touchend', () => { lookId = null; lastLook = null; });

const bindHold = (id, on, off) => {
  const el = $(id);
  el.addEventListener('touchstart', (e) => { e.preventDefault(); sfx.init(); on(); }, { passive: false });
  el.addEventListener('touchend', off);
  el.addEventListener('touchcancel', off);
};
bindHold('tBtnFire', () => (engine.touchFire = true), () => (engine.touchFire = false));
bindHold('tBtnFireL', () => (engine.touchFire = true), () => (engine.touchFire = false));
bindHold('tBtnSprint', () => (engine.touchSprint = true), () => (engine.touchSprint = false));
bindHold('tBtnCrouch', () => (engine.touchCrouch = true), () => (engine.touchCrouch = false));
$('tBtnAds').addEventListener('touchstart', (e) => { e.preventDefault(); engine.ads = !engine.ads; }, { passive: false });
$('tBtnJump').addEventListener('touchstart', (e) => { e.preventDefault(); if (engine.grounded) { engine.velY = 6.4; engine.grounded = false; } }, { passive: false });
$('tBtnReload').addEventListener('click', () => engine.reloadWeapon());
$('tBtnSwap').addEventListener('click', () => {
  const order = [profile.primary, profile.secondary, 'knife'];
  const i = order.indexOf(engine.player?.weapon || profile.primary);
  engine.switchWeapon(order[(i + 1) % order.length]);
});

// Boot
refreshNavChip();
renderLoadout();
initSettingsUI();
applyAllSettings();
