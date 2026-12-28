import * as THREE from 'three';

// Procedural PBR Texture Generator (Albedo + Bump + Roughness)

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

function finalize(c, rx = 1, ry = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createConcreteFloorPBR(baseHex = '#8d8b84', altHex = '#7c7a73', rx = 14, ry = 10) {
  const { c, ctx } = makeCanvas(256, 256);
  const { c: bc, ctx: bctx } = makeCanvas(256, 256);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);

  // Tile slabs
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      ctx.fillStyle = (x + y) % 128 === 0 ? baseHex : altHex;
      ctx.fillRect(x + 2, y + 2, 60, 60);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1, y + 1, 62, 62);
      bctx.strokeStyle = '#202020';
      bctx.lineWidth = 3;
      bctx.strokeRect(x + 1, y + 1, 62, 62);
    }
  }

  // Fine aggregate noise
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const dark = Math.random() > 0.5;
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = dark ? '#646464' : '#9c9c9c';
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalize(c, rx, ry, true),
    bumpMap: finalize(bc, rx, ry, false),
  };
}

export function createWallPBR(topHex = '#c7bfb0', trimHex = '#ff4655') {
  const { c, ctx } = makeCanvas(256, 256);
  const { c: bc, ctx: bctx } = makeCanvas(256, 256);

  ctx.fillStyle = topHex;
  ctx.fillRect(0, 0, 256, 192);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, 256, 256);

  // Concrete formwork seams
  for (let y = 0; y < 192; y += 48) {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, 256, 2);
    bctx.fillStyle = '#383838';
    bctx.fillRect(0, y, 256, 3);
  }
  for (let x = 0; x < 256; x += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(x, 0, 2, 192);
  }

  // Lower dark steel dado + accent stripe
  ctx.fillStyle = '#242f3a';
  ctx.fillRect(0, 192, 256, 64);
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 186, 256, 6);

  // Weathering grain
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = Math.random() > 0.5 ? '#707070' : '#a8a8a8';
    bctx.fillRect(x, y, 2, 2);
  }

  return {
    map: finalize(c, 1, 1, true),
    bumpMap: finalize(bc, 1, 1, false),
  };
}

export function createContainerPBR(colorHex = '#b3392e') {
  const { c, ctx } = makeCanvas(256, 128);
  const { c: bc, ctx: bctx } = makeCanvas(256, 128);

  ctx.fillStyle = colorHex;
  ctx.fillRect(0, 0, 256, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 128);

  // Vertical corrugated ribs
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, 6, 5, 116);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x + 6, 6, 4, 116);
    bctx.fillStyle = '#303030';
    bctx.fillRect(x, 6, 6, 116);
    bctx.fillStyle = '#dcdcdc';
    bctx.fillRect(x + 6, 6, 6, 116);
  }

  // Steel frame border
  ctx.strokeStyle = 'rgba(15,20,25,0.55)';
  ctx.lineWidth = 8;
  ctx.strokeRect(2, 2, 252, 124);

  return {
    map: finalize(c, 1, 1, true),
    bumpMap: finalize(bc, 1, 1, false),
  };
}

export function createCratePBR(isNeon = false) {
  const { c, ctx } = makeCanvas(128, 128);
  const { c: bc, ctx: bctx } = makeCanvas(128, 128);

  ctx.fillStyle = isNeon ? '#1e293b' : '#855834';
  ctx.fillRect(0, 0, 128, 128);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 24) {
    ctx.fillStyle = isNeon ? 'rgba(0,229,196,0.12)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, y, 128, 2);
    bctx.fillStyle = '#303030';
    bctx.fillRect(0, y, 128, 3);
  }

  ctx.strokeStyle = isNeon ? '#00e5c4' : '#4a2e19';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(120, 120);
  ctx.stroke();

  return {
    map: finalize(c, 1, 1, true),
    bumpMap: finalize(bc, 1, 1, false),
  };
}
