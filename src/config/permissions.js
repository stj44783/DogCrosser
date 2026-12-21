/**
 * 玩家權限與身分階級管理（支援 Super User 與後續高階權限擴充）
 */

export const USER_ROLES = {
  PLAYER: 'player',
  SUPER_USER: 'super_user',
};

export const SUPER_USER_NAMES = ['Master矮'];

export function isSuperUser(playerName) {
  if (typeof playerName !== 'string') return false;
  return SUPER_USER_NAMES.includes(playerName.trim());
}

/**
 * 依玩家名稱回傳完整權限物件，便於後續擴充高階功能（如：無敵模式、關卡微調、即時測試面板等）
 */
export function getUserPermissions(playerName) {
  const superUser = isSuperUser(playerName);
  return {
    role: superUser ? USER_ROLES.SUPER_USER : USER_ROLES.PLAYER,
    isSuperUser: superUser,
    unlockAllStages: superUser,
    // 預留後續版本高階權限旗標
    allowStageJump: superUser,
    allowTrafficTuning: superUser,
    allowInvincibilityToggle: superUser,
  };
}
