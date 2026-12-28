import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

let cachedGLTF = null;
let loadAttempted = false;

/**
 * Optional Sketchfab/Blender GLB loader:
 * Place a rigged/static character at `public/models/operator.glb`
 * and DRIX PVP will automatically load and clone it for operators.
 */
export function preloadOperatorGLB(url = '/models/operator.glb') {
  if (loadAttempted) return Promise.resolve(cachedGLTF);
  loadAttempted = true;
  return new Promise((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        cachedGLTF = gltf;
        resolve(gltf);
      },
      undefined,
      () => resolve(null)
    );
  });
}

function makeFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Warm realistic skin base
  const grad = ctx.createRadialGradient(128, 118, 20, 128, 128, 140);
  grad.addColorStop(0, '#f0c49f');
  grad.addColorStop(1, '#c9936d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Stubble / short beard along lower face & jaw
  ctx.fillStyle = 'rgba(52, 36, 26, 0.42)';
  ctx.fillRect(0, 152, 256, 104);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = 'rgba(35, 22, 14, 0.35)';
    ctx.fillRect(40 + Math.random() * 176, 148 + Math.random() * 88, 2, 2);
  }

  // Eyebrows
  ctx.fillStyle = '#2d1e15';
  ctx.fillRect(72, 92, 36, 8);
  ctx.fillRect(148, 92, 36, 8);

  // Eyes (whites + irises + pupils + highlights)
  [90, 166].forEach((ex) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, 114, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2618';
    ctx.beginPath();
    ctx.arc(ex, 114, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d0907';
    ctx.beginPath();
    ctx.arc(ex, 114, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(ex + 2, 110, 2, 2);
  });

  // Subtle nose shadow
  ctx.fillStyle = 'rgba(130, 78, 48, 0.35)';
  ctx.fillRect(123, 116, 10, 28);
  ctx.fillRect(118, 140, 20, 6);

  // Mouth / neutral tactical expression
  ctx.fillStyle = '#7a4538';
  ctx.fillRect(108, 168, 40, 5);
  ctx.fillStyle = 'rgba(40, 24, 16, 0.45)';
  ctx.fillRect(106, 166, 44, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeQuiltedVestTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1b2026';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const FACE_TEX = makeFaceTexture();
const VEST_TEX = makeQuiltedVestTexture();

/**
 * Realistic Humanoid Tactical Operator for DRIX PVP
 * (inspired by modern tactical FPS operators: face texture, cap, quilted black vest, mag pouches, PBR rifle)
 */
export function buildTacticalCharacter({ accentColor = 0xff4655, isAlly = false } = {}) {
  const root = new THREE.Group();

  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0x3b403c, // olive-charcoal combat shirt
    roughness: 0.88,
    metalness: 0.05,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    map: VEST_TEX,
    color: 0x252a30,
    roughness: 0.65,
    metalness: 0.22,
  });
  const pouchMat = new THREE.MeshStandardMaterial({
    color: 0x16191d,
    roughness: 0.72,
    metalness: 0.18,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x202428,
    roughness: 0.85,
    metalness: 0.08,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe3b18a,
    roughness: 0.68,
    metalness: 0.04,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: FACE_TEX,
    roughness: 0.62,
    metalness: 0.04,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.28,
    metalness: 0.86,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x121519,
    roughness: 0.9,
    metalness: 0.08,
  });
  const teamBandMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x00e5c4 : accentColor,
    emissive: isAlly ? 0x00e5c4 : accentColor,
    emissiveIntensity: 0.8,
    roughness: 0.35,
  });

  const tag = (mesh, isHead = false) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.isHead = isHead;
    return mesh;
  };

  // Articulated legs
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, 0.88, 0);

    const thigh = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.42, 10), shirtMat));
    thigh.position.set(0, -0.2, 0);
    hip.add(thigh);

    const shin = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.38, 10), shirtMat));
    shin.position.set(0, -0.58, 0);
    hip.add(shin);

    const boot = tag(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.28), bootMat));
    boot.position.set(0, -0.8, 0.05);
    hip.add(boot);
    return hip;
  };

  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  root.add(legL, legR);

  // Pelvis & Belt
  const pelvis = tag(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.28), shirtMat));
  pelvis.position.set(0, 0.92, 0);
  root.add(pelvis);

  // Torso (olive-charcoal combat shirt)
  const torso = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.58, 12), shirtMat));
  torso.position.set(0, 1.24, 0);
  torso.scale.set(1.16, 1, 0.78);
  root.add(torso);

  // Quilted black tactical vest
  const vest = tag(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.36), vestMat));
  vest.position.set(0, 1.24, 0.01);
  root.add(vest);

  // 3 front vertical magazine pouches
  [-0.12, 0, 0.12].forEach((ox) => {
    const pouch = tag(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.07), pouchMat));
    pouch.position.set(ox, 1.07, 0.21);
    root.add(pouch);
  });

  // Subtle quilted chest pockets
  [-0.12, 0.12].forEach((ox) => {
    const pocket = tag(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.04), vestMat));
    pocket.position.set(ox, 1.32, 0.2);
    root.add(pocket);
  });

  // Team identification armband
  const armBand = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.06, 10), teamBandMat);
  armBand.position.set(-0.31, 1.36, 0.01);
  root.add(armBand);

  // Arms + black tactical gloves
  const makeArm = (side, aimPitch) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3, 1.43, 0);

    const upper = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.38, 10), shirtMat));
    upper.position.set(0, -0.18, 0.04);
    upper.rotation.x = aimPitch;
    shoulder.add(upper);

    const glove = tag(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.13), pouchMat));
    glove.position.set(side * -0.05, -0.28, 0.28);
    shoulder.add(glove);
    return shoulder;
  };
  root.add(makeArm(-1, -0.68), makeArm(1, -0.92));

  // Neck
  const neck = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.095, 0.14, 10), skinMat), false);
  neck.position.set(0, 1.56, 0);
  root.add(neck);

  // Realistic Head with Face Texture (HEADSHOT HITBOX)
  const head = tag(new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 12), [faceMat, skinMat]), true);
  head.material = faceMat;
  head.position.set(0, 1.72, 0);
  head.rotation.y = -Math.PI / 2; // align eyes facing +Z
  head.scale.set(0.94, 1.06, 0.96);
  root.add(head);

  // Ears
  [-0.165, 0.165].forEach((ex) => {
    const ear = tag(new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), skinMat), true);
    ear.position.set(ex, 1.72, -0.01);
    root.add(ear);
  });

  // Dark Tactical Cap / Beanie
  const cap = tag(new THREE.Mesh(new THREE.SphereGeometry(0.195, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat), true);
  cap.position.set(0, 1.76, -0.01);
  root.add(cap);

  const brim = tag(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.14), capMat), true);
  brim.position.set(0, 1.81, 0.14);
  brim.rotation.x = 0.08;
  root.add(brim);

  // Black Tactical Assault Rifle
  const gunGroup = new THREE.Group();
  const receiver = tag(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.095, 0.46), gunMat));
  const barrel = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 8), gunMat));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, 0.36);
  const mag = tag(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.07), gunMat));
  mag.position.set(0, -0.1, 0.12);
  mag.rotation.x = -0.22;
  const stock = tag(new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.18), gunMat));
  stock.position.set(0, -0.01, -0.26);
  gunGroup.add(receiver, barrel, mag, stock);
  gunGroup.position.set(0.22, 1.2, 0.34);
  root.add(gunGroup);

  // Overhead HP bar
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x0f1923, side: THREE.DoubleSide })
  );
  hpBg.position.set(0, 2.2, 0);
  const hpFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.71, 0.06),
    new THREE.MeshBasicMaterial({ color: isAlly ? 0x00e5c4 : 0xff4655, side: THREE.DoubleSide })
  );
  hpFill.position.set(0, 2.2, 0.01);
  root.add(hpBg, hpFill);

  return { group: root, head, torso, legL, legR, hpFill };
}
