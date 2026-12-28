import {
  MAP_W,
  MAP_H,
  OBSTACLES,
  SPAWN_POINTS,
  MAP_LABELS,
  resolveCircleObstacles,
  pointInObstacle,
  hasLineOfSight,
} from './map.js';
import { initSprites, TILE_PATTERNS, drawAgent } from './sprites.js';
import { sfx } from './audio.js';

export const WEAPONS = {
  rifle: {
    id: 'rifle',
    name: 'VANDAL-X',
    damage: 34,
    hsMult: 2.1,
    fireRate: 0.125,
    magSize: 25,
    reloadTime: 1.55,
    baseSpread: 0.025,
    moveSpread: 0.11,
    range: 760,
    speed: 190,
  },
  pistol: {
    id: 'pistol',
    name: 'SHERIFF-P',
    damage: 42,
    hsMult: 2.0,
    fireRate: 0.28,
    magSize: 8,
    reloadTime: 1.15,
    baseSpread: 0.018,
    moveSpread: 0.06,
    range: 650,
    speed: 215,
  },
  knife: {
    id: 'knife',
    name: 'BLADE',
    damage: 65,
    hsMult: 1.5,
    fireRate: 0.42,
    magSize: Infinity,
    reloadTime: 0,
    baseSpread: 0,
    moveSpread: 0,
    range: 46,
    speed: 255,
  },
};

const BOT_NAMES = ['JETT-AI', 'VIPER-X', 'OMEN-9', 'REYNA-V', 'CYPHER-0'];
const BOT_COLORS = ['#ff4655', '#e6a82e', '#9b59b6', '#ff6b35', '#2ecc71'];

export class GameEngine {
  constructor(canvas, minimapCanvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.minimap = minimapCanvas;
    this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    this.cb = callbacks || {};

    initSprites();
    this.floorPattern = this.ctx.createPattern(TILE_PATTERNS.floor, 'repeat');

    this.running = false;
    this.paused = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;

    // Room & match state
    this.roomCode = 'DRX-77';
    this.maxPlayers = 6;
    this.playerName = 'AGENT-1';
    this.playerColor = '#00e5c4';
    this.level = 1;
    this.score = 0;
    this.highScore = Number(localStorage.getItem('drix_pvp_highscore') || 0);
    this.roundTimer = 90;
    this.roundState = 'playing'; // playing | next_level | dead
    this.stateTimer = 0;

    // Entities
    this.entities = [];
    this.player = null;
    this.tracers = [];
    this.particles = [];
    this.smokes = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.screenShake = 0;

    // Input state (PC)
    this.keys = {};
    this.mouse = { x: 0, y: 0, down: false, screenX: 0, screenY: 0 };
    this.recoilBloom = 0;

    // Input state (Mobile touch)
    this.touchMove = { x: 0, y: 0 };
    this.touchAim = { x: 0, y: 0, active: false };
    this.touchFire = false;

    // Camera
    this.cam = { x: MAP_W / 2, y: MAP_H / 2 };

    this._bindEvents();
    this.resize();
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab', ' '].includes(k)) {
        if (this.running) e.preventDefault();
      }
      this.keys[k] = true;
      if (!this.running) return;

      if (k === 'r') this.reloadWeapon(this.player);
      if (k === '1') this.switchWeapon(this.player, 'rifle');
      if (k === '2') this.switchWeapon(this.player, 'pistol');
      if (k === '3') this.switchWeapon(this.player, 'knife');
      if (k === 'e') this.useDash();
      if (k === 'q') this.useSmoke();
      if (k === 'tab') this.cb.onScoreboard?.(true);
      if (k === 'escape') this.cb.onPauseToggle?.();
    });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = false;
      if (k === 'tab') this.cb.onScoreboard?.(false);
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.screenX = e.clientX - rect.left;
      this.mouse.screenY = e.clientY - rect.top;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.running && !this.paused) {
        sfx.init();
        this.mouse.down = true;
      }
    });

    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx.imageSmoothingEnabled = false;
  }

  startMatch({ roomCode, maxPlayers, playerName, playerColor }) {
    sfx.init();
    this.roomCode = roomCode || 'DRX-77';
    this.maxPlayers = Math.max(2, Math.min(6, maxPlayers || 6));
    this.playerName = playerName || 'AGENT-1';
    this.playerColor = playerColor || '#00e5c4';
    this.level = 1;
    this.score = 0;
    this.killFeed = [];
    this.running = true;
    this.paused = false;

    this._setupRound();
    this.lastTime = performance.now();
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this._loop(this.lastTime);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _setupRound() {
    this.roundTimer = Math.max(45, 95 - (this.level - 1) * 5);
    this.roundState = 'playing';
    this.stateTimer = 0;
    this.tracers = [];
    this.particles = [];
    this.smokes = [];
    this.floatingTexts = [];
    this.recoilBloom = 0;

    // Create player at spawn 0
    const sp0 = SPAWN_POINTS[0];
    this.player = this._createEntity({
      id: 'player',
      name: this.playerName,
      isPlayer: true,
      x: sp0.x,
      y: sp0.y,
      color: this.playerColor,
      visorColor: '#00e5c4',
      hp: 100,
      shield: Math.min(50, 25 + (this.level - 1) * 5),
      stats: this.player?.stats || { kills: 0, deaths: 0, headshots: 0, score: 0 },
    });

    // Create bots up to maxPlayers (2..6 total in room)
    const botCount = this.maxPlayers - 1;
    const prevBots = (this.entities || []).filter((e) => !e.isPlayer);
    this.entities = [this.player];

    for (let i = 0; i < botCount; i++) {
      const sp = SPAWN_POINTS[(i + 1) % SPAWN_POINTS.length];
      const existing = prevBots[i];
      const botHp = 90 + Math.min(40, (this.level - 1) * 10);
      const botShield = this.level >= 2 ? Math.min(50, (this.level - 1) * 12) : 0;
      const bot = this._createEntity({
        id: `bot-${i}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        isPlayer: false,
        x: sp.x + (Math.random() - 0.5) * 20,
        y: sp.y + (Math.random() - 0.5) * 20,
        color: BOT_COLORS[i % BOT_COLORS.length],
        visorColor: '#ff4655',
        hp: botHp,
        shield: botShield,
        stats: existing?.stats || { kills: 0, deaths: 0, headshots: 0, score: 0 },
      });
      // Harder AI scaling with level
      bot.aiAccuracy = Math.max(0.05, 0.24 - (this.level - 1) * 0.032);
      bot.aiSpeed = Math.min(185, 108 + (this.level - 1) * 14);
      bot.aiCooldown = 0.6 + Math.random() * 0.6;
      bot.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
      bot.aiStrafeTimer = 1 + Math.random() * 2;
      bot.ping = 12 + Math.floor(Math.random() * 34);
      this.entities.push(bot);
    }

    this.player.ping = 14;
    this.cb.onBanner?.(`LEVEL ${this.level}`, `ELIMINATE ${botCount} HOSTILES`);
    this._emitHUD();
  }

  _createEntity({ id, name, isPlayer, x, y, color, visorColor, hp, shield, stats }) {
    return {
      id,
      name,
      isPlayer,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: isPlayer ? 0 : Math.PI,
      radius: 14,
      hp,
      maxHp: hp,
      shield,
      maxShield: 50,
      alive: true,
      color,
      visorColor,
      weapon: 'rifle',
      ammo: {
        rifle: WEAPONS.rifle.magSize,
        pistol: WEAPONS.pistol.magSize,
        knife: Infinity,
      },
      reloading: false,
      reloadTimer: 0,
      fireCooldown: 0,
      recoilOffset: 0,
      muzzleFlash: 0,
      knifeSwing: 0,
      walkPhase: 0,
      hitFlash: 0,
      dashCooldown: 0,
      smokeCooldown: 0,
      stats: { ...stats },
      ping: 15,
    };
  }

  switchWeapon(entity, weaponId) {
    if (!entity || !entity.alive || !WEAPONS[weaponId]) return;
    if (entity.weapon === weaponId) return;
    entity.weapon = weaponId;
    entity.reloading = false;
    entity.reloadTimer = 0;
    this._emitHUD();
  }

  reloadWeapon(entity) {
    if (!entity || !entity.alive || entity.reloading) return;
    const w = WEAPONS[entity.weapon];
    if (!w || w.magSize === Infinity) return;
    if (entity.ammo[entity.weapon] >= w.magSize) return;
    entity.reloading = true;
    entity.reloadTimer = w.reloadTime;
    if (entity.isPlayer) sfx.playReload();
    this._emitHUD();
  }

  useDash() {
    const p = this.player;
    if (!p || !p.alive || p.dashCooldown > 0 || this.roundState !== 'playing') return;
    const dirX = Math.cos(p.angle);
    const dirY = Math.sin(p.angle);
    for (let i = 0; i < 6; i++) {
      p.x += dirX * 15;
      p.y += dirY * 15;
      resolveCircleObstacles(p);
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        life: 0.25,
        maxLife: 0.25,
        color: '#00e5c4',
        size: 5,
      });
    }
    p.dashCooldown = 6;
    sfx.playDash();
    this._emitHUD();
  }

  useSmoke() {
    const p = this.player;
    if (!p || !p.alive || p.smokeCooldown > 0 || this.roundState !== 'playing') return;
    const tx = Math.max(40, Math.min(MAP_W - 40, p.x + Math.cos(p.angle) * 180));
    const ty = Math.max(40, Math.min(MAP_H - 40, p.y + Math.sin(p.angle) * 180));
    this.smokes.push({
      x: tx,
      y: ty,
      radius: 78,
      life: 9.0,
      maxLife: 9.0,
    });
    p.smokeCooldown = 10;
    sfx.playSmoke();
    this._emitHUD();
  }

  _loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (!this.paused) {
      this.update(dt);
    }
    this.render();
    this.rafId = requestAnimationFrame((t) => this._loop(t));
  }

  update(dt) {
    this.elapsed += dt;
    this.recoilBloom = Math.max(0, this.recoilBloom - dt * 0.28);
    this.screenShake = Math.max(0, this.screenShake - dt * 18);

    // Round state timers
    if (this.roundState === 'playing') {
      this.roundTimer -= dt;
      if (this.roundTimer <= 0) {
        this._handlePlayerDeath('TIME EXPIRED');
      }
    } else if (this.roundState === 'next_level') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.level += 1;
        this._setupRound();
      }
    }

    // Update entities
    for (const e of this.entities) {
      if (!e.alive) continue;
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);
      e.muzzleFlash = Math.max(0, e.muzzleFlash - dt);
      e.recoilOffset = Math.max(0, e.recoilOffset - dt * 26);
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.dashCooldown = Math.max(0, e.dashCooldown - dt);
      e.smokeCooldown = Math.max(0, e.smokeCooldown - dt);
      if (e.knifeSwing > 0) e.knifeSwing = Math.max(0, e.knifeSwing - dt * 9);

      if (e.reloading) {
        e.reloadTimer -= dt;
        if (e.reloadTimer <= 0) {
          e.reloading = false;
          e.ammo[e.weapon] = WEAPONS[e.weapon].magSize;
        }
      }

      if (e.isPlayer) {
        this._updatePlayer(e, dt);
      } else {
        this._updateBot(e, dt);
      }
    }

    // Smooth camera follows player
    if (this.player) {
      const targetX = this.player.x;
      const targetY = this.player.y;
      this.cam.x += (targetX - this.cam.x) * Math.min(1, dt * 8);
      this.cam.y += (targetY - this.cam.y) * Math.min(1, dt * 8);
    }

    // Update tracers, particles, smokes, floating texts
    this.tracers = this.tracers.filter((t) => ((t.life -= dt) > 0));
    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= dt;
      return p.life > 0;
    });
    this.smokes = this.smokes.filter((s) => ((s.life -= dt) > 0));
    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.y -= 28 * dt;
      ft.life -= dt;
      return ft.life > 0;
    });

    // Check round clear
    if (this.roundState === 'playing') {
      const aliveBots = this.entities.filter((e) => !e.isPlayer && e.alive).length;
      if (aliveBots === 0) {
        this.roundState = 'next_level';
        this.stateTimer = 2.6;
        const bonus = 250 + this.level * 50;
        this.score += bonus;
        this.player.stats.score += bonus;
        this._saveHighScore();
        sfx.playRoundWin();
        this.cb.onBanner?.('ROUND CLEARED', `LEVEL ${this.level + 1} INCOMING (+${bonus})`);
      }
    }

    this._emitHUD();
  }

  _updatePlayer(p, dt) {
    let mx = 0;
    let my = 0;
    if (this.keys['w'] || this.keys['arrowup']) my -= 1;
    if (this.keys['s'] || this.keys['arrowdown']) my += 1;
    if (this.keys['a'] || this.keys['arrowleft']) mx -= 1;
    if (this.keys['d'] || this.keys['arrowright']) mx += 1;

    // Combine with mobile touch joystick
    if (Math.abs(this.touchMove.x) > 0.05 || Math.abs(this.touchMove.y) > 0.05) {
      mx = this.touchMove.x;
      my = this.touchMove.y;
    }

    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    const isWalking = Boolean(this.keys['shift']);
    const speed = WEAPONS[p.weapon].speed * (isWalking ? 0.56 : 1.0);
    p.vx = mx * speed;
    p.vy = my * speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    resolveCircleObstacles(p);

    if (len > 0.1) p.walkPhase += dt * (isWalking ? 6 : 12);

    // Aiming: mobile touch aim OR PC mouse
    if (this.touchAim.active) {
      p.angle = Math.atan2(this.touchAim.y, this.touchAim.x);
    } else {
      const worldMouseX = this.mouse.screenX - this.canvas.width / 2 + this.cam.x;
      const worldMouseY = this.mouse.screenY - this.canvas.height / 2 + this.cam.y;
      p.angle = Math.atan2(worldMouseY - p.y, worldMouseX - p.x);
    }

    // Shooting
    const isMoving = len > 0.15 && !isWalking;
    if ((this.mouse.down || this.touchFire) && this.roundState === 'playing') {
      this._tryShoot(p, isMoving);
    }
  }

  _updateBot(bot, dt) {
    if (!this.player || !this.player.alive || this.roundState !== 'playing') return;

    const dx = this.player.x - bot.x;
    const dy = this.player.y - bot.y;
    const dist = Math.hypot(dx, dy);
    const targetAngle = Math.atan2(dy, dx);
    bot.angle = targetAngle;

    const los = hasLineOfSight(bot.x, bot.y, this.player.x, this.player.y);

    // Movement: approach or strafe
    bot.aiStrafeTimer -= dt;
    if (bot.aiStrafeTimer <= 0) {
      bot.aiStrafeTimer = 0.8 + Math.random() * 1.4;
      bot.aiStrafeDir *= -1;
    }

    let mx = 0;
    let my = 0;
    if (!los || dist > 260) {
      mx = Math.cos(targetAngle);
      my = Math.sin(targetAngle);
    }
    // Tactical strafing
    mx += Math.cos(targetAngle + (Math.PI / 2) * bot.aiStrafeDir) * 0.65;
    my += Math.sin(targetAngle + (Math.PI / 2) * bot.aiStrafeDir) * 0.65;

    const len = Math.hypot(mx, my) || 1;
    bot.x += (mx / len) * bot.aiSpeed * dt;
    bot.y += (my / len) * bot.aiSpeed * dt;
    resolveCircleObstacles(bot);
    bot.walkPhase += dt * 9;

    // Shoot when player is in sight
    bot.aiCooldown -= dt;
    if (los && dist < 560 && bot.aiCooldown <= 0) {
      // Check if smoke blocks vision
      const blockedBySmoke = this.smokes.some(
        (s) => Math.hypot(s.x - (bot.x + this.player.x) / 2, s.y - (bot.y + this.player.y) / 2) < s.radius * 0.9
      );
      if (!blockedBySmoke) {
        this._tryShoot(bot, true, bot.aiAccuracy);
        bot.aiCooldown = Math.max(0.22, 0.72 - (this.level - 1) * 0.065) + Math.random() * 0.2;
      }
    }
  }

  _tryShoot(entity, isMoving, overrideSpread = null) {
    if (entity.fireCooldown > 0 || entity.reloading) return;
    const w = WEAPONS[entity.weapon];

    if (w.magSize !== Infinity) {
      if (entity.ammo[entity.weapon] <= 0) {
        this.reloadWeapon(entity);
        return;
      }
      entity.ammo[entity.weapon] -= 1;
    }

    entity.fireCooldown = w.fireRate;
    entity.muzzleFlash = 0.06;
    entity.recoilOffset = entity.weapon === 'rifle' ? 4 : 3;
    if (entity.weapon === 'knife') entity.knifeSwing = Math.PI;

    if (entity.isPlayer) {
      sfx.playShot(entity.weapon);
      this.recoilBloom = Math.min(0.18, this.recoilBloom + 0.025);
      this.screenShake = Math.max(this.screenShake, entity.weapon === 'rifle' ? 3.2 : 2.0);
    }

    // Spread calculation (Valorant-style movement inaccuracy)
    const spreadBase = overrideSpread !== null
      ? overrideSpread
      : w.baseSpread + (isMoving ? w.moveSpread : 0) + (entity.isPlayer ? this.recoilBloom : 0);
    const shotAngle = entity.angle + (Math.random() - 0.5) * spreadBase * 2;

    // Eject brass shell casing particle for guns
    if (entity.weapon !== 'knife') {
      const ejectAngle = entity.angle + Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      this.particles.push({
        x: entity.x + Math.cos(entity.angle) * 10,
        y: entity.y + Math.sin(entity.angle) * 10,
        vx: Math.cos(ejectAngle) * (50 + Math.random() * 30),
        vy: Math.sin(ejectAngle) * (50 + Math.random() * 30),
        life: 0.45,
        maxLife: 0.45,
        color: '#f2c94c',
        size: 2.5,
      });
    }

    // Raycast bullet
    const step = 8;
    const maxDist = w.range;
    let endX = entity.x + Math.cos(shotAngle) * maxDist;
    let endY = entity.y + Math.sin(shotAngle) * maxDist;
    let hitEntity = null;

    for (let d = 14; d < maxDist; d += step) {
      const bx = entity.x + Math.cos(shotAngle) * d;
      const by = entity.y + Math.sin(shotAngle) * d;

      if (entity.weapon !== 'knife' && pointInObstacle(bx, by)) {
        endX = bx;
        endY = by;
        // Wall spark particles
        for (let i = 0; i < 4; i++) {
          this.particles.push({
            x: bx,
            y: by,
            vx: (Math.random() - 0.5) * 110,
            vy: (Math.random() - 0.5) * 110,
            life: 0.2,
            maxLife: 0.2,
            color: '#ffd166',
            size: 2.5,
          });
        }
        break;
      }

      for (const target of this.entities) {
        if (!target.alive || target.id === entity.id) continue;
        // Bots don't friendly-fire each other
        if (!entity.isPlayer && !target.isPlayer) continue;
        if (Math.hypot(bx - target.x, by - target.y) <= target.radius + 3) {
          hitEntity = target;
          endX = bx;
          endY = by;
          break;
        }
      }
      if (hitEntity) break;
    }

    // Tracer line for firearms
    if (entity.weapon !== 'knife') {
      this.tracers.push({
        x1: entity.x + Math.cos(entity.angle) * 20,
        y1: entity.y + Math.sin(entity.angle) * 20,
        x2: endX,
        y2: endY,
        life: 0.08,
        color: entity.isPlayer ? '#ffe28a' : '#ff6b6b',
      });
    }

    // Apply damage
    if (hitEntity) {
      const isHeadshot = Math.random() < (entity.isPlayer ? (isMoving ? 0.16 : 0.34) : 0.08);
      const dmg = Math.round(w.damage * (isHeadshot ? w.hsMult : 1));
      this._damageEntity(hitEntity, dmg, entity, isHeadshot);
    }
  }

  _damageEntity(target, dmg, attacker, isHeadshot) {
    target.hitFlash = 0.1;
    let remaining = dmg;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, Math.ceil(remaining * 0.55));
      target.shield -= absorbed;
      remaining -= absorbed;
    }
    target.hp = Math.max(0, target.hp - remaining);

    // Hit particles
    for (let i = 0; i < 7; i++) {
      this.particles.push({
        x: target.x,
        y: target.y,
        vx: (Math.random() - 0.5) * 140,
        vy: (Math.random() - 0.5) * 140,
        life: 0.25,
        maxLife: 0.25,
        color: isHeadshot ? '#ffea00' : '#ff4655',
        size: 3.5,
      });
    }

    if (attacker.isPlayer) {
      sfx.playHit(isHeadshot);
      this.floatingTexts.push({
        x: target.x,
        y: target.y - 18,
        text: isHeadshot ? `★ ${dmg}` : `${dmg}`,
        color: isHeadshot ? '#ffd166' : '#ece8e1',
        life: 0.65,
      });
    }

    if (target.hp <= 0) {
      target.alive = false;
      target.stats.deaths += 1;
      attacker.stats.kills += 1;
      if (isHeadshot) attacker.stats.headshots += 1;

      const pts = isHeadshot ? 150 : 100;
      attacker.stats.score += pts;
      if (attacker.isPlayer) {
        this.score += pts;
        this._saveHighScore();
        sfx.playKill();
      }

      this.killFeed.unshift({
        killer: attacker.name,
        victim: target.name,
        weapon: WEAPONS[attacker.weapon].name,
        headshot: isHeadshot,
        isPlayerKill: attacker.isPlayer,
        time: this.elapsed,
      });
      if (this.killFeed.length > 5) this.killFeed.pop();

      if (target.isPlayer) {
        this._handlePlayerDeath(`ELIMINATED BY ${attacker.name}`);
      }
    }
  }

  _handlePlayerDeath(reason) {
    this.roundState = 'dead';
    this._saveHighScore();
    this.cb.onGameOver?.({
      reason,
      score: this.score,
      highScore: this.highScore,
      level: this.level,
      kills: this.player?.stats.kills || 0,
      headshots: this.player?.stats.headshots || 0,
    });
  }

  _saveHighScore() {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem('drix_pvp_highscore', String(this.highScore));
    }
  }

  _emitHUD() {
    if (!this.player) return;
    const aliveEnemies = this.entities.filter((e) => !e.isPlayer && e.alive).length;
    this.cb.onHUD?.({
      hp: Math.ceil(this.player.hp),
      shield: Math.ceil(this.player.shield),
      weapon: this.player.weapon,
      weaponName: WEAPONS[this.player.weapon].name,
      ammo: this.player.ammo[this.player.weapon],
      magSize: WEAPONS[this.player.weapon].magSize,
      reloading: this.player.reloading,
      score: this.score,
      highScore: this.highScore,
      level: this.level,
      timer: Math.max(0, Math.ceil(this.roundTimer)),
      aliveEnemies,
      dashCd: Math.ceil(this.player.dashCooldown),
      smokeCd: Math.ceil(this.player.smokeCooldown),
      killFeed: this.killFeed,
      players: this.entities.map((e) => ({
        name: e.name,
        color: e.color,
        isPlayer: e.isPlayer,
        alive: e.alive,
        kills: e.stats.kills,
        deaths: e.stats.deaths,
        headshots: e.stats.headshots,
        score: e.stats.score,
        ping: e.ping,
      })),
    });
  }

  render() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#0f1923';
    ctx.fillRect(0, 0, w, h);

    const shakeX = (Math.random() - 0.5) * this.screenShake * 2;
    const shakeY = (Math.random() - 0.5) * this.screenShake * 2;

    ctx.save();
    ctx.translate(
      Math.round(w / 2 - this.cam.x + shakeX),
      Math.round(h / 2 - this.cam.y + shakeY)
    );
    ctx.imageSmoothingEnabled = false;

    // 1. Market cobblestone floor
    ctx.fillStyle = this.floorPattern || '#c8baa2';
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    // Subtle warm sunlit market vignette on floor
    ctx.fillStyle = 'rgba(255, 232, 185, 0.08)';
    ctx.fillRect(28, 28, MAP_W - 56, MAP_H - 56);

    // Painted tactical site markings / floor callouts
    ctx.font = 'bold 13px "Chakra Petch", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15, 25, 35, 0.22)';
    for (const lbl of MAP_LABELS) {
      ctx.fillText(lbl.text, lbl.x, lbl.y);
    }

    // 2. Obstacles (Walls, Crates, Market Stalls with striped awnings)
    for (const obs of OBSTACLES) {
      // Drop shadow
      ctx.fillStyle = 'rgba(10, 14, 20, 0.34)';
      ctx.fillRect(obs.x + 6, obs.y + 8, obs.w, obs.h);

      if (obs.type === 'wall') {
        ctx.fillStyle = '#25313e';
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
        // Sandstone Valorant trim
        ctx.fillStyle = '#3b4a59';
        ctx.fillRect(obs.x + 2, obs.y + 2, obs.w - 4, obs.h - 4);
        ctx.strokeStyle = '#151e27';
        ctx.lineWidth = 2;
        ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      } else if (obs.type === 'crate') {
        ctx.drawImage(TILE_PATTERNS.crate, obs.x, obs.y, obs.w, obs.h);
      } else if (obs.type === 'stall') {
        // Wooden counter base
        ctx.fillStyle = '#4a3220';
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
        // Striped market awning
        const stripes = 6;
        const sw = obs.w / stripes;
        for (let i = 0; i < stripes; i++) {
          ctx.fillStyle = i % 2 === 0 ? obs.awning : '#ece8e1';
          ctx.fillRect(obs.x + i * sw, obs.y, sw, obs.h - 4);
        }
        ctx.strokeStyle = '#1b1410';
        ctx.lineWidth = 2;
        ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      }
    }

    // 3. Agents (alive)
    for (const e of this.entities) {
      if (!e.alive) continue;
      drawAgent(ctx, e, this.elapsed);

      // Tiny overhead HP bar for bots
      if (!e.isPlayer) {
        const bw = 30;
        const bx = e.x - bw / 2;
        const by = e.y - 24;
        ctx.fillStyle = 'rgba(15,25,35,0.85)';
        ctx.fillRect(bx, by, bw, 4);
        ctx.fillStyle = '#ff4655';
        ctx.fillRect(bx, by, bw * (e.hp / e.maxHp), 4);
        if (e.shield > 0) {
          ctx.fillStyle = '#00e5c4';
          ctx.fillRect(bx, by - 3, bw * (e.shield / e.maxShield), 2);
        }
      }
    }

    // 4. Bullet tracers
    for (const t of this.tracers) {
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.max(0, t.life / 0.08);
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 5. Particles
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 6. Smoke clouds
    for (const s of this.smokes) {
      const alpha = Math.min(0.86, s.life * 0.4);
      ctx.fillStyle = `rgba(38, 52, 66, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(0, 229, 196, ${alpha * 0.6})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // 7. Floating damage / headshot numbers
    ctx.font = 'bold 14px "Chakra Petch", monospace';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / 0.65);
      ctx.fillStyle = '#0f1923';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 8. Tactical Valorant crosshair (on PC mouse)
    if (this.running && !this.paused && !this.touchAim.active) {
      const cx = this.mouse.screenX || w / 2;
      const cy = this.mouse.screenY || h / 2;
      const gap = 5 + this.recoilBloom * 120;
      const len = 7;
      ctx.strokeStyle = '#00e5c4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - gap - len, cy);
      ctx.lineTo(cx - gap, cy);
      ctx.moveTo(cx + gap, cy);
      ctx.lineTo(cx + gap + len, cy);
      ctx.moveTo(cx, cy - gap - len);
      ctx.lineTo(cx, cy - gap);
      ctx.moveTo(cx, cy + gap);
      ctx.lineTo(cx, cy + gap + len);
      ctx.stroke();
      ctx.fillStyle = '#ff4655';
      ctx.fillRect(cx - 1, cy - 1, 2, 2);
    }

    this._renderMinimap();
  }

  _renderMinimap() {
    if (!this.mctx || !this.minimap) return;
    const mc = this.mctx;
    const mw = this.minimap.width;
    const mh = this.minimap.height;
    const sx = mw / MAP_W;
    const sy = mh / MAP_H;

    mc.fillStyle = 'rgba(15, 25, 35, 0.92)';
    mc.fillRect(0, 0, mw, mh);

    mc.fillStyle = '#334556';
    for (const obs of OBSTACLES) {
      mc.fillRect(obs.x * sx, obs.y * sy, Math.max(1, obs.w * sx), Math.max(1, obs.h * sy));
    }

    for (const e of this.entities) {
      if (!e.alive) continue;
      mc.fillStyle = e.isPlayer ? '#00e5c4' : '#ff4655';
      mc.beginPath();
      mc.arc(e.x * sx, e.y * sy, e.isPlayer ? 3.8 : 3, 0, Math.PI * 2);
      mc.fill();
    }
  }
}
