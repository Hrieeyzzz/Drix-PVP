// 4 Original Low-Poly Competitive FPS Maps for DRIX PVP

export const MAP_W = 1120;
export const MAP_H = 740;

const BORDER = [
  { x: 0, y: 0, w: MAP_W, h: 28, type: 'wall' },
  { x: 0, y: MAP_H - 28, w: MAP_W, h: 28, type: 'wall' },
  { x: 0, y: 0, w: 28, h: MAP_H, type: 'wall' },
  { x: MAP_W - 28, y: 0, w: 28, h: MAP_H, type: 'wall' },
];

export const MAPS = {
  drx77: {
    id: 'drx77',
    name: 'DRX-77',
    subtitle: 'MARKET COURTYARD',
    sky: 0x8bb6d4,
    fog: 0xc4d3df,
    fogDensity: 0.011,
    floorBase: '#c8baa2',
    floorAlt: '#bfae93',
    wallTop: '#d5c7b2',
    wallTrim: '#ff4655',
    sunColor: 0xfff1d6,
    sunIntensity: 1.15,
    hemiSky: 0xfff4e0,
    hemiGround: 0x3b4a59,
    obstacles: [
      ...BORDER,
      { x: 460, y: 260, w: 200, h: 28, type: 'wall' },
      { x: 460, y: 452, w: 200, h: 28, type: 'wall' },
      { x: 528, y: 344, w: 64, h: 52, type: 'crate' },
      { x: 110, y: 90, w: 150, h: 48, type: 'stall', awning: '#ff4655' },
      { x: 130, y: 540, w: 58, h: 58, type: 'crate' },
      { x: 192, y: 562, w: 46, h: 36, type: 'crate' },
      { x: 860, y: 90, w: 150, h: 48, type: 'stall', awning: '#00c4a7' },
      { x: 920, y: 540, w: 58, h: 58, type: 'crate' },
      { x: 870, y: 562, w: 46, h: 36, type: 'crate' },
      { x: 260, y: 250, w: 32, h: 170, type: 'wall' },
      { x: 828, y: 250, w: 32, h: 170, type: 'wall' },
      { x: 350, y: 120, w: 52, h: 52, type: 'crate' },
      { x: 718, y: 120, w: 52, h: 52, type: 'crate' },
      { x: 350, y: 560, w: 52, h: 52, type: 'crate' },
      { x: 718, y: 560, w: 52, h: 52, type: 'crate' },
      { x: 510, y: 600, w: 100, h: 44, type: 'stall', awning: '#ff4655' },
      { x: 510, y: 96, w: 100, h: 44, type: 'stall', awning: '#e6a82e' },
    ],
    spawns: [
      { x: 96, y: 370 },
      { x: 1024, y: 370 },
      { x: 110, y: 190 },
      { x: 1010, y: 190 },
      { x: 110, y: 650 },
      { x: 1010, y: 650 },
    ],
  },

  industrial: {
    id: 'industrial',
    name: 'INDUSTRIAL',
    subtitle: 'SHIPPING YARD',
    sky: 0x6f8090,
    fog: 0x7c8b99,
    fogDensity: 0.013,
    floorBase: '#5d656d',
    floorAlt: '#4f575e',
    wallTop: '#414b54',
    wallTrim: '#ffd166',
    sunColor: 0xe6eef5,
    sunIntensity: 0.95,
    hemiSky: 0xd0dce5,
    hemiGround: 0x262d33,
    obstacles: [
      ...BORDER,
      // Shipping containers
      { x: 200, y: 150, w: 190, h: 72, type: 'container', color: '#c0392b' },
      { x: 730, y: 150, w: 190, h: 72, type: 'container', color: '#2980b9' },
      { x: 200, y: 510, w: 190, h: 72, type: 'container', color: '#d4ac0d' },
      { x: 730, y: 510, w: 190, h: 72, type: 'container', color: '#c0392b' },
      { x: 470, y: 310, w: 180, h: 110, type: 'container', color: '#1f618d' },
      { x: 140, y: 340, w: 56, h: 56, type: 'crate' },
      { x: 924, y: 340, w: 56, h: 56, type: 'crate' },
      { x: 520, y: 110, w: 80, h: 50, type: 'crate' },
      { x: 520, y: 580, w: 80, h: 50, type: 'crate' },
      { x: 350, y: 310, w: 32, h: 120, type: 'wall' },
      { x: 738, y: 310, w: 32, h: 120, type: 'wall' },
    ],
    spawns: [
      { x: 90, y: 370 },
      { x: 1030, y: 370 },
      { x: 110, y: 110 },
      { x: 1010, y: 110 },
      { x: 110, y: 640 },
      { x: 1010, y: 640 },
    ],
  },

  desert: {
    id: 'desert',
    name: 'DESERT STRIKE',
    subtitle: 'OUTPOST ZERO',
    sky: 0xe3b888,
    fog: 0xdfb992,
    fogDensity: 0.012,
    floorBase: '#d4b284',
    floorAlt: '#c4a071',
    wallTop: '#b59268',
    wallTrim: '#00e5c4',
    sunColor: 0xfff0cc,
    sunIntensity: 1.3,
    hemiSky: 0xffe4b5,
    hemiGround: 0x5c4328,
    obstacles: [
      ...BORDER,
      // Military bunkers
      { x: 240, y: 210, w: 120, h: 42, type: 'wall' },
      { x: 760, y: 210, w: 120, h: 42, type: 'wall' },
      { x: 240, y: 488, w: 120, h: 42, type: 'wall' },
      { x: 760, y: 488, w: 120, h: 42, type: 'wall' },
      { x: 480, y: 340, w: 160, h: 60, type: 'crate' },
      { x: 480, y: 140, w: 60, h: 60, type: 'crate' },
      { x: 580, y: 540, w: 60, h: 60, type: 'crate' },
      { x: 140, y: 320, w: 48, h: 96, type: 'crate' },
      { x: 932, y: 320, w: 48, h: 96, type: 'crate' },
      { x: 530, y: 260, w: 60, h: 24, type: 'stall', awning: '#d35400' },
      { x: 530, y: 456, w: 60, h: 24, type: 'stall', awning: '#d35400' },
    ],
    spawns: [
      { x: 86, y: 370 },
      { x: 1034, y: 370 },
      { x: 120, y: 120 },
      { x: 1000, y: 120 },
      { x: 120, y: 630 },
      { x: 1000, y: 630 },
    ],
  },

  neon: {
    id: 'neon',
    name: 'NEON CITY',
    subtitle: 'CYBER ROOFTOPS',
    sky: 0x0b1020,
    fog: 0x101830,
    fogDensity: 0.015,
    floorBase: '#182032',
    floorAlt: '#111827',
    wallTop: '#1f2940',
    wallTrim: '#00e5c4',
    sunColor: 0x7df9ff,
    sunIntensity: 0.75,
    hemiSky: 0x45608a,
    hemiGround: 0x090c14,
    obstacles: [
      ...BORDER,
      { x: 450, y: 230, w: 220, h: 32, type: 'wall' },
      { x: 450, y: 478, w: 220, h: 32, type: 'wall' },
      { x: 220, y: 140, w: 120, h: 80, type: 'container', color: '#ff2e63' },
      { x: 780, y: 140, w: 120, h: 80, type: 'container', color: '#08d9d6' },
      { x: 220, y: 520, w: 120, h: 80, type: 'container', color: '#08d9d6' },
      { x: 780, y: 520, w: 120, h: 80, type: 'container', color: '#ff2e63' },
      { x: 520, y: 334, w: 80, h: 72, type: 'crate' },
      { x: 130, y: 340, w: 48, h: 64, type: 'crate' },
      { x: 942, y: 340, w: 48, h: 64, type: 'crate' },
    ],
    spawns: [
      { x: 86, y: 370 },
      { x: 1034, y: 370 },
      { x: 110, y: 120 },
      { x: 1010, y: 120 },
      { x: 110, y: 630 },
      { x: 1010, y: 630 },
    ],
  },
};

export function resolveCircleObstacles(entity, obstacles) {
  const r = entity.radius;
  for (const rect of obstacles) {
    const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));
    const dx = entity.x - closestX;
    const dy = entity.y - closestY;
    const distSq = dx * dx + dy * dy;
    if (distSq < r * r) {
      const dist = Math.sqrt(distSq);
      if (dist === 0) {
        entity.x += r;
      } else {
        const push = r - dist;
        entity.x += (dx / dist) * push;
        entity.y += (dy / dist) * push;
      }
    }
  }
  entity.x = Math.max(28 + r, Math.min(MAP_W - 28 - r, entity.x));
  entity.y = Math.max(28 + r, Math.min(MAP_H - 28 - r, entity.y));
}

export function pointInObstacle(x, y, obstacles) {
  for (const r of obstacles) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return r;
    }
  }
  return null;
}

export function hasLineOfSight(x1, y1, x2, y2, obstacles) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.ceil(dist / 14);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (pointInObstacle(x1 + dx * t, y1 + dy * t, obstacles)) return false;
  }
  return true;
}
