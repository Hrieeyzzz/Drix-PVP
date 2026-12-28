// Offscreen pixel-art sprite generator for realistic pixelated guns & characters

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function drawGrid(ctx, grid, palette, px = 1) {
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const color = palette[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
  }
}

export const WEAPON_SPRITES = {};
export const TILE_PATTERNS = {};

export function initSprites() {
  // Rifle: Vandal-X (22x9 pixel grid, pointing right)
  {
    const { c, ctx } = makeCanvas(24, 9);
    const grid = [
      '......dddd....oo........',
      'dd..ddMMMMddddMMdd......',
      'SSddMMMMMMMMMMMMMMMMBBBB',
      'SSSSMMLLLLMMMMMMMMMMBBbb',
      'SSSSddMMMMddMMddMMMMdd..',
      'dd....dd..gg..mm........',
      '..........gg..mm........',
      '..........gg...m........',
      '........................',
    ];
    drawGrid(ctx, grid, {
      d: '#10161d',
      M: '#2c3743',
      L: '#4e5d6c',
      S: '#5a3d2b',
      B: '#7a8a99',
      b: '#232c35',
      g: '#1a2028',
      m: '#3a4652',
      o: '#ff4655',
    });
    WEAPON_SPRITES.rifle = c;
  }

  // Pistol: Sheriff-P (14x7 pixel grid, pointing right)
  {
    const { c, ctx } = makeCanvas(14, 7);
    const grid = [
      '..dddddddddd..',
      '.dLLLLLLLLLLBB',
      '.dMMMMMMMMMMbb',
      '.dggddMMMMdd..',
      '..gg..dd......',
      '..gg..........',
      '..............',
    ];
    drawGrid(ctx, grid, {
      d: '#10161d',
      M: '#3b4856',
      L: '#8da0b2',
      B: '#cbd6e2',
      b: '#26313c',
      g: '#4a3525',
    });
    WEAPON_SPRITES.pistol = c;
  }

  // Knife: Tactical Blade (16x6 pixel grid, pointing right)
  {
    const { c, ctx } = makeCanvas(16, 6);
    const grid = [
      '......bbbbLLLL..',
      '.ddd.dMMMMLLLLL.',
      'dgggddMMMMLLWWWW',
      '.ddd.dBBBBLLW...',
      '......dd..d.....',
      '................',
    ];
    drawGrid(ctx, grid, {
      d: '#0f141a',
      g: '#ff4655',
      M: '#2e3844',
      B: '#536273',
      L: '#9eb0c2',
      W: '#f0f5fa',
    });
    WEAPON_SPRITES.knife = c;
  }

  // Market floor cobblestone tile (32x32)
  {
    const { c, ctx } = makeCanvas(32, 32);
    ctx.fillStyle = '#c8baa2';
    ctx.fillRect(0, 0, 32, 32);
    const shades = ['#d1c4ad', '#bfae93', '#c4b49a', '#b6a58a'];
    for (let y = 0; y < 32; y += 8) {
      const offset = (y / 8) % 2 === 0 ? 0 : 8;
      for (let x = -8; x < 32; x += 16) {
        const shade = shades[Math.abs((x * 3 + y * 7) >> 2) % shades.length];
        ctx.fillStyle = shade;
        ctx.fillRect(x + offset + 1, y + 1, 14, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + offset + 1, y + 1, 14, 1);
        ctx.fillStyle = 'rgba(60,45,30,0.22)';
        ctx.fillRect(x + offset, y, 16, 1);
      }
    }
    // subtle dust pixels
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(90,70,50,0.12)' : 'rgba(255,250,240,0.16)';
      ctx.fillRect((i * 13) % 32, (i * 19) % 32, 1, 1);
    }
    TILE_PATTERNS.floor = c;
  }

  // Crate texture (32x32)
  {
    const { c, ctx } = makeCanvas(32, 32);
    ctx.fillStyle = '#7e5534';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#996a42';
    ctx.fillRect(2, 2, 28, 28);
    // planks
    for (let y = 2; y < 30; y += 7) {
      ctx.fillStyle = '#6c472b';
      ctx.fillRect(2, y, 28, 1);
      ctx.fillStyle = '#b07f53';
      ctx.fillRect(2, y + 1, 28, 1);
    }
    // diagonal brace
    ctx.strokeStyle = '#654126';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.lineTo(28, 28);
    ctx.stroke();
    // corner nails
    ctx.fillStyle = '#2e241b';
    ctx.fillRect(3, 3, 2, 2);
    ctx.fillRect(27, 3, 2, 2);
    ctx.fillRect(3, 27, 2, 2);
    ctx.fillRect(27, 27, 2, 2);
    // border
    ctx.strokeStyle = '#472c18';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 30, 30);
    TILE_PATTERNS.crate = c;
  }
}

// Draw a realistic pixelated top-down tactical character
export function drawAgent(ctx, entity, time) {
  const { x, y, angle, color, visorColor, weapon, walkPhase, hitFlash, isPlayer, shield } = entity;

  ctx.save();
  ctx.translate(x, y);

  // Ground shadow
  ctx.fillStyle = 'rgba(10, 14, 20, 0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 5, 13, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle player ring on ground
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(0, 229, 196, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.rotate(angle);
  ctx.imageSmoothingEnabled = false;

  // Animated tactical boots (pixel rectangles)
  const stride = Math.sin(walkPhase) * 4;
  ctx.fillStyle = '#141a21';
  ctx.fillRect(-3 + stride, -9, 6, 4);
  ctx.fillRect(-3 - stride, 5, 6, 4);

  // Tactical shoulders & vest
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#18222d';
  ctx.fillRect(-7, -11, 14, 22);

  // Accent shoulder pads
  ctx.fillStyle = hitFlash > 0 ? '#ffdede' : color;
  ctx.fillRect(-5, -12, 9, 4);
  ctx.fillRect(-5, 8, 9, 4);

  // Chest rig / plate carrier highlight
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#2c3a48';
  ctx.fillRect(-4, -7, 8, 14);
  ctx.fillStyle = shield > 0 ? '#00e5c4' : '#4a5d6e';
  ctx.fillRect(-2, -5, 4, 10);

  // Arms reaching forward to hold gun
  ctx.fillStyle = hitFlash > 0 ? '#ffdede' : '#232e3b';
  ctx.fillRect(3, -8, 10, 4);
  ctx.fillRect(3, 4, 10, 4);

  // Helmet / Head
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#1c2530';
  ctx.fillRect(-6, -6, 12, 12);
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : color;
  ctx.fillRect(-4, -5, 6, 10);

  // Glowing tactical visor
  ctx.fillStyle = visorColor || (isPlayer ? '#00e5c4' : '#ff4655');
  ctx.fillRect(3, -4, 3, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(4, -3, 1, 3);

  // Realistic pixelated weapon sprite
  const sprite = WEAPON_SPRITES[weapon] || WEAPON_SPRITES.rifle;
  const kick = entity.recoilOffset || 0;
  if (weapon === 'rifle') {
    ctx.drawImage(sprite, 4 - kick, -1, 24, 9);
  } else if (weapon === 'pistol') {
    ctx.drawImage(sprite, 8 - kick, 0, 14, 7);
  } else {
    const slash = Math.sin(entity.knifeSwing || 0) * 0.6;
    ctx.save();
    ctx.translate(8, 5);
    ctx.rotate(slash);
    ctx.drawImage(sprite, 0, -3, 16, 6);
    ctx.restore();
  }

  // Muzzle flash
  if (entity.muzzleFlash > 0 && weapon !== 'knife') {
    const mx = weapon === 'rifle' ? 28 - kick : 22 - kick;
    const my = weapon === 'rifle' ? 2 : 2;
    ctx.fillStyle = '#fff6b0';
    ctx.fillRect(mx, my - 3, 7, 6);
    ctx.fillStyle = '#ff9d2e';
    ctx.fillRect(mx + 2, my - 5, 5, 10);
    ctx.fillStyle = '#ff4655';
    ctx.fillRect(mx + 6, my - 2, 4, 4);
  }

  ctx.restore();
}
