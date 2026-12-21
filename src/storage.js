import { STORAGE_KEY } from './config/constants.js';
import { getUserPermissions } from './config/permissions.js';

const DEFAULT_SAVE = {
  playerName: '',
  clearedStages: [],
  endlessHighScore: 0,
};

function sanitizeSave(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SAVE, clearedStages: [] };
  }

  const playerName = typeof raw.playerName === 'string' ? raw.playerName.slice(0, 16) : '';
  const clearedStages = Array.isArray(raw.clearedStages)
    ? [...new Set(raw.clearedStages.filter((n) => Number.isInteger(n) && n >= 1))].sort((a, b) => a - b)
    : [];
  const endlessHighScore =
    Number.isInteger(raw.endlessHighScore) && raw.endlessHighScore >= 0 ? raw.endlessHighScore : 0;

  return { playerName, clearedStages, endlessHighScore };
}

export function loadSave() {
  try {
    const rawText = window.localStorage.getItem(STORAGE_KEY);
    if (!rawText) return { ...DEFAULT_SAVE, clearedStages: [] };
    return sanitizeSave(JSON.parse(rawText));
  } catch {
    return { ...DEFAULT_SAVE, clearedStages: [] };
  }
}

export function writeSave(saveData) {
  const clean = sanitizeSave(saveData);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // 忽略隱私瀏覽或配額限制錯誤
  }
  return clean;
}

export function savePlayerName(name) {
  const current = loadSave();
  current.playerName = typeof name === 'string' ? name.trim().slice(0, 16) : '';
  return writeSave(current);
}

export function markStageCleared(stageId) {
  const current = loadSave();
  if (!current.clearedStages.includes(stageId)) {
    current.clearedStages.push(stageId);
    current.clearedStages.sort((a, b) => a - b);
  }
  return writeSave(current);
}

export function updateEndlessHighScore(score) {
  const current = loadSave();
  const isNewRecord = score > current.endlessHighScore;
  if (isNewRecord) {
    current.endlessHighScore = score;
    writeSave(current);
  }
  return { save: current, isNewRecord };
}

export function isStageUnlocked(stageId, clearedStages, playerName = '') {
  const perms = getUserPermissions(playerName);
  if (perms.unlockAllStages) return true;
  if (stageId <= 1) return true;
  return clearedStages.includes(stageId - 1);
}
