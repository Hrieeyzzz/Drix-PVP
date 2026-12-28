import { GameEngine } from './engine3d.js';
import { sfx } from './audio.js';

const $ = (id) => document.getElementById(id);

const canvas = $('gameCanvas');
const minimap = $('minimapCanvas');

// Lobby elements
const lobbyOverlay = $('lobbyOverlay');
const playerNameInput = $('playerNameInput');
const roomCodeInput = $('roomCodeInput');
const genCodeBtn = $('genCodeBtn');
const decPlayersBtn = $('decPlayersBtn');
const incPlayersBtn = $('incPlayersBtn');
const maxPlayersVal = $('maxPlayersVal');
const rosterCount = $('rosterCount');
const roomSlots = $('roomSlots');
const deployBtn = $('deployBtn');
const lobbyMobileToggle = $('lobbyMobileToggle');
const colorPicker = $('colorPicker');

// HUD elements
const hud = $('hud');
const hudRoomCode = $('hudRoomCode');
const hudLevel = $('hudLevel');
const hudTimer = $('hudTimer');
const hudEnemies = $('hudEnemies');
const hudScore = $('hudScore');
const hudShield = $('hudShield');
const hudHp = $('hudHp');
const hudHpBar = $('hudHpBar');
const hudWeaponName = $('hudWeaponName');
const hudAmmo = $('hudAmmo');
const hudMag = $('hudMag');
const cdSmoke = $('cdSmoke');
const cdDash = $('cdDash');
const killFeed = $('killFeed');
const banner = $('banner');
const bannerTitle = $('bannerTitle');
const bannerSub = $('bannerSub');

// Overlays
const scoreboardOverlay = $('scoreboardOverlay');
const sbBody = $('sbBody');
const sbRoomCode = $('sbRoomCode');
const sbLevel = $('sbLevel');
const gameOverOverlay = $('gameOverOverlay');
const mobileControls = $('mobileControls');

let maxPlayers = 6;
let selectedColor = '#00e5c4';
let mobileMode = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
let lastPlayersData = [];
let bannerTimeout = null;

const BOT_NAMES = ['JETT-AI', 'VIPER-X', 'OMEN-9', 'REYNA-V', 'CYPHER-0'];
const BOT_COLORS = ['#ff4655', '#e6a82e', '#9b59b6', '#ff6b35', '#2ecc71'];

const engine = new GameEngine(canvas, minimap, {
  onHUD: updateHUD,
  onBanner: showBanner,
  onScoreboard: (show) => toggleScoreboard(show),
  onGameOver: showGameOver,
  onPauseToggle: () => {
    engine.paused = !engine.paused;
    toggleScoreboard(engine.paused);
  },
});

function renderLobbySlots() {
  maxPlayersVal.textContent = String(maxPlayers);
  rosterCount.textContent = `${maxPlayers}/6`;
  const name = (playerNameInput.value || 'AGENT-1').toUpperCase();

  let html = '';
  for (let i = 0; i < 6; i++) {
    if (i === 0) {
      html += `<div class="slot-item"><span class="slot-dot" style="background:${selectedColor}"></span>${name} (YOU)</div>`;
    } else if (i < maxPlayers) {
      html += `<div class="slot-item"><span class="slot-dot" style="background:${BOT_COLORS[i - 1]}"></span>${BOT_NAMES[i - 1]}</div>`;
    } else {
      html += `<div class="slot-item empty"><span class="slot-dot" style="background:#556"></span>EMPTY SLOT</div>`;
    }
  }
  roomSlots.innerHTML = html;
}

genCodeBtn.addEventListener('click', () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'DRX-';
  for (let i = 0; i < 2; i++) code += chars[Math.floor(Math.random() * chars.length)];
  roomCodeInput.value = code;
});

decPlayersBtn.addEventListener('click', () => {
  maxPlayers = Math.max(2, maxPlayers - 1);
  renderLobbySlots();
});

incPlayersBtn.addEventListener('click', () => {
  maxPlayers = Math.min(6, maxPlayers + 1);
  renderLobbySlots();
});

playerNameInput.addEventListener('input', renderLobbySlots);

colorPicker.querySelectorAll('.color-swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    colorPicker.querySelectorAll('.color-swatch').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    selectedColor = btn.dataset.color;
    renderLobbySlots();
  });
});

function updateMobileHudLabel() {
  lobbyMobileToggle.textContent = `MOBILE HUD: ${mobileMode ? 'ON' : 'OFF'}`;
  if (engine.running) {
    mobileControls.classList.toggle('hidden', !mobileMode);
  }
}

lobbyMobileToggle.addEventListener('click', () => {
  mobileMode = !mobileMode;
  updateMobileHudLabel();
});

$('btnMobileHud').addEventListener('click', () => {
  mobileMode = !mobileMode;
  updateMobileHudLabel();
});

function startGame() {
  const roomCode = (roomCodeInput.value || 'DRX-77').toUpperCase();
  const playerName = (playerNameInput.value || 'AGENT-1').toUpperCase();
  hudRoomCode.textContent = roomCode;
  sbRoomCode.textContent = roomCode;

  lobbyOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  scoreboardOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  mobileControls.classList.toggle('hidden', !mobileMode);

  engine.startMatch({
    roomCode,
    maxPlayers,
    playerName,
    playerColor: selectedColor,
  });
}

deployBtn.addEventListener('click', startGame);
$('playAgainBtn').addEventListener('click', startGame);

$('backLobbyBtn').addEventListener('click', returnToLobby);
$('btnExit').addEventListener('click', returnToLobby);

function returnToLobby() {
  engine.stop();
  hud.classList.add('hidden');
  scoreboardOverlay.classList.add('hidden');
  gameOverOverlay.classList.add('hidden');
  mobileControls.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
  renderLobbySlots();
}

function showBanner(title, sub) {
  bannerTitle.textContent = title;
  bannerSub.textContent = sub;
  banner.classList.remove('hidden');
  if (bannerTimeout) clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => banner.classList.add('hidden'), 2200);
}

function updateHUD(data) {
  hudLevel.textContent = String(data.level);
  sbLevel.textContent = String(data.level);
  hudEnemies.textContent = String(data.aliveEnemies);
  hudScore.textContent = String(data.score);

  const mins = String(Math.floor(data.timer / 60)).padStart(2, '0');
  const secs = String(data.timer % 60).padStart(2, '0');
  hudTimer.textContent = `${mins}:${secs}`;

  hudShield.textContent = String(data.shield);
  hudHp.textContent = String(data.hp);
  hudHpBar.style.width = `${Math.max(0, Math.min(100, data.hp))}%`;
  hudHpBar.style.background = data.hp > 35 ? '#00e5c4' : '#ff4655';

  hudWeaponName.textContent = data.weaponName;
  hudAmmo.textContent = data.reloading ? '...' : data.magSize === Infinity ? '∞' : String(data.ammo);
  hudMag.textContent = data.magSize === Infinity ? '' : `/${data.magSize}`;

  cdSmoke.textContent = data.smokeCd > 0 ? `${data.smokeCd}s` : '';
  cdDash.textContent = data.dashCd > 0 ? `${data.dashCd}s` : '';

  document.querySelectorAll('.wslot').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.w === data.weapon);
  });

  killFeed.innerHTML = data.killFeed
    .map(
      (k) =>
        `<div class="kf-item ${k.isPlayerKill ? 'player' : ''}">${k.killer} <span style="color:#8b9bb4">[${k.weapon}${k.headshot ? ' ★' : ''}]</span> ${k.victim}</div>`
    )
    .join('');

  lastPlayersData = data.players;
  if (!scoreboardOverlay.classList.contains('hidden')) {
    renderScoreboard();
  }
}

function toggleScoreboard(force) {
  const show = typeof force === 'boolean' ? force : scoreboardOverlay.classList.contains('hidden');
  scoreboardOverlay.classList.toggle('hidden', !show);
  if (show) renderScoreboard();
}

function renderScoreboard() {
  const sorted = [...lastPlayersData].sort((a, b) => b.score - a.score);
  sbBody.innerHTML = sorted
    .map(
      (p) => `<tr class="${p.isPlayer ? 'is-player' : ''}">
        <td><span class="slot-dot" style="display:inline-block;margin-right:8px;background:${p.color}"></span>${p.name}</td>
        <td style="color:${p.alive ? '#00e5c4' : '#ff4655'}">${p.alive ? 'ALIVE' : 'DEAD'}</td>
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
$('closeScoreboardBtn').addEventListener('click', () => toggleScoreboard(false));
$('btnMute').addEventListener('click', (e) => {
  const muted = sfx.toggleMute();
  e.currentTarget.textContent = muted ? 'OFF' : 'SFX';
});

// HUD button clicks for abilities & weapons
$('abilitySmokeBtn').addEventListener('click', () => engine.useSmoke());
$('abilityDashBtn').addEventListener('click', () => engine.useDash());
document.querySelectorAll('.wslot').forEach((btn) => {
  btn.addEventListener('click', () => engine.switchWeapon(engine.player, btn.dataset.w));
});

function showGameOver(stats) {
  $('goReason').textContent = stats.reason;
  $('goScore').textContent = String(stats.score);
  $('goBest').textContent = String(stats.highScore);
  $('goLevel').textContent = String(stats.level);
  $('goKills').textContent = String(stats.kills);
  gameOverOverlay.classList.remove('hidden');
}

// --- Dual Mobile Touch Joysticks ---
function setupJoystick(el, onChange, onEnd) {
  const thumb = el.querySelector('.joy-thumb');
  let activeId = null;

  const update = (touch) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    thumb.style.transform = `translate(${dx}px, ${dy}px)`;
    onChange(dx / maxR, dy / maxR);
  };

  el.addEventListener('touchstart', (e) => {
    e.preventDefault();
    sfx.init();
    const t = e.changedTouches[0];
    activeId = t.identifier;
    update(t);
  }, { passive: false });

  el.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === activeId) update(t);
    }
  }, { passive: false });

  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === activeId) {
        activeId = null;
        thumb.style.transform = 'translate(0px, 0px)';
        onEnd();
      }
    }
  };
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', end);
}

setupJoystick(
  $('moveJoy'),
  (x, y) => {
    engine.touchMove.x = x;
    engine.touchMove.y = y;
  },
  () => {
    engine.touchMove.x = 0;
    engine.touchMove.y = 0;
  }
);

setupJoystick(
  $('aimJoy'),
  (x, y) => {
    if (Math.hypot(x, y) > 0.15) {
      engine.touchAim.active = true;
      engine.touchAim.x = x;
      engine.touchAim.y = y;
      engine.touchFire = true;
    }
  },
  () => {
    engine.touchAim.active = false;
    engine.touchFire = false;
  }
);

// Mobile Action Buttons
const tFire = $('tBtnFire');
tFire.addEventListener('touchstart', (e) => { e.preventDefault(); sfx.init(); engine.touchFire = true; }, { passive: false });
tFire.addEventListener('touchend', () => { engine.touchFire = false; });
$('tBtnReload').addEventListener('click', () => engine.reloadWeapon(engine.player));
$('tBtnDash').addEventListener('click', () => engine.useDash());
$('tBtnSmoke').addEventListener('click', () => engine.useSmoke());
$('tBtnSwap').addEventListener('click', () => {
  const order = ['rifle', 'pistol', 'knife'];
  const idx = order.indexOf(engine.player?.weapon || 'rifle');
  engine.switchWeapon(engine.player, order[(idx + 1) % order.length]);
});

// Init
renderLobbySlots();
updateMobileHudLabel();
