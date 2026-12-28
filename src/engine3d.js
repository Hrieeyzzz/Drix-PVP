import * as THREE from 'three';
import { MAP_W, MAP_H, OBSTACLES, SPAWN_POINTS, resolveCircleObstacles, hasLineOfSight } from './map.js';
import { sfx } from './audio.js';

const WORLD_SCALE = 1 / 20; // 1120x740 -> 56m x 37m compact Market arena
const to3X = (x) => (x - MAP_W / 2) * WORLD_SCALE;
const to3Z = (y) => (y - MAP_H / 2) * WORLD_SCALE;
const to2X = (x) => x / WORLD_SCALE + MAP_W / 2;
const to2Y = (z) => z / WORLD_SCALE + MAP_H / 2;

export const WEAPONS = {
  rifle: {
    id: 'rifle',
    name: 'VANDAL-X',
    damage: 34,
    hsMult: 2.2,
    fireRate: 0.125,
    magSize: 25,
    reloadTime: 1.5,
    baseSpread: 0.008,
    moveSpread: 0.032,
    range: 42,
    speed: 195,
  },
  pistol: {
    id: 'pistol',
    name: 'SHERIFF-P',
    damage: 44,
    hsMult: 2.1,
    fireRate: 0.28,
    magSize: 8,
    reloadTime: 1.1,
    baseSpread: 0.006,
    moveSpread: 0.02,
    range: 36,
    speed: 220,
  },
  knife: {
    id: 'knife',
    name: 'BLADE',
    damage: 70,
    hsMult: 1.5,
    fireRate: 0.42,
    magSize: Infinity,
    reloadTime: 0,
    baseSpread: 0,
    moveSpread: 0,
    range: 2.8,
    speed: 265,
  },
};

const BOT_NAMES = ['JETT-AI', 'VIPER-X', 'OMEN-9', 'REYNA-V', 'CYPHER-0'];
const BOT_COLORS = [0xff4655, 0xe6a82e, 0x9b59b6, 0xff6b35, 0x2ecc71];
const BOT_HEX = ['#ff4655', '#e6a82e', '#9b59b6', '#ff6b35', '#2ecc71'];

function makePixelTexture(drawFn, w = 64, h = 64, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export class GameEngine {
  constructor(canvas, minimapCanvas, callbacks) {
    this.canvas = canvas;
    this.minimap = minimapCanvas;
    this.mctx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    this.cb = callbacks || {};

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
    this.roundState = 'playing';
    this.stateTimer = 0;

    // Entities
    this.player = null;
    this.bots = [];
    this.tracers = [];
    this.smokes = [];
    this.killFeed = [];
    this.recoilBloom = 0;
    this.weaponKick = 0;
    this.muzzleTimer = 0;
    this.bobPhase = 0;

    // First-person camera angles
    this.yaw = -Math.PI / 2;
    this.pitch = 0;
    this.velY = 0;
    this.grounded = true;
    this.pointerLocked = false;

    // Inputs
    this.keys = {};
    this.mouseDown = false;
    this.touchMove = { x: 0, y: 0 };
    this.touchAim = { x: 0, y: 0, active: false };
    this.touchFire = false;

    this._initThree();
    this._buildMap();
    this._buildViewmodel();
    this._bindEvents();
    this.resize();
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8bb6d4); // crisp Mediterranean daylight sky (Ascent feel)
    this.scene.fog = new THREE.FogExp2(0xc4d3df, 0.012);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 160);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;

    // Warm Valorant Market daylight
    const hemi = new THREE.HemisphereLight(0xfff4e0, 0x3b4a59, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d6, 1.15);
    sun.position.set(18, 34, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 90;
    const d = 32;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);

    this.raycaster = new THREE.Raycaster();
  }

  _buildMap() {
    // Pixelated cobblestone floor texture
    const floorTex = makePixelTexture((ctx) => {
      ctx.fillStyle = '#c8baa2';
      ctx.fillRect(0, 0, 64, 64);
      const shades = ['#d1c4ad', '#bfae93', '#c4b49a', '#b6a58a'];
      for (let y = 0; y < 64; y += 16) {
        const off = (y / 16) % 2 === 0 ? 0 : 16;
        for (let x = -16; x < 64; x += 32) {
          ctx.fillStyle = shades[Math.abs((x * 3 + y * 5) >> 3) % shades.length];
          ctx.fillRect(x + off + 1, y + 1, 30, 14);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(x + off + 1, y + 1, 30, 2);
          ctx.fillStyle = 'rgba(55,40,25,0.22)';
          ctx.fillRect(x + off, y, 32, 2);
        }
      }
    }, 64, 64, 18, 12);

    const floorGeo = new THREE.PlaneGeometry(MAP_W * WORLD_SCALE, MAP_H * WORLD_SCALE);
    const floorMat = new THREE.MeshLambertMaterial({ map: floorTex });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Pixelated sandstone wall texture
    const wallTex = makePixelTexture((ctx) => {
      ctx.fillStyle = '#4a5562';
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = '#d5c7b2';
      ctx.fillRect(0, 0, 64, 48);
      for (let y = 0; y < 48; y += 12) {
        ctx.fillStyle = 'rgba(60,50,40,0.18)';
        ctx.fillRect(0, y, 64, 1);
      }
      ctx.fillStyle = '#2d3744';
      ctx.fillRect(0, 48, 64, 16);
      ctx.fillStyle = '#ff4655';
      ctx.fillRect(0, 46, 64, 2);
    }, 64, 64, 1, 1);

    // Pixelated wooden crate texture
    const crateTex = makePixelTexture((ctx) => {
      ctx.fillStyle = '#7e5534';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#996a42';
      ctx.fillRect(2, 2, 28, 28);
      for (let y = 2; y < 30; y += 7) {
        ctx.fillStyle = '#6c472b';
        ctx.fillRect(2, y, 28, 1);
      }
      ctx.strokeStyle = '#5a3a22';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, 4);
      ctx.lineTo(28, 28);
      ctx.stroke();
      ctx.strokeStyle = '#472c18';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 30, 30);
    }, 32, 32, 1, 1);

    this.mapMeshes = [];

    for (const obs of OBSTACLES) {
      const w = obs.w * WORLD_SCALE;
      const d = obs.h * WORLD_SCALE;
      const cx = to3X(obs.x + obs.w / 2);
      const cz = to3Z(obs.y + obs.h / 2);

      if (obs.type === 'wall') {
        const h = 4.2;
        const geo = new THREE.BoxGeometry(w, h, d);
        const mat = new THREE.MeshLambertMaterial({ map: wallTex });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cx, h / 2, cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.mapMeshes.push(mesh);
      } else if (obs.type === 'crate') {
        const h = 1.65;
        const geo = new THREE.BoxGeometry(w, h, d);
        const mat = new THREE.MeshLambertMaterial({ map: crateTex });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cx, h / 2, cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.mapMeshes.push(mesh);
      } else if (obs.type === 'stall') {
        // Wooden counter
        const counterGeo = new THREE.BoxGeometry(w, 1.15, d);
        const counterMat = new THREE.MeshLambertMaterial({ color: 0x5c3d24 });
        const counter = new THREE.Mesh(counterGeo, counterMat);
        counter.position.set(cx, 0.575, cz);
        counter.castShadow = true;
        counter.receiveShadow = true;
        this.scene.add(counter);
        this.mapMeshes.push(counter);

        // Striped market awning overhead
        const awningHex = obs.awning || '#ff4655';
        const awningTex = makePixelTexture((ctx) => {
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = i % 2 === 0 ? awningHex : '#ece8e1';
            ctx.fillRect(i * 8, 0, 8, 32);
          }
        }, 64, 32, 1, 1);
        const awningGeo = new THREE.BoxGeometry(w + 0.4, 0.16, d + 0.6);
        const awningMat = new THREE.MeshLambertMaterial({ map: awningTex });
        const awning = new THREE.Mesh(awningGeo, awningMat);
        awning.position.set(cx, 3.05, cz);
        awning.rotation.x = 0.08;
        awning.castShadow = true;
        this.scene.add(awning);

        // 4 corner wooden posts
        const postGeo = new THREE.BoxGeometry(0.14, 2.0, 0.14);
        const postMat = new THREE.MeshLambertMaterial({ color: 0x3b2615 });
        const pxOff = w / 2 - 0.15;
        const pzOff = d / 2 - 0.15;
        [
          [-pxOff, -pzOff],
          [pxOff, -pzOff],
          [-pxOff, pzOff],
          [pxOff, pzOff],
        ].forEach(([ox, oz]) => {
          const post = new THREE.Mesh(postGeo, postMat);
          post.position.set(cx + ox, 2.1, cz + oz);
          this.scene.add(post);
        });
      }
    }
  }

  _buildViewmodel() {
    this.viewmodel = new THREE.Group();
    this.camera.add(this.viewmodel);

    // 1. VANDAL-X Rifle (pixelated realistic blocky rifle)
    const rifle = new THREE.Group();
    const darkMetal = new THREE.MeshLambertMaterial({ color: 0x26313d });
    const lightMetal = new THREE.MeshLambertMaterial({ color: 0x566778 });
    const wood = new THREE.MeshLambertMaterial({ color: 0x5a3b26 });
    const accent = new THREE.MeshBasicMaterial({ color: 0xff4655 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.55), darkMetal);
    body.position.set(0, 0, -0.2);
    rifle.add(body);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.42), lightMetal);
    rail.position.set(0, 0.075, -0.22);
    rifle.add(rail);

    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.38), lightMetal);
    barrel.position.set(0, 0.02, -0.62);
    rifle.add(barrel);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.18, 0.09), darkMetal);
    mag.position.set(0, -0.14, -0.28);
    mag.rotation.x = 0.2;
    rifle.add(mag);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.24), wood);
    stock.position.set(0, -0.02, 0.16);
    rifle.add(stock);

    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.045, 0.06), accent);
    optic.position.set(0, 0.11, -0.12);
    rifle.add(optic);

    rifle.position.set(0.28, -0.26, -0.35);
    this.viewmodel.add(rifle);

    // 2. SHERIFF-P Pistol
    const pistol = new THREE.Group();
    const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.08, 0.32), lightMetal);
    pSlide.position.set(0, 0.02, -0.2);
    pistol.add(pSlide);
    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.16, 0.08), wood);
    pGrip.position.set(0, -0.09, -0.08);
    pGrip.rotation.x = 0.25;
    pistol.add(pGrip);
    pistol.position.set(0.26, -0.24, -0.32);
    pistol.visible = false;
    this.viewmodel.add(pistol);

    // 3. Tactical BLADE Knife
    const knife = new THREE.Group();
    const kHandle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.16), accent);
    kHandle.position.set(0, 0, -0.1);
    knife.add(kHandle);
    const kBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.055, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xe2ebf5 })
    );
    kBlade.position.set(0, 0.01, -0.3);
    knife.add(kBlade);
    knife.position.set(0.28, -0.24, -0.28);
    knife.rotation.y = 0.25;
    knife.visible = false;
    this.viewmodel.add(knife);

    // Muzzle flash
    this.muzzleFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    this.muzzleFlash.position.set(0.28, -0.23, -1.12);
    this.muzzleFlash.visible = false;
    this.viewmodel.add(this.muzzleFlash);

    this.weaponModels = { rifle, pistol, knife };
  }

  _createBotMesh(colorHex) {
    const group = new THREE.Group();

    const vestMat = new THREE.MeshLambertMaterial({ color: 0x1a2530 });
    const accentMat = new THREE.MeshLambertMaterial({ color: colorHex });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0xff4655 });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0x3b4856 });

    // Legs
    const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.24);
    const legL = new THREE.Mesh(legGeo, vestMat);
    legL.position.set(-0.16, 0.36, 0);
    legL.userData.isHead = false;
    const legR = new THREE.Mesh(legGeo, vestMat);
    legR.position.set(0.16, 0.36, 0);
    legR.userData.isHead = false;
    group.add(legL, legR);

    // Torso / Plate carrier
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), vestMat);
    torso.position.set(0, 1.08, 0);
    torso.castShadow = true;
    torso.userData.isHead = false;
    group.add(torso);

    // Accent shoulder pads
    const padGeo = new THREE.BoxGeometry(0.18, 0.2, 0.38);
    const padL = new THREE.Mesh(padGeo, accentMat);
    padL.position.set(-0.36, 1.32, 0);
    const padR = new THREE.Mesh(padGeo, accentMat);
    padR.position.set(0.36, 1.32, 0);
    group.add(padL, padR);

    // Head / Helmet (HEADSHOT HITBOX)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), accentMat);
    head.position.set(0, 1.66, 0);
    head.castShadow = true;
    head.userData.isHead = true;
    group.add(head);

    // Glowing visor
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), visorMat);
    visor.position.set(0, 1.68, 0.2);
    visor.userData.isHead = true;
    group.add(visor);

    // Gun held in front
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.65), skinMat);
    gun.position.set(0.28, 1.12, 0.42);
    group.add(gun);

    // Floating overhead HP bar
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x0f1923, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 2.15, 0);
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.71, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xff4655, side: THREE.DoubleSide })
    );
    hpFill.position.set(0, 2.15, 0.01);
    group.add(hpBg, hpFill);

    return { group, head, torso, legL, legR, hpBg, hpFill };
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
      if (k === ' ' && this.grounded) {
        this.velY = 6.2;
        this.grounded = false;
      }
      if (k === 'tab') this.cb.onScoreboard?.(true);
      if (k === 'escape') this.cb.onPauseToggle?.();
    });

    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = false;
      if (k === 'tab') this.cb.onScoreboard?.(false);
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.running || this.paused) return;
      if (this.pointerLocked) {
        this.yaw -= e.movementX * 0.0022;
        this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - e.movementY * 0.0022));
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.running && !this.paused) {
        sfx.init();
        if (!this.pointerLocked && this.canvas.requestPointerLock) {
          this.canvas.requestPointerLock();
        }
        this.mouseDown = true;
      }
    });

    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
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
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  _clearDynamic() {
    for (const b of this.bots) this.scene.remove(b.mesh.group);
    this.bots = [];
    for (const t of this.tracers) this.scene.remove(t.line);
    this.tracers = [];
    for (const s of this.smokes) this.scene.remove(s.mesh);
    this.smokes = [];
  }

  _setupRound() {
    this._clearDynamic();
    this.roundTimer = Math.max(45, 95 - (this.level - 1) * 5);
    this.roundState = 'playing';
    this.stateTimer = 0;
    this.recoilBloom = 0;

    const sp0 = SPAWN_POINTS[0];
    this.player = {
      id: 'player',
      name: this.playerName,
      isPlayer: true,
      x: sp0.x,
      y: sp0.y,
      radius: 14,
      hp: 100,
      maxHp: 100,
      shield: Math.min(50, 25 + (this.level - 1) * 5),
      alive: true,
      color: this.playerColor,
      weapon: 'rifle',
      ammo: { rifle: WEAPONS.rifle.magSize, pistol: WEAPONS.pistol.magSize, knife: Infinity },
      reloading: false,
      reloadTimer: 0,
      fireCooldown: 0,
      dashCooldown: 0,
      smokeCooldown: 0,
      stats: this.player?.stats || { kills: 0, deaths: 0, headshots: 0, score: 0 },
      ping: 14,
    };
    this.yaw = -Math.PI / 2;
    this.pitch = 0;
    this.velY = 0;
    this.grounded = true;
    this.switchWeapon(this.player, 'rifle');

    const botCount = this.maxPlayers - 1;
    for (let i = 0; i < botCount; i++) {
      const sp = SPAWN_POINTS[(i + 1) % SPAWN_POINTS.length];
      const botHp = 90 + Math.min(45, (this.level - 1) * 10);
      const botShield = this.level >= 2 ? Math.min(50, (this.level - 1) * 12) : 0;
      const mesh = this._createBotMesh(BOT_COLORS[i % BOT_COLORS.length]);
      this.scene.add(mesh.group);

      const bot = {
        id: `bot-${i}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        isPlayer: false,
        color: BOT_HEX[i % BOT_HEX.length],
        x: sp.x + (Math.random() - 0.5) * 18,
        y: sp.y + (Math.random() - 0.5) * 18,
        radius: 14,
        hp: botHp,
        maxHp: botHp,
        shield: botShield,
        alive: true,
        mesh,
        aiSpeed: Math.min(185, 105 + (this.level - 1) * 15),
        aiCooldown: 0.7 + Math.random() * 0.6,
        aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
        aiStrafeTimer: 1 + Math.random() * 1.5,
        walkPhase: Math.random() * 6,
        stats: { kills: 0, deaths: 0, headshots: 0, score: 0 },
        ping: 12 + Math.floor(Math.random() * 32),
      };
      mesh.group.position.set(to3X(bot.x), 0, to3Z(bot.y));
      this.bots.push(bot);
    }

    this.cb.onBanner?.(`LEVEL ${this.level}`, `ELIMINATE ${botCount} HOSTILES`);
    this._emitHUD();
  }

  switchWeapon(entity, weaponId) {
    if (!entity || !entity.alive || !WEAPONS[weaponId]) return;
    entity.weapon = weaponId;
    entity.reloading = false;
    entity.reloadTimer = 0;
    if (entity.isPlayer && this.weaponModels) {
      Object.entries(this.weaponModels).forEach(([k, m]) => {
        m.visible = k === weaponId;
      });
    }
    this._emitHUD();
  }

  reloadWeapon(entity) {
    if (!entity || !entity.alive || entity.reloading) return;
    const w = WEAPONS[entity.weapon];
    if (!w || w.magSize === Infinity || entity.ammo[entity.weapon] >= w.magSize) return;
    entity.reloading = true;
    entity.reloadTimer = w.reloadTime;
    if (entity.isPlayer) sfx.playReload();
  }

  useDash() {
    const p = this.player;
    if (!p || !p.alive || p.dashCooldown > 0 || this.roundState !== 'playing') return;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    for (let i = 0; i < 6; i++) {
      p.x += fwdX * 15;
      p.y += fwdZ * 15;
      resolveCircleObstacles(p);
    }
    p.dashCooldown = 6;
    sfx.playDash();
  }

  useSmoke() {
    const p = this.player;
    if (!p || !p.alive || p.smokeCooldown > 0 || this.roundState !== 'playing') return;
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const sx = to3X(p.x) + fwdX * 8;
    const sz = to3Z(p.y) + fwdZ * 8;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 12, 10),
      new THREE.MeshLambertMaterial({ color: 0x2f3e4e, transparent: true, opacity: 0.86 })
    );
    mesh.position.set(sx, 1.8, sz);
    this.scene.add(mesh);
    this.smokes.push({ mesh, life: 8.5 });
    p.smokeCooldown = 10;
    sfx.playSmoke();
  }

  _loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (!this.paused) this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this._renderMinimap();
    this.rafId = requestAnimationFrame((t) => this._loop(t));
  }

  update(dt) {
    this.elapsed += dt;
    this.recoilBloom = Math.max(0, this.recoilBloom - dt * 0.1);
    this.weaponKick = Math.max(0, this.weaponKick - dt * 0.6);
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleFlash.visible = this.muzzleTimer > 0;
    }

    if (this.roundState === 'playing') {
      this.roundTimer -= dt;
      if (this.roundTimer <= 0) this._handlePlayerDeath('TIME EXPIRED');
    } else if (this.roundState === 'next_level') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.level += 1;
        this._setupRound();
      }
    }

    this._updatePlayer(dt);
    this._updateBots(dt);

    // Tracers & smokes cleanup
    this.tracers = this.tracers.filter((t) => {
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        return false;
      }
      return true;
    });
    this.smokes = this.smokes.filter((s) => {
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        return false;
      }
      return true;
    });

    // Check round clear
    if (this.roundState === 'playing' && this.bots.every((b) => !b.alive)) {
      this.roundState = 'next_level';
      this.stateTimer = 2.6;
      const bonus = 250 + this.level * 50;
      this.score += bonus;
      this.player.stats.score += bonus;
      this._saveHighScore();
      sfx.playRoundWin();
      this.cb.onBanner?.('ROUND CLEARED', `LEVEL ${this.level + 1} INCOMING (+${bonus})`);
    }

    this._emitHUD();
  }

  _updatePlayer(dt) {
    const p = this.player;
    if (!p || !p.alive) return;

    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.smokeCooldown = Math.max(0, p.smokeCooldown - dt);

    if (p.reloading) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        p.reloading = false;
        p.ammo[p.weapon] = WEAPONS[p.weapon].magSize;
      }
    }

    // Touch aiming
    if (this.touchAim.active) {
      this.yaw -= this.touchAim.x * 2.4 * dt;
      this.pitch = Math.max(-0.9, Math.min(0.9, this.pitch - this.touchAim.y * 1.4 * dt));
    }

    // Movement input
    let f = 0;
    let s = 0;
    if (this.keys['w'] || this.keys['arrowup']) f += 1;
    if (this.keys['s'] || this.keys['arrowdown']) f -= 1;
    if (this.keys['d'] || this.keys['arrowright']) s += 1;
    if (this.keys['a'] || this.keys['arrowleft']) s -= 1;

    if (Math.abs(this.touchMove.x) > 0.05 || Math.abs(this.touchMove.y) > 0.05) {
      s = this.touchMove.x;
      f = -this.touchMove.y;
    }

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let mx = fwdX * f + rightX * s;
    let mz = fwdZ * f + rightZ * s;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    const walking = Boolean(this.keys['shift']);
    const speed = WEAPONS[p.weapon].speed * (walking ? 0.58 : 1);
    p.x += mx * speed * dt;
    p.y += mz * speed * dt;
    resolveCircleObstacles(p);

    // Jump physics
    this.velY -= 16 * dt;
    const baseEye = 1.65;
    let eyeY = this.camera.position.y + this.velY * dt;
    if (eyeY <= baseEye) {
      eyeY = baseEye;
      this.velY = 0;
      this.grounded = true;
    }

    this.camera.position.set(to3X(p.x), eyeY, to3Z(p.y));
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    // Weapon bob & recoil kick
    const moving = len > 0.1;
    if (moving) this.bobPhase += dt * (walking ? 6 : 11);
    const bobY = moving ? Math.sin(this.bobPhase) * 0.012 : 0;
    const bobX = moving ? Math.cos(this.bobPhase * 0.5) * 0.008 : 0;
    this.viewmodel.position.set(bobX, bobY, this.weaponKick * 0.08);
    this.viewmodel.rotation.x = this.weaponKick * 0.18;

    // Fire
    if ((this.mouseDown || this.touchFire) && this.roundState === 'playing') {
      this._playerShoot(moving && !walking);
    }
  }

  _playerShoot(isMoving) {
    const p = this.player;
    if (p.fireCooldown > 0 || p.reloading) return;
    const w = WEAPONS[p.weapon];
    if (w.magSize !== Infinity) {
      if (p.ammo[p.weapon] <= 0) {
        this.reloadWeapon(p);
        return;
      }
      p.ammo[p.weapon] -= 1;
    }

    p.fireCooldown = w.fireRate;
    this.weaponKick = p.weapon === 'rifle' ? 0.85 : 0.65;
    if (p.weapon !== 'knife') this.muzzleTimer = 0.05;
    sfx.playShot(p.weapon);

    const spread = w.baseSpread + (isMoving ? w.moveSpread : 0) + this.recoilBloom;
    this.recoilBloom = Math.min(0.055, this.recoilBloom + 0.007);

    const aimX = (Math.random() - 0.5) * spread * 2;
    const aimY = (Math.random() - 0.5) * spread * 2;
    this.raycaster.setFromCamera(new THREE.Vector2(aimX, aimY), this.camera);
    this.raycaster.far = w.range;

    const botTargets = [];
    for (const b of this.bots) {
      if (!b.alive) continue;
      botTargets.push(b.mesh.head, b.mesh.torso, b.mesh.legL, b.mesh.legR);
    }

    const hits = this.raycaster.intersectObjects([...botTargets, ...this.mapMeshes], false);
    let endPoint = this.raycaster.ray.origin.clone().add(this.raycaster.ray.direction.clone().multiplyScalar(w.range));

    if (hits.length > 0) {
      const hit = hits[0];
      endPoint = hit.point;
      const obj = hit.object;
      const bot = this.bots.find((b) =>
        b.alive && [b.mesh.head, b.mesh.torso, b.mesh.legL, b.mesh.legR].includes(obj)
      );
      if (bot) {
        const isHeadshot = Boolean(obj.userData.isHead);
        const dmg = Math.round(w.damage * (isHeadshot ? w.hsMult : 1));
        this._damageBot(bot, dmg, isHeadshot);
      }
    }

    if (p.weapon !== 'knife') {
      const start = this.camera.position.clone().add(new THREE.Vector3(0, -0.15, 0));
      const geo = new THREE.BufferGeometry().setFromPoints([start, endPoint]);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe28a }));
      this.scene.add(line);
      this.tracers.push({ line, life: 0.07 });
    }
  }

  _damageBot(bot, dmg, isHeadshot) {
    let remaining = dmg;
    if (bot.shield > 0) {
      const absorbed = Math.min(bot.shield, Math.ceil(remaining * 0.55));
      bot.shield -= absorbed;
      remaining -= absorbed;
    }
    bot.hp = Math.max(0, bot.hp - remaining);
    bot.mesh.hpFill.scale.x = Math.max(0.001, bot.hp / bot.maxHp);
    sfx.playHit(isHeadshot);

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.stats.deaths += 1;
      bot.mesh.group.visible = false;
      this.player.stats.kills += 1;
      if (isHeadshot) this.player.stats.headshots += 1;
      const pts = isHeadshot ? 150 : 100;
      this.score += pts;
      this.player.stats.score += pts;
      this._saveHighScore();
      sfx.playKill();

      this.killFeed.unshift({
        killer: this.player.name,
        victim: bot.name,
        weapon: WEAPONS[this.player.weapon].name,
        headshot: isHeadshot,
        isPlayerKill: true,
      });
      if (this.killFeed.length > 5) this.killFeed.pop();
    }
  }

  _updateBots(dt) {
    if (!this.player?.alive || this.roundState !== 'playing') return;

    for (const bot of this.bots) {
      if (!bot.alive) continue;

      const dx = this.player.x - bot.x;
      const dy = this.player.y - bot.y;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const los = hasLineOfSight(bot.x, bot.y, this.player.x, this.player.y);

      bot.aiStrafeTimer -= dt;
      if (bot.aiStrafeTimer <= 0) {
        bot.aiStrafeTimer = 0.8 + Math.random() * 1.4;
        bot.aiStrafeDir *= -1;
      }

      let mx = (!los || dist > 250) ? Math.cos(angle) : 0;
      let my = (!los || dist > 250) ? Math.sin(angle) : 0;
      mx += Math.cos(angle + (Math.PI / 2) * bot.aiStrafeDir) * 0.65;
      my += Math.sin(angle + (Math.PI / 2) * bot.aiStrafeDir) * 0.65;

      const len = Math.hypot(mx, my) || 1;
      bot.x += (mx / len) * bot.aiSpeed * dt;
      bot.y += (my / len) * bot.aiSpeed * dt;
      resolveCircleObstacles(bot);

      bot.walkPhase += dt * 9;
      bot.mesh.legL.rotation.x = Math.sin(bot.walkPhase) * 0.45;
      bot.mesh.legR.rotation.x = -Math.sin(bot.walkPhase) * 0.45;
      bot.mesh.group.position.set(to3X(bot.x), 0, to3Z(bot.y));
      bot.mesh.group.lookAt(to3X(this.player.x), 0, to3Z(this.player.y));

      // Bot shooting at player
      bot.aiCooldown -= dt;
      if (los && dist < 540 && bot.aiCooldown <= 0) {
        bot.aiCooldown = Math.max(0.28, 0.9 - (this.level - 1) * 0.07) + Math.random() * 0.25;
        const hitChance = Math.min(0.68, 0.24 + (this.level - 1) * 0.06);
        if (Math.random() < hitChance) {
          const dmg = 8 + Math.min(10, (this.level - 1) * 2);
          let rem = dmg;
          if (this.player.shield > 0) {
            const abs = Math.min(this.player.shield, Math.ceil(rem * 0.5));
            this.player.shield -= abs;
            rem -= abs;
          }
          this.player.hp = Math.max(0, this.player.hp - rem);
          if (this.player.hp <= 0) {
            this.player.alive = false;
            this.player.stats.deaths += 1;
            bot.stats.kills += 1;
            this._handlePlayerDeath(`ELIMINATED BY ${bot.name}`);
          }
        }
      }
    }
  }

  _handlePlayerDeath(reason) {
    this.roundState = 'dead';
    this._saveHighScore();
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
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
    const aliveEnemies = this.bots.filter((b) => b.alive).length;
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
      players: [this.player, ...this.bots].map((e) => ({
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

  _renderMinimap() {
    if (!this.mctx || !this.minimap || !this.player) return;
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

    for (const b of this.bots) {
      if (!b.alive) continue;
      mc.fillStyle = '#ff4655';
      mc.beginPath();
      mc.arc(b.x * sx, b.y * sy, 3, 0, Math.PI * 2);
      mc.fill();
    }

    mc.fillStyle = '#00e5c4';
    mc.beginPath();
    mc.arc(this.player.x * sx, this.player.y * sy, 3.8, 0, Math.PI * 2);
    mc.fill();
  }
}
