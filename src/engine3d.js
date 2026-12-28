import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MAP_W, MAP_H, MAPS, resolveCircleObstacles, hasLineOfSight } from './data/maps.js';
import { WEAPONS } from './data/weapons.js';
import { createConcreteFloorPBR, createWallPBR, createContainerPBR, createCratePBR } from './data/textures.js';
import { sfx } from './audio.js';

const WORLD_SCALE = 1 / 20;
const to3X = (x) => (x - MAP_W / 2) * WORLD_SCALE;
const to3Z = (y) => (y - MAP_H / 2) * WORLD_SCALE;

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

    this.mode = 'deathmatch'; // deathmatch | tdm | ffa | practice
    this.mapId = 'drx77';
    this.currentMap = MAPS.drx77;
    this.settings = { fov: 75, mouseSens: 1.0, adsSens: 0.65, mobileSens: 1.0, shadows: true, graphics: 'high', cameraShake: true };

    this.running = false;
    this.inLobby = true;
    this.paused = false;
    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.fps = 60;

    // Match state
    this.roomCode = 'DRX-77';
    this.maxPlayers = 6;
    this.playerName = 'AGENT-1';
    this.playerColor = '#00e5c4';
    this.primaryWeapon = 'vandal';
    this.secondaryWeapon = 'pistol';
    this.killLimit = 15;
    this.matchTime = 120;
    this.roundTimer = 120;
    this.score = 0;
    this.teamScores = { blue: 0, red: 0 };
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.matchStartTime = 0;

    // Entities
    this.player = null;
    this.bots = [];
    this.tracers = [];
    this.smokes = [];
    this.killFeed = [];
    this.mapMeshes = [];
    this.mapGroup = new THREE.Group();

    // Camera / Movement state
    this.yaw = -Math.PI / 2;
    this.pitch = 0;
    this.velY = 0;
    this.grounded = true;
    this.crouching = false;
    this.sliding = false;
    this.slideTimer = 0;
    this.ads = false;
    this.eyeY = 1.65;
    this.recoilBloom = 0;
    this.weaponKick = 0;
    this.muzzleTimer = 0;
    this.bobPhase = 0;
    this.damageFlash = 0;
    this.hitMarkerTimer = 0;
    this.hitMarkerHead = false;
    this.pointerLocked = false;

    // Inputs
    this.keys = {};
    this.mouseDown = false;
    this.touchMove = { x: 0, y: 0 };
    this.touchLookDelta = { x: 0, y: 0 };
    this.touchFire = false;
    this.touchSprint = false;
    this.touchCrouch = false;

    this._initThree();
    this._buildViewmodel();
    this.loadMap('drx77');
    this._bindEvents();
    this.resize();

    // Start live 3D lobby render loop
    this.lastTime = performance.now();
    this._loop(this.lastTime);
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.add(this.mapGroup);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 180);
    this.scene.add(this.camera);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    // Real-time PBR environment reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Dynamic muzzle flash light
    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 12);
    this.muzzleLight.position.set(0.28, -0.15, -1.2);
    this.camera.add(this.muzzleLight);

    this.hemiLight = new THREE.HemisphereLight(0xfff4e0, 0x3b4a59, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.15);
    this.sunLight.position.set(18, 34, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    this.raycaster = new THREE.Raycaster();
  }

  applySettings(s) {
    this.settings = { ...this.settings, ...s };
    const pr = s.graphics === 'low' ? 0.75 : s.graphics === 'medium' ? 1.0 : s.graphics === 'ultra' ? Math.min(window.devicePixelRatio || 1, 2) : 1.25;
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = Boolean(s.shadows && s.graphics !== 'low');
    this.sunLight.castShadow = this.renderer.shadowMap.enabled;
  }

  loadMap(mapId) {
    const map = MAPS[mapId] || MAPS.drx77;
    this.mapId = map.id;
    this.currentMap = map;

    while (this.mapGroup.children.length) this.mapGroup.remove(this.mapGroup.children[0]);
    this.mapMeshes = [];

    this.scene.background = new THREE.Color(map.sky);
    this.scene.fog = new THREE.FogExp2(map.fog, map.fogDensity);
    this.hemiLight.color.setHex(map.hemiSky);
    this.hemiLight.groundColor.setHex(map.hemiGround);
    this.sunLight.color.setHex(map.sunColor);
    this.sunLight.intensity = map.sunIntensity;

    // Procedural PBR floor texture (Albedo + Bump)
    const floorPBR = createConcreteFloorPBR(map.floorBase, map.floorAlt, 14, 10);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_W * WORLD_SCALE, MAP_H * WORLD_SCALE),
      new THREE.MeshStandardMaterial({
        map: floorPBR.map,
        bumpMap: floorPBR.bumpMap,
        bumpScale: 0.04,
        roughness: map.id === 'neon' ? 0.35 : 0.85,
        metalness: map.id === 'neon' ? 0.45 : 0.05,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.mapGroup.add(floor);

    const wallPBR = createWallPBR(map.wallTop, map.wallTrim);
    const cratePBR = createCratePBR(map.id === 'neon');
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallPBR.map,
      bumpMap: wallPBR.bumpMap,
      bumpScale: 0.05,
      roughness: 0.78,
      metalness: 0.14,
    });
    const crateMat = new THREE.MeshStandardMaterial({
      map: cratePBR.map,
      bumpMap: cratePBR.bumpMap,
      bumpScale: 0.06,
      roughness: map.id === 'neon' ? 0.4 : 0.82,
      metalness: map.id === 'neon' ? 0.55 : 0.08,
    });

    for (const obs of map.obstacles) {
      const w = obs.w * WORLD_SCALE;
      const d = obs.h * WORLD_SCALE;
      const cx = to3X(obs.x + obs.w / 2);
      const cz = to3Z(obs.y + obs.h / 2);

      if (obs.type === 'wall') {
        const h = 4.2;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
        mesh.position.set(cx, h / 2, cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.mapGroup.add(mesh);
        this.mapMeshes.push(mesh);
      } else if (obs.type === 'crate') {
        const h = 1.65;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crateMat);
        mesh.position.set(cx, h / 2, cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.mapGroup.add(mesh);
        this.mapMeshes.push(mesh);
      } else if (obs.type === 'container') {
        const h = 2.9;
        const cPBR = createContainerPBR(obs.color || '#b3392e');
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          new THREE.MeshStandardMaterial({
            map: cPBR.map,
            bumpMap: cPBR.bumpMap,
            bumpScale: 0.08,
            roughness: 0.42,
            metalness: 0.68,
          })
        );
        mesh.position.set(cx, h / 2, cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.mapGroup.add(mesh);
        this.mapMeshes.push(mesh);
      } else if (obs.type === 'stall') {
        const counter = new THREE.Mesh(
          new THREE.BoxGeometry(w, 1.15, d),
          crateMat
        );
        counter.position.set(cx, 0.575, cz);
        counter.castShadow = true;
        this.mapGroup.add(counter);
        this.mapMeshes.push(counter);

        const awningHex = obs.awning || '#ff4655';
        const awningTex = makePixelTexture((ctx) => {
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = i % 2 === 0 ? awningHex : '#ece8e1';
            ctx.fillRect(i * 8, 0, 8, 32);
          }
        }, 64, 32, 1, 1);
        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.4, 0.16, d + 0.6),
          new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.85, metalness: 0.05 })
        );
        awning.position.set(cx, 3.05, cz);
        awning.rotation.x = 0.08;
        this.mapGroup.add(awning);
      }
    }
  }

  _buildViewmodel() {
    this.viewmodel = new THREE.Group();
    this.camera.add(this.viewmodel);
    this.weaponModels = {};

    const steelMat = (color = 0x2b3642) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.85, flatShading: true });
    const polymerMat = (color = 0x1a2028) =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.12, flatShading: true });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.68, metalness: 0.08, flatShading: true });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0x9fb0c2, roughness: 0.18, metalness: 0.94, flatShading: true });

    const buildGun = (cfg) => {
      const g = new THREE.Group();
      const bodyM = steelMat(cfg.color);
      const darkM = polymerMat(0x161c23);
      const accM = new THREE.MeshStandardMaterial({
        color: cfg.accent,
        emissive: cfg.accent,
        emissiveIntensity: 1.1,
        roughness: 0.25,
        metalness: 0.7,
        flatShading: true,
      });

      if (cfg.id === 'knife') {
        const pommel = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.04), darkM);
        pommel.position.set(0, 0, -0.02);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.048, 0.15), accM);
        handle.position.set(0, 0, -0.11);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.068, 0.02), chromeMat);
        guard.position.set(0, 0, -0.19);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.05, 0.3), chromeMat);
        blade.position.set(0, 0.01, -0.35);
        g.add(pommel, handle, guard, blade);
        g.position.set(0.28, -0.24, -0.28);
        g.rotation.y = 0.24;
      } else {
        const isSniper = cfg.id === 'sniper';
        const isPistol = cfg.id === 'pistol';
        const isShotgun = cfg.id === 'shotgun';
        const isSmg = cfg.id === 'smg';
        const isPhantom = cfg.id === 'phantom';

        const len = isSniper ? 0.72 : isPistol ? 0.3 : isSmg ? 0.4 : isShotgun ? 0.56 : 0.52;

        // Main receiver
        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.115, len), bodyM);
        receiver.position.set(0, 0, -len * 0.42);
        g.add(receiver);

        // Top Picatinny rail
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, len * 0.88), darkM);
        rail.position.set(0, 0.068, -len * 0.44);
        g.add(rail);

        // Ejection port / bolt highlight
        const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.036, 0.1), chromeMat);
        bolt.position.set(0.05, 0.018, -len * 0.35);
        g.add(bolt);

        // Angled pistol grip
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 0.07), darkM);
        grip.position.set(0, -0.1, -0.06);
        grip.rotation.x = 0.32;
        g.add(grip);

        // Buttstock (for rifles / sniper / shotgun)
        if (!isPistol) {
          const stock = new THREE.Mesh(
            new THREE.BoxGeometry(0.072, 0.105, isSniper ? 0.28 : 0.22),
            cfg.id === 'vandal' ? woodMat : darkM
          );
          stock.position.set(0, -0.02, 0.12);
          g.add(stock);
        }

        // Handguard / Shroud
        if (!isPistol) {
          const hgLen = isSniper ? 0.36 : isShotgun ? 0.28 : 0.24;
          const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, hgLen), darkM);
          handguard.position.set(0, -0.005, -len * 0.85 - hgLen * 0.22);
          g.add(handguard);
        }

        // Barrel + Muzzle Brake / Suppressor
        const bLen = isSniper ? 0.56 : isPhantom ? 0.34 : isPistol ? 0.1 : isShotgun ? 0.32 : 0.28;
        const barrel = new THREE.Mesh(new THREE.BoxGeometry(isShotgun ? 0.052 : 0.036, isShotgun ? 0.052 : 0.036, bLen), chromeMat);
        barrel.position.set(0, 0.022, -len * 0.9 - bLen * 0.45);
        g.add(barrel);

        const muzzle = new THREE.Mesh(
          new THREE.BoxGeometry(isPhantom ? 0.058 : 0.054, isPhantom ? 0.058 : 0.054, isPhantom ? 0.18 : 0.07),
          darkM
        );
        muzzle.position.set(0, 0.022, -len * 0.9 - bLen * 0.95);
        g.add(muzzle);

        // Magazine (unique per weapon)
        if (isShotgun) {
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 8), darkM);
          drum.rotation.z = Math.PI / 2;
          drum.position.set(0, -0.1, -len * 0.48);
          g.add(drum);
        } else if (!isPistol) {
          const mag = new THREE.Mesh(
            new THREE.BoxGeometry(0.048, isSmg ? 0.19 : 0.17, 0.082),
            darkM
          );
          mag.position.set(0, -0.125, -len * 0.52);
          mag.rotation.x = isSmg ? 0.08 : 0.22;
          g.add(mag);
        }

        // Optic / Sniper Scope
        if (isSniper) {
          const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 8), darkM);
          scope.rotation.x = Math.PI / 2;
          scope.position.set(0, 0.115, -len * 0.36);
          const lens = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.015), accM);
          lens.position.set(0, 0.115, -len * 0.12);
          g.add(scope, lens);
        } else {
          const sightFrame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.08), darkM);
          sightFrame.position.set(0, 0.095, -len * 0.22);
          const dot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.022), accM);
          dot.position.set(0, 0.098, -len * 0.18);
          g.add(sightFrame, dot);
        }

        g.position.set(0.28, -0.25, -0.32);
      }
      g.visible = false;
      this.viewmodel.add(g);
      return g;
    };

    Object.values(WEAPONS).forEach((w) => {
      this.weaponModels[w.id] = buildGun(w);
    });

    this.muzzleFlash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe066 })
    );
    this.muzzleFlash.position.set(0.28, -0.22, -1.05);
    this.muzzleFlash.visible = false;
    this.viewmodel.add(this.muzzleFlash);
  }

  _createBotMesh(colorHex, isAlly = false) {
    const group = new THREE.Group();

    // Low-poly PBR materials (MeshStandardMaterial)
    const fabricMat = new THREE.MeshStandardMaterial({
      color: 0x1a2530,
      roughness: 0.82,
      metalness: 0.12,
      flatShading: true,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x2c3b4a,
      roughness: 0.32,
      metalness: 0.78,
      flatShading: true,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.38,
      metalness: 0.55,
      flatShading: true,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x11171f,
      roughness: 0.92,
      metalness: 0.08,
      flatShading: true,
    });
    const gunMat = new THREE.MeshStandardMaterial({
      color: 0x3b4856,
      roughness: 0.26,
      metalness: 0.86,
      flatShading: true,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: isAlly ? 0x00e5c4 : 0xff4655,
      emissive: isAlly ? 0x00e5c4 : 0xff4655,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.9,
      flatShading: true,
    });

    // Legs + armored boots
    const legGeo = new THREE.BoxGeometry(0.24, 0.58, 0.24);
    const bootGeo = new THREE.BoxGeometry(0.26, 0.16, 0.32);
    const legL = new THREE.Group();
    const lShin = new THREE.Mesh(legGeo, fabricMat);
    lShin.position.set(0, -0.29, 0);
    const lBoot = new THREE.Mesh(bootGeo, bootMat);
    lBoot.position.set(0, -0.62, 0.04);
    legL.add(lShin, lBoot);
    legL.position.set(-0.16, 0.7, 0);

    const legR = new THREE.Group();
    const rShin = new THREE.Mesh(legGeo, fabricMat);
    rShin.position.set(0, -0.29, 0);
    const rBoot = new THREE.Mesh(bootGeo, bootMat);
    rBoot.position.set(0, -0.62, 0.04);
    legR.add(rShin, rBoot);
    legR.position.set(0.16, 0.7, 0);
    group.add(legL, legR);

    // Torso / Ballistic Vest + Metallic Chest Plate
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.36), fabricMat);
    torso.position.set(0, 1.08, 0);
    torso.castShadow = true;
    torso.userData.isHead = false;
    group.add(torso);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.41), plateMat);
    chestPlate.position.set(0, 1.12, 0);
    chestPlate.userData.isHead = false;
    group.add(chestPlate);

    // Shoulder Pauldrons
    const padGeo = new THREE.BoxGeometry(0.22, 0.22, 0.38);
    const padL = new THREE.Mesh(padGeo, accentMat);
    padL.position.set(-0.38, 1.32, 0);
    padL.castShadow = true;
    const padR = new THREE.Mesh(padGeo, accentMat);
    padR.position.set(0.38, 1.32, 0);
    padR.castShadow = true;
    group.add(padL, padR);

    // Tactical Arms
    const armGeo = new THREE.BoxGeometry(0.16, 0.44, 0.16);
    const armL = new THREE.Mesh(armGeo, fabricMat);
    armL.position.set(-0.34, 1.02, 0.14);
    armL.rotation.x = -0.65;
    const armR = new THREE.Mesh(armGeo, fabricMat);
    armR.position.set(0.34, 1.02, 0.16);
    armR.rotation.x = -0.85;
    group.add(armL, armR);

    // Head / Low-Poly Tactical Helmet (HEADSHOT HITBOX)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), accentMat);
    head.position.set(0, 1.66, 0);
    head.castShadow = true;
    head.userData.isHead = true;
    group.add(head);

    const helmetRim = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), plateMat);
    helmetRim.position.set(0, 1.84, 0);
    helmetRim.userData.isHead = true;
    group.add(helmetRim);

    // Glowing Emissive Visor
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), visorMat);
    visor.position.set(0, 1.68, 0.2);
    visor.userData.isHead = true;
    group.add(visor);

    // PBR Rifle held in front
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.68), gunMat);
    gun.position.set(0.28, 1.12, 0.44);
    gun.castShadow = true;
    group.add(gun);

    // Floating overhead HP bar
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.1),
      new THREE.MeshBasicMaterial({ color: 0x0f1923, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 2.22, 0);
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.71, 0.07),
      new THREE.MeshBasicMaterial({ color: isAlly ? 0x00e5c4 : 0xff4655, side: THREE.DoubleSide })
    );
    hpFill.position.set(0, 2.22, 0.01);
    group.add(hpBg, hpFill);

    return { group, head, torso, legL, legR, hpFill };
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab', ' '].includes(k)) {
        if (this.running) e.preventDefault();
      }
      this.keys[k] = true;
      if (!this.running || this.paused) return;

      if (k === 'r') this.reloadWeapon();
      if (k === '1') this.switchWeapon(this.primaryWeapon);
      if (k === '2') this.switchWeapon(this.secondaryWeapon);
      if (k === '3') this.switchWeapon('knife');
      if (k === 'e') this.useDash();
      if (k === 'q') this.useSmoke();
      if (k === 'c') {
        if (this.keys['shift'] && !this.sliding && this.grounded) {
          this.sliding = true;
          this.slideTimer = 0.42;
          sfx.playDash();
        } else {
          this.crouching = !this.crouching;
        }
      }
      if (k === ' ' && this.grounded) {
        this.velY = 6.4;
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
      if (!this.running || this.paused || !this.pointerLocked) return;
      const sens = 0.0021 * this.settings.mouseSens * (this.ads ? this.settings.adsSens : 1);
      this.yaw -= e.movementX * sens;
      this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - e.movementY * sens));
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.running || this.paused) return;
      sfx.init();
      if (e.button === 0) {
        if (!this.pointerLocked && this.canvas.requestPointerLock) this.canvas.requestPointerLock();
        this.mouseDown = true;
      } else if (e.button === 2) {
        this.ads = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
      if (e.button === 2) this.ads = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  resize() {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  startMatch({ mode, mapId, roomCode, maxPlayers, playerName, playerColor, primary, secondary }) {
    sfx.init();
    this.mode = mode || 'deathmatch';
    this.roomCode = roomCode || 'DRX-77';
    this.maxPlayers = Math.max(2, Math.min(6, maxPlayers || 6));
    this.playerName = playerName || 'AGENT-1';
    this.playerColor = playerColor || '#00e5c4';
    this.primaryWeapon = primary || 'vandal';
    this.secondaryWeapon = secondary || 'pistol';

    if (mapId && mapId !== this.mapId) this.loadMap(mapId);

    this.inLobby = false;
    this.running = true;
    this.paused = false;
    this.score = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.teamScores = { blue: 0, red: 0 };
    this.killFeed = [];
    this.roundTimer = this.mode === 'practice' ? 9999 : 120;
    this.matchStartTime = performance.now();

    this._clearDynamic();
    const sp0 = this.currentMap.spawns[0];
    this.player = {
      id: 'player',
      name: this.playerName,
      isPlayer: true,
      team: 'blue',
      x: sp0.x,
      y: sp0.y,
      radius: 14,
      hp: 100,
      maxHp: 100,
      shield: 50,
      alive: true,
      color: this.playerColor,
      weapon: this.primaryWeapon,
      ammo: {
        [this.primaryWeapon]: WEAPONS[this.primaryWeapon].magSize,
        [this.secondaryWeapon]: WEAPONS[this.secondaryWeapon].magSize,
        knife: Infinity,
      },
      reloading: false,
      reloadTimer: 0,
      fireCooldown: 0,
      dashCooldown: 0,
      smokeCooldown: 0,
      stats: { kills: 0, deaths: 0, headshots: 0, score: 0 },
      ping: 14,
    };

    this.yaw = -Math.PI / 2;
    this.pitch = 0;
    this.velY = 0;
    this.grounded = true;
    this.crouching = false;
    this.sliding = false;
    this.viewmodel.visible = true;
    this.switchWeapon(this.primaryWeapon);

    const botCount = this.maxPlayers - 1;
    for (let i = 0; i < botCount; i++) {
      const team = this.mode === 'tdm' ? (i < Math.floor(botCount / 2) ? 'blue' : 'red') : 'red';
      const isAlly = this.mode === 'tdm' && team === 'blue';
      const sp = this.currentMap.spawns[(i + 1) % this.currentMap.spawns.length];
      const mesh = this._createBotMesh(isAlly ? 0x00e5c4 : BOT_COLORS[i % BOT_COLORS.length], isAlly);
      this.scene.add(mesh.group);
      const bot = {
        id: `bot-${i}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        isPlayer: false,
        team,
        isAlly,
        color: isAlly ? '#00e5c4' : BOT_HEX[i % BOT_HEX.length],
        x: sp.x + (Math.random() - 0.5) * 18,
        y: sp.y + (Math.random() - 0.5) * 18,
        radius: 14,
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnTimer: 0,
        mesh,
        aiSpeed: this.mode === 'practice' ? 88 : 130 + (i % 3) * 15,
        aiCooldown: 0.7 + Math.random() * 0.6,
        aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
        aiStrafeTimer: 1 + Math.random() * 1.5,
        walkPhase: Math.random() * 6,
        stats: { kills: 0, deaths: 0, headshots: 0, score: 0 },
        ping: 15 + Math.floor(Math.random() * 28),
      };
      mesh.group.position.set(to3X(bot.x), 0, to3Z(bot.y));
      this.bots.push(bot);
    }

    this.cb.onBanner?.(this.mode.toUpperCase(), `${this.currentMap.name} · DEPLOYED`);
    sfx.playRoundWin();
  }

  returnToLobby() {
    this.running = false;
    this.inLobby = true;
    this.paused = false;
    this.ads = false;
    this.viewmodel.visible = false;
    this._clearDynamic();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
  }

  _clearDynamic() {
    for (const b of this.bots) this.scene.remove(b.mesh.group);
    this.bots = [];
    for (const t of this.tracers) this.scene.remove(t.line);
    this.tracers = [];
    for (const s of this.smokes) this.scene.remove(s.mesh);
    this.smokes = [];
  }

  switchWeapon(weaponId) {
    if (!this.player || !WEAPONS[weaponId]) return;
    this.player.weapon = weaponId;
    this.player.reloading = false;
    this.player.reloadTimer = 0;
    this.ads = false;
    Object.entries(this.weaponModels).forEach(([k, m]) => {
      m.visible = k === weaponId;
    });
  }

  reloadWeapon() {
    const p = this.player;
    if (!p || !p.alive || p.reloading) return;
    const w = WEAPONS[p.weapon];
    if (!w || w.magSize === Infinity || p.ammo[p.weapon] >= w.magSize) return;
    p.reloading = true;
    p.reloadTimer = w.reloadTime;
    sfx.playReload();
  }

  useDash() {
    const p = this.player;
    if (!p || !p.alive || p.dashCooldown > 0) return;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    for (let i = 0; i < 6; i++) {
      p.x += fx * 15;
      p.y += fz * 15;
      resolveCircleObstacles(p, this.currentMap.obstacles);
    }
    p.dashCooldown = 5;
    sfx.playDash();
  }

  useSmoke() {
    const p = this.player;
    if (!p || !p.alive || p.smokeCooldown > 0) return;
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.7, 12, 10),
      new THREE.MeshLambertMaterial({ color: 0x2f3e4e, transparent: true, opacity: 0.85 })
    );
    mesh.position.set(to3X(p.x) + fx * 8, 1.8, to3Z(p.y) + fz * 8);
    this.scene.add(mesh);
    this.smokes.push({ mesh, life: 8.5 });
    p.smokeCooldown = 9;
    sfx.playSmoke();
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    this.fpsAccum += dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.4) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.inLobby) {
      // Dynamic orbiting 3D camera showcasing the selected arena
      const r = 20;
      const a = this.elapsed * 0.16;
      this.camera.position.set(Math.cos(a) * r, 11.5 + Math.sin(a * 0.7) * 1.2, Math.sin(a) * r * 0.75);
      this.camera.lookAt(0, 1.2, 0);
      this.viewmodel.visible = false;
    } else if (this.running && !this.paused) {
      this.update(dt);
    }

    this.renderer.render(this.scene, this.camera);
    if (this.running) this._renderMinimap();
    this.rafId = requestAnimationFrame((t) => this._loop(t));
  }

  update(dt) {
    this.recoilBloom = Math.max(0, this.recoilBloom - dt * 0.1);
    this.weaponKick = Math.max(0, this.weaponKick - dt * 0.55);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      this.muzzleFlash.visible = this.muzzleTimer > 0;
      if (this.muzzleLight) this.muzzleLight.intensity = this.muzzleTimer > 0 ? 4.5 : 0;
    }

    if (this.mode !== 'practice') {
      this.roundTimer -= dt;
      if (this.roundTimer <= 0) {
        this._endMatch(this._didPlayerWin());
        return;
      }
    }

    this._updatePlayer(dt);
    this._updateBots(dt);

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

    this._emitHUD();
  }

  _updatePlayer(dt) {
    const p = this.player;
    if (!p) return;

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

    // Touch look delta
    if (Math.abs(this.touchLookDelta.x) > 0 || Math.abs(this.touchLookDelta.y) > 0) {
      const ms = 0.0045 * this.settings.mobileSens;
      this.yaw -= this.touchLookDelta.x * ms;
      this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - this.touchLookDelta.y * ms));
      this.touchLookDelta.x = 0;
      this.touchLookDelta.y = 0;
    }

    // Movement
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

    const sprinting = (Boolean(this.keys['shift']) || this.touchSprint) && !this.crouching && !this.ads;
    if (this.sliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) this.sliding = false;
      mx = fwdX;
      mz = fwdZ;
    }

    const speedMult = this.sliding ? 1.55 : sprinting ? 1.24 : (this.crouching || this.touchCrouch) ? 0.6 : this.ads ? 0.72 : 1;
    const speed = WEAPONS[p.weapon].speed * speedMult;
    p.x += mx * speed * dt;
    p.y += mz * speed * dt;
    resolveCircleObstacles(p, this.currentMap.obstacles);

    // Jump & eye height
    const targetEye = (this.sliding || this.crouching || this.touchCrouch) ? 1.05 : 1.65;
    this.velY -= 17 * dt;
    this.eyeY += this.velY * dt;
    if (this.eyeY <= targetEye) {
      this.eyeY = targetEye;
      this.velY = 0;
      this.grounded = true;
    }

    this.camera.position.set(to3X(p.x), this.eyeY, to3Z(p.y));
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    // ADS FOV transition
    const targetFov = this.ads ? WEAPONS[p.weapon].adsFov : this.settings.fov;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
    this.camera.updateProjectionMatrix();

    // Weapon bob & reload tilt
    const moving = len > 0.1;
    if (moving) this.bobPhase += dt * (sprinting ? 13 : 9);
    const bobY = moving ? Math.sin(this.bobPhase) * 0.012 : 0;
    const bobX = moving ? Math.cos(this.bobPhase * 0.5) * 0.008 : 0;
    const reloadTilt = p.reloading ? -0.45 : 0;
    this.viewmodel.position.set(bobX, bobY + (p.reloading ? -0.09 : 0), this.weaponKick * 0.08);
    this.viewmodel.rotation.x = this.weaponKick * 0.16 + reloadTilt;

    if (this.mouseDown || this.touchFire) {
      this._playerShoot(moving && !this.ads);
    }
  }

  _playerShoot(isMoving) {
    const p = this.player;
    if (p.fireCooldown > 0 || p.reloading) return;
    const w = WEAPONS[p.weapon];
    if (w.magSize !== Infinity) {
      if (p.ammo[p.weapon] <= 0) {
        this.reloadWeapon();
        return;
      }
      p.ammo[p.weapon] -= 1;
    }

    p.fireCooldown = w.fireRate;
    this.weaponKick = p.weapon === 'sniper' ? 1.1 : 0.75;
    if (p.weapon !== 'knife') this.muzzleTimer = 0.05;
    if (this.settings.cameraShake) this.pitch = Math.min(1.25, this.pitch + w.recoil * 0.45);
    sfx.playShot(w.sound);

    const spread = (this.ads ? w.adsSpread : w.baseSpread + (isMoving ? w.moveSpread : 0)) + this.recoilBloom;
    this.recoilBloom = Math.min(0.05, this.recoilBloom + w.recoil * 0.7);

    const botTargets = [];
    for (const b of this.bots) {
      if (!b.alive || b.isAlly) continue;
      botTargets.push(b.mesh.head, b.mesh.torso, b.mesh.legL, b.mesh.legR);
    }

    let anyHit = false;
    let anyHead = false;
    const pellets = w.pellets || 1;
    if (p.weapon !== 'knife') this.shotsFired += 1;

    for (let i = 0; i < pellets; i++) {
      const aimX = (Math.random() - 0.5) * spread * 2;
      const aimY = (Math.random() - 0.5) * spread * 2;
      this.raycaster.setFromCamera(new THREE.Vector2(aimX, aimY), this.camera);
      this.raycaster.far = w.range;

      const hits = this.raycaster.intersectObjects([...botTargets, ...this.mapMeshes], false);
      let endPoint = this.raycaster.ray.origin.clone().add(this.raycaster.ray.direction.clone().multiplyScalar(w.range));

      if (hits.length > 0) {
        endPoint = hits[0].point;
        const obj = hits[0].object;
        const bot = this.bots.find((b) => b.alive && !b.isAlly && [b.mesh.head, b.mesh.torso, b.mesh.legL, b.mesh.legR].includes(obj));
        if (bot) {
          anyHit = true;
          const isHead = Boolean(obj.userData.isHead);
          if (isHead) anyHead = true;
          this._damageBot(bot, Math.round(w.damage * (isHead ? w.hsMult : 1)), isHead);
        }
      }

      if (p.weapon !== 'knife') {
        const start = this.camera.position.clone().add(new THREE.Vector3(0, -0.15, 0));
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([start, endPoint]),
          new THREE.LineBasicMaterial({ color: 0xffe28a })
        );
        this.scene.add(line);
        this.tracers.push({ line, life: 0.065 });
      }
    }

    if (anyHit) {
      if (p.weapon !== 'knife') this.shotsHit += 1;
      this.hitMarkerTimer = 0.16;
      this.hitMarkerHead = anyHead;
      sfx.playHit(anyHead);
    }
  }

  _damageBot(bot, dmg, isHeadshot) {
    bot.hp = Math.max(0, bot.hp - dmg);
    bot.mesh.hpFill.scale.x = Math.max(0.001, bot.hp / bot.maxHp);

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.stats.deaths += 1;
      bot.respawnTimer = 2.6;
      bot.mesh.group.visible = false;

      this.player.stats.kills += 1;
      if (isHeadshot) this.player.stats.headshots += 1;
      const pts = isHeadshot ? 150 : 100;
      this.score += pts;
      this.player.stats.score += pts;
      if (this.mode === 'tdm') this.teamScores.blue += 1;
      sfx.playKill();

      this.killFeed.unshift({
        killer: this.player.name,
        victim: bot.name,
        weapon: WEAPONS[this.player.weapon].name,
        headshot: isHeadshot,
        isPlayerKill: true,
      });
      if (this.killFeed.length > 5) this.killFeed.pop();

      if (this.mode !== 'practice' && this.player.stats.kills >= this.killLimit) {
        this._endMatch(true);
      }
    }
  }

  _updateBots(dt) {
    for (const bot of this.bots) {
      if (!bot.alive) {
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          const sp = this.currentMap.spawns[Math.floor(Math.random() * this.currentMap.spawns.length)];
          bot.x = sp.x;
          bot.y = sp.y;
          bot.hp = bot.maxHp;
          bot.alive = true;
          bot.mesh.hpFill.scale.x = 1;
          bot.mesh.group.visible = true;
        }
        continue;
      }

      const dx = this.player.x - bot.x;
      const dy = this.player.y - bot.y;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const los = hasLineOfSight(bot.x, bot.y, this.player.x, this.player.y, this.currentMap.obstacles);

      bot.aiStrafeTimer -= dt;
      if (bot.aiStrafeTimer <= 0) {
        bot.aiStrafeTimer = 0.8 + Math.random() * 1.4;
        bot.aiStrafeDir *= -1;
      }

      let mx = (!los || dist > 260) ? Math.cos(angle) : 0;
      let my = (!los || dist > 260) ? Math.sin(angle) : 0;
      mx += Math.cos(angle + (Math.PI / 2) * bot.aiStrafeDir) * 0.65;
      my += Math.sin(angle + (Math.PI / 2) * bot.aiStrafeDir) * 0.65;

      const len = Math.hypot(mx, my) || 1;
      bot.x += (mx / len) * bot.aiSpeed * dt;
      bot.y += (my / len) * bot.aiSpeed * dt;
      resolveCircleObstacles(bot, this.currentMap.obstacles);

      bot.walkPhase += dt * 9;
      bot.mesh.legL.rotation.x = Math.sin(bot.walkPhase) * 0.45;
      bot.mesh.legR.rotation.x = -Math.sin(bot.walkPhase) * 0.45;
      bot.mesh.group.position.set(to3X(bot.x), 0, to3Z(bot.y));
      bot.mesh.group.lookAt(to3X(this.player.x), 0, to3Z(this.player.y));

      // Bots shoot only enemies in non-practice modes
      if (this.mode !== 'practice' && !bot.isAlly) {
        bot.aiCooldown -= dt;
        if (los && dist < 520 && bot.aiCooldown <= 0) {
          bot.aiCooldown = 0.65 + Math.random() * 0.4;
          if (Math.random() < 0.28) {
            this.damageFlash = 0.7;
            let rem = 10;
            if (this.player.shield > 0) {
              const abs = Math.min(this.player.shield, 5);
              this.player.shield -= abs;
              rem -= abs;
            }
            this.player.hp = Math.max(0, this.player.hp - rem);
            if (this.player.hp <= 0) {
              this.player.stats.deaths += 1;
              bot.stats.kills += 1;
              if (this.mode === 'tdm') this.teamScores.red += 1;
              // Respawn player seamlessly
              const sp = this.currentMap.spawns[0];
              this.player.x = sp.x;
              this.player.y = sp.y;
              this.player.hp = 100;
              this.player.shield = 50;
              this.cb.onBanner?.('ELIMINATED', `RESPAWNING · ${bot.name}`);
            }
          }
        }
      }
    }
  }

  _didPlayerWin() {
    if (this.mode === 'tdm') return this.teamScores.blue >= this.teamScores.red;
    return this.bots.every((b) => this.player.stats.kills >= b.stats.kills);
  }

  _endMatch(won) {
    this.running = false;
    this.ads = false;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    const duration = Math.max(1, Math.round((performance.now() - this.matchStartTime) / 1000));
    const accuracy = this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0;
    this.cb.onGameOver?.({
      won,
      mode: this.mode.toUpperCase(),
      mapName: this.currentMap.name,
      score: this.score,
      kills: this.player.stats.kills,
      deaths: this.player.stats.deaths,
      headshots: this.player.stats.headshots,
      accuracy,
      duration,
    });
  }

  _emitHUD() {
    const p = this.player;
    if (!p) return;
    this.cb.onHUD?.({
      hp: Math.ceil(p.hp),
      shield: Math.ceil(p.shield),
      weapon: p.weapon,
      weaponName: WEAPONS[p.weapon].name,
      ammo: p.ammo[p.weapon],
      magSize: WEAPONS[p.weapon].magSize,
      reloading: p.reloading,
      score: this.score,
      timer: this.mode === 'practice' ? null : Math.max(0, Math.ceil(this.roundTimer)),
      kills: p.stats.kills,
      killLimit: this.killLimit,
      teamScores: this.teamScores,
      mode: this.mode,
      fps: this.fps,
      dashCd: Math.ceil(p.dashCooldown),
      smokeCd: Math.ceil(p.smokeCooldown),
      damageFlash: this.damageFlash,
      hitMarker: this.hitMarkerTimer > 0,
      hitMarkerHead: this.hitMarkerHead,
      killFeed: this.killFeed,
      players: [p, ...this.bots].map((e) => ({
        name: e.name,
        color: e.color,
        team: e.team,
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
    for (const obs of this.currentMap.obstacles) {
      mc.fillRect(obs.x * sx, obs.y * sy, Math.max(1, obs.w * sx), Math.max(1, obs.h * sy));
    }

    for (const b of this.bots) {
      if (!b.alive) continue;
      mc.fillStyle = b.isAlly ? '#00e5c4' : '#ff4655';
      mc.beginPath();
      mc.arc(b.x * sx, b.y * sy, 3, 0, Math.PI * 2);
      mc.fill();
    }

    mc.fillStyle = '#ffd166';
    mc.beginPath();
    mc.arc(this.player.x * sx, this.player.y * sy, 3.8, 0, Math.PI * 2);
    mc.fill();
  }
}
