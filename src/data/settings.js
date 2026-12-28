// Persistent Settings, Player Profile, XP Progression, Match History & Leaderboard

const KEYS = {
  settings: 'drix_pvp_settings_v2',
  profile: 'drix_pvp_profile_v2',
  history: 'drix_pvp_history_v2',
};

export const DEFAULT_SETTINGS = {
  graphics: 'high', // low | medium | high | ultra
  showFps: true,
  shadows: true,
  fov: 75,
  mouseSens: 1.0,
  adsSens: 0.65,
  mobileSens: 1.0,
  masterVol: 0.85,
  sfxVol: 0.9,
  musicVol: 0.35,
  crosshairColor: '#00e5c4',
  crosshairSize: 7,
  cameraShake: true,
  mobileHud: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
};

export function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEYS.settings) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s) {
  localStorage.setItem(KEYS.settings, JSON.stringify(s));
}

export function loadProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEYS.profile) || 'null');
    if (raw) return raw;
  } catch {
    // ignore
  }
  const p = {
    id: 'DRX-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
    username: 'AGENT-1',
    color: '#00e5c4',
    xp: 0,
    level: 1,
    matches: 0,
    wins: 0,
    kills: 0,
    deaths: 0,
    headshots: 0,
    bestScore: 0,
    rating: 1200,
    primary: 'vandal',
    secondary: 'pistol',
  };
  saveProfile(p);
  return p;
}

export function saveProfile(p) {
  localStorage.setItem(KEYS.profile, JSON.stringify(p));
}

export function recordMatchResult(profile, result) {
  profile.matches += 1;
  profile.kills += result.kills;
  profile.deaths += result.deaths;
  profile.headshots += result.headshots;
  if (result.won) profile.wins += 1;
  if (result.score > profile.bestScore) profile.bestScore = result.score;

  const xpGained = result.kills * 45 + result.headshots * 25 + (result.won ? 180 : 60);
  profile.xp += xpGained;
  while (profile.xp >= profile.level * 500) {
    profile.xp -= profile.level * 500;
    profile.level += 1;
  }
  profile.rating = Math.max(800, profile.rating + (result.won ? 24 : -10) + result.kills * 2);
  saveProfile(profile);

  const hist = loadHistory();
  hist.unshift({
    date: new Date().toLocaleDateString(),
    mode: result.mode,
    map: result.mapName,
    won: result.won,
    score: result.score,
    kills: result.kills,
    deaths: result.deaths,
    headshots: result.headshots,
    accuracy: result.accuracy,
  });
  localStorage.setItem(KEYS.history, JSON.stringify(hist.slice(0, 12)));
  return xpGained;
}

export function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.history) || '[]');
  } catch {
    return [];
  }
}

export function getLeaderboard(profile, scope = 'all') {
  const mult = scope === 'weekly' ? 0.35 : 1;
  const rivals = [
    { name: 'VEX-PRO', level: 28, kills: Math.round(1840 * mult), wins: Math.round(92 * mult), kd: 2.41, rating: 2150 },
    { name: 'KIRA-99', level: 24, kills: Math.round(1520 * mult), wins: Math.round(78 * mult), kd: 2.12, rating: 1980 },
    { name: 'NIGHTFALL', level: 21, kills: Math.round(1310 * mult), wins: Math.round(64 * mult), kd: 1.88, rating: 1840 },
    { name: 'ZERO-X', level: 18, kills: Math.round(980 * mult), wins: Math.round(49 * mult), kd: 1.65, rating: 1690 },
    { name: 'SOLARIS', level: 14, kills: Math.round(740 * mult), wins: Math.round(35 * mult), kd: 1.42, rating: 1510 },
  ];
  const kd = profile.deaths > 0 ? +(profile.kills / profile.deaths).toFixed(2) : profile.kills;
  rivals.push({
    name: `${profile.username} (YOU)`,
    level: profile.level,
    kills: profile.kills,
    wins: profile.wins,
    kd,
    rating: profile.rating,
    isPlayer: true,
  });
  return rivals.sort((a, b) => b.rating - a.rating);
}
