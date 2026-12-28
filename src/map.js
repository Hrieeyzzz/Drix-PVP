// Valorant-inspired "MARKET" map geometry, cover, spawns, and collision helpers

export const MAP_W = 1120;
export const MAP_H = 740;

// Solid obstacles: walls, stone pillars, wooden crates, market stalls
export const OBSTACLES = [
  // Outer border walls
  { x: 0, y: 0, w: MAP_W, h: 28, type: 'wall' },
  { x: 0, y: MAP_H - 28, w: MAP_W, h: 28, type: 'wall' },
  { x: 0, y: 0, w: 28, h: MAP_H, type: 'wall' },
  { x: MAP_W - 28, y: 0, w: 28, h: MAP_H, type: 'wall' },

  // Central Market Courtyard Archway walls (creating the iconic Mid doorway choke)
  { x: 460, y: 260, w: 200, h: 28, type: 'wall' },
  { x: 460, y: 452, w: 200, h: 28, type: 'wall' },

  // Mid wooden cover boxes (Valorant style peeking crates)
  { x: 528, y: 344, w: 64, h: 52, type: 'crate' },

  // Top-left Market Stall (Red awning)
  { x: 110, y: 90, w: 150, h: 48, type: 'stall', awning: '#ff4655' },
  // Bottom-left crates
  { x: 130, y: 540, w: 58, h: 58, type: 'crate' },
  { x: 192, y: 562, w: 46, h: 36, type: 'crate' },

  // Top-right Market Stall (Teal awning)
  { x: 860, y: 90, w: 150, h: 48, type: 'stall', awning: '#00c4a7' },
  // Bottom-right crates
  { x: 920, y: 540, w: 58, h: 58, type: 'crate' },
  { x: 870, y: 562, w: 46, h: 36, type: 'crate' },

  // Left-side stone pillar wall (A-alley flank)
  { x: 260, y: 250, w: 32, h: 170, type: 'wall' },
  // Right-side stone pillar wall (B-alley flank)
  { x: 828, y: 250, w: 32, h: 170, type: 'wall' },

  // Extra tactical cover crates in courtyard
  { x: 350, y: 120, w: 52, h: 52, type: 'crate' },
  { x: 718, y: 120, w: 52, h: 52, type: 'crate' },
  { x: 350, y: 560, w: 52, h: 52, type: 'crate' },
  { x: 718, y: 560, w: 52, h: 52, type: 'crate' },

  // Center-lower fountain/counter stall
  { x: 510, y: 600, w: 100, h: 44, type: 'stall', awning: '#ff4655' },
  // Center-upper spice stall
  { x: 510, y: 96, w: 100, h: 44, type: 'stall', awning: '#e6a82e' },
];

// 6 tactical spawn points around the Market
export const SPAWN_POINTS = [
  { x: 96, y: 370 },   // Player default (West Market entry)
  { x: 1024, y: 370 }, // East Market entry
  { x: 110, y: 190 },  // NW Market
  { x: 1010, y: 190 }, // NE Market
  { x: 110, y: 650 },  // SW Alley
  { x: 1010, y: 650 }, // SE Alley
];

export const MAP_LABELS = [
  { text: 'MARKET MID', x: 560, y: 315 },
  { text: 'A ALLEY', x: 160, y: 360 },
  { text: 'B ALLEY', x: 960, y: 360 },
  { text: 'SPICE STALL', x: 560, y: 74 },
  { text: 'COURTYARD', x: 560, y: 530 },
];

export function circleRectCollision(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

export function resolveCircleObstacles(entity) {
  const r = entity.radius;
  for (const rect of OBSTACLES) {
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

export function pointInObstacle(x, y) {
  for (const r of OBSTACLES) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return r;
    }
  }
  return null;
}

export function hasLineOfSight(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const steps = Math.ceil(dist / 14);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (pointInObstacle(x1 + dx * t, y1 + dy * t)) return false;
  }
  return true;
}
