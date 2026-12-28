import * as THREE from 'three';

/**
 * Dedicated 3D Tactical Character Model Builder for DRIX PVP.
 * Builds a properly proportioned humanoid operator with articulated joints,
 * tactical armor, helmet, respirator mask, emissive visor, backpack, and PBR rifle.
 */
export function buildTacticalCharacter({ accentColor = 0xff4655, isAlly = false } = {}) {
  const root = new THREE.Group();

  // Shared PBR Materials
  const fabricMat = new THREE.MeshStandardMaterial({
    color: 0x1e2934,
    roughness: 0.84,
    metalness: 0.1,
    flatShading: false,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0x2c3742,
    roughness: 0.52,
    metalness: 0.42,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x394856,
    roughness: 0.28,
    metalness: 0.78,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.36,
    metalness: 0.52,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x12171d,
    roughness: 0.9,
    metalness: 0.08,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: isAlly ? 0x00e5c4 : 0xff4655,
    emissive: isAlly ? 0x00e5c4 : 0xff4655,
    emissiveIntensity: 1.8,
    roughness: 0.12,
    metalness: 0.92,
  });
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x252e38,
    roughness: 0.24,
    metalness: 0.88,
  });

  const tag = (mesh, isHead = false) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.isHead = isHead;
    return mesh;
  };

  // Helper to build an articulated leg
  const makeLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.145, 0.88, 0);

    const thigh = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.088, 0.42, 8), fabricMat));
    thigh.position.set(0, -0.2, 0);
    hip.add(thigh);

    const kneePad = tag(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.14), armorMat));
    kneePad.position.set(0, -0.4, 0.05);
    hip.add(kneePad);

    const shin = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.36, 8), fabricMat));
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

  // Pelvis & Utility Belt
  const pelvis = tag(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.28), vestMat));
  pelvis.position.set(0, 0.92, 0);
  root.add(pelvis);

  const belt = tag(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.31), bootMat));
  belt.position.set(0, 0.98, 0);
  root.add(belt);

  // Torso + Plate Carrier Vest
  const torso = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.56, 8), fabricMat));
  torso.position.set(0, 1.24, 0);
  torso.scale.set(1.15, 1, 0.78);
  root.add(torso);

  const chestPlate = tag(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.34), vestMat));
  chestPlate.position.set(0, 1.26, 0.02);
  root.add(chestPlate);

  const frontArmor = tag(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.06), armorMat));
  frontArmor.position.set(0, 1.28, 0.19);
  root.add(frontArmor);

  // Mag pouches on vest
  [-0.1, 0, 0.1].forEach((ox) => {
    const pouch = tag(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.06), accentMat));
    pouch.position.set(ox, 1.12, 0.2);
    root.add(pouch);
  });

  // Tactical Backpack Rig
  const pack = tag(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.16), vestMat));
  pack.position.set(0, 1.28, -0.22);
  root.add(pack);

  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.32, 6), gunMat);
  antenna.position.set(0.11, 1.58, -0.22);
  root.add(antenna);

  // Shoulders + Arms
  const makeArm = (side, aimPitch) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 1.44, 0);

    const pauldron = tag(new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), accentMat));
    shoulder.add(pauldron);

    const upper = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.068, 0.34, 8), fabricMat));
    upper.position.set(0, -0.16, 0.04);
    upper.rotation.x = aimPitch;
    shoulder.add(upper);

    const glove = tag(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.14), bootMat));
    glove.position.set(side * -0.05, -0.26, 0.28);
    shoulder.add(glove);

    return shoulder;
  };

  root.add(makeArm(-1, -0.68), makeArm(1, -0.92));

  // Neck
  const neck = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.12, 8), bootMat), false);
  neck.position.set(0, 1.56, 0);
  root.add(neck);

  // Head / Sculpted Tactical Helmet (HEADSHOT HITBOX)
  const head = tag(new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), accentMat), true);
  head.position.set(0, 1.72, 0);
  head.scale.set(0.95, 1.05, 1.0);
  root.add(head);

  const helmetShell = tag(new THREE.Mesh(new THREE.SphereGeometry(0.205, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), armorMat), true);
  helmetShell.position.set(0, 1.75, -0.01);
  root.add(helmetShell);

  const mask = tag(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.16), bootMat), true);
  mask.position.set(0, 1.63, 0.12);
  root.add(mask);

  const visor = tag(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.085, 0.08), visorMat), true);
  visor.position.set(0, 1.73, 0.165);
  root.add(visor);

  // Realistic PBR Rifle held forward
  const gunGroup = new THREE.Group();
  const receiver = tag(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.46), gunMat));
  const barrel = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), armorMat));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, 0.36);
  const mag = tag(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.07), bootMat));
  mag.position.set(0, -0.1, 0.1);
  mag.rotation.x = -0.2;
  gunGroup.add(receiver, barrel, mag);
  gunGroup.position.set(0.22, 1.2, 0.34);
  root.add(gunGroup);

  // Overhead HP bar
  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x0f1923, side: THREE.DoubleSide })
  );
  hpBg.position.set(0, 2.18, 0);
  const hpFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.71, 0.06),
    new THREE.MeshBasicMaterial({ color: isAlly ? 0x00e5c4 : 0xff4655, side: THREE.DoubleSide })
  );
  hpFill.position.set(0, 2.18, 0.01);
  root.add(hpBg, hpFill);

  return { group: root, head, torso, legL, legR, hpFill };
}
