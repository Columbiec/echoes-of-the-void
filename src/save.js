import { MISSIONS, UPGRADES } from './data.js';

const KEY = 'echoes-of-the-void.v1';
export const freshSave = () => ({ bank: 0, cleared: 0, runs: 0, kills: 0, owned: [], muted: false });
const safeNumber = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;

export function loadSave() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (!raw) return freshSave();
    return {
      bank: safeNumber(raw.bank),
      cleared: Math.min(MISSIONS.length, safeNumber(raw.cleared)),
      runs: safeNumber(raw.runs),
      kills: safeNumber(raw.kills),
      owned: UPGRADES.filter(item => Array.isArray(raw.owned) && raw.owned.includes(item.id)).map(item => item.id),
      muted: raw.muted === true,
    };
  } catch {
    return freshSave();
  }
}

export function storeSave(save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}
