export interface AdaptiveState {
  wins: number;
  losses: number;
  runs: number;
  bestScore: number;
  bestWave: number;
  skillRating: number; // 0.65 (friendly) .. 1.45 (veteran)
}

export interface AdaptiveProfile {
  enemySpeedMul: number;
  enemyFireRateMul: number;
  enemyHpMul: number;
  projectileSpeedMul: number;
  repairDropChance: number;
  tierLabel: string;
}

const STORAGE_KEY = "kapal-samudra-adaptive-v1";

const DEFAULT_STATE: AdaptiveState = {
  wins: 0,
  losses: 0,
  runs: 0,
  bestScore: 0,
  bestWave: 1,
  skillRating: 1.0,
};

export function loadAdaptive(): AdaptiveState {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!raw || typeof raw !== "object") return { ...DEFAULT_STATE };
    return {
      wins: Number(raw.wins) || 0,
      losses: Number(raw.losses) || 0,
      runs: Number(raw.runs) || 0,
      bestScore: Number(raw.bestScore) || 0,
      bestWave: Number(raw.bestWave) || 1,
      skillRating: Math.max(0.65, Math.min(1.45, Number(raw.skillRating) || 1.0)),
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveAdaptive(state: AdaptiveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function recordRunResult(
  state: AdaptiveState,
  result: { won: boolean; score: number; wave: number; hpRatio: number }
): AdaptiveState {
  const next = { ...state };
  next.runs += 1;
  if (result.won) {
    next.wins += 1;
    const boost = 0.08 + result.hpRatio * 0.06;
    next.skillRating = Math.min(1.45, +(next.skillRating + boost).toFixed(3));
  } else {
    next.losses += 1;
    const ease = result.wave <= 2 ? 0.1 : 0.06;
    next.skillRating = Math.max(0.65, +(next.skillRating - ease).toFixed(3));
  }
  if (result.score > next.bestScore) next.bestScore = result.score;
  if (result.wave > next.bestWave) next.bestWave = result.wave;
  saveAdaptive(next);
  return next;
}

export function getAdaptiveProfile(state: AdaptiveState): AdaptiveProfile {
  const r = state.skillRating;
  let tierLabel = "Nakhoda Tangguh";
  if (r < 0.85) tierLabel = "Pelaut Pemula";
  else if (r >= 1.25) tierLabel = "Penguasa Samudra";
  else if (r >= 1.08) tierLabel = "Laksamana Badai";

  return {
    enemySpeedMul: 0.82 + (r - 0.65) * 0.48,
    enemyFireRateMul: 0.78 + (r - 0.65) * 0.55,
    enemyHpMul: 0.85 + (r - 0.65) * 0.42,
    projectileSpeedMul: 0.84 + (r - 0.65) * 0.36,
    repairDropChance: Math.max(0.14, Math.min(0.42, 0.34 - (r - 0.65) * 0.22)),
    tierLabel,
  };
}
