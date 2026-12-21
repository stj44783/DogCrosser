import { PALETTE } from '../config/palette.js';
import { getUserPermissions } from '../config/permissions.js';
import { STAGES } from '../config/stages.js';
import { getDogSprite, renderPixelIcon } from '../graphics/sprites.js';
import { isStageUnlocked, loadSave, savePlayerName } from '../storage.js';

/**
 * UI 畫面切換、車牌名稱綁定、點陣圖示渲染與 HUD 面板控制器
 */
export class HUDController {
  constructor() {
    this.screens = {
      menu: document.getElementById('screen-menu'),
      stages: document.getElementById('screen-stages'),
      game: document.getElementById('screen-game'),
    };

    this.el = {
      playerNameInput: document.getElementById('input-player-name'),
      menuDisplayName: document.getElementById('menu-display-name'),
      menuSuperBadge: document.getElementById('menu-super-badge'),
      menuEndlessBest: document.getElementById('menu-endless-best'),
      menuStageSummary: document.getElementById('menu-stage-summary'),
      stageGrid: document.getElementById('stage-grid'),
      stagesClearedCount: document.getElementById('stages-cleared-count'),

      hudModeLabel: document.getElementById('hud-mode-label'),
      hudPrimaryStat: document.getElementById('hud-primary-stat'),
      hudSecondaryLabel: document.getElementById('hud-secondary-label'),
      hudSecondaryStat: document.getElementById('hud-secondary-stat'),

      btnToBox: document.getElementById('btn-to-box'),
      btnFromBox: document.getElementById('btn-from-box'),
      ctrlQueueCount: document.getElementById('ctrl-queue-count'),
      ctrlBoxCount: document.getElementById('ctrl-box-count'),

      overlayPause: document.getElementById('overlay-pause'),
      overlayClear: document.getElementById('overlay-clear'),
      overlayGameover: document.getElementById('overlay-gameover'),

      clearTitle: document.getElementById('clear-title'),
      clearDesc: document.getElementById('clear-desc'),
      btnNextStage: document.getElementById('btn-next-stage'),

      gameoverDesc: document.getElementById('gameover-desc'),
      gameoverStatLabel: document.getElementById('gameover-stat-label'),
      gameoverStatValue: document.getElementById('gameover-stat-value'),
      gameoverBestRow: document.getElementById('gameover-best-row'),
      gameoverBestValue: document.getElementById('gameover-best-value'),
      gameoverNewRecord: document.getElementById('gameover-new-record'),
      btnStagesGameover: document.getElementById('btn-stages-gameover'),
    };

    this.renderStaticPixelIcons();
  }

  renderStaticPixelIcons() {
    document.querySelectorAll('canvas[data-icon]').forEach((canvas) => {
      const key = canvas.dataset.icon;
      let fg = PALETTE.ink;
      let bg = null;
      if (key === 'turnSign') {
        fg = PALETTE.paperWhite;
        bg = PALETTE.signBlue;
      } else if (key === 'arrowUpRight' || key === 'arrowLeft') {
        fg = PALETTE.paperWhite;
      }
      renderPixelIcon(canvas, key, fg, bg);
    });

    // 首頁街頭招牌小柴犬徽章（與遊戲內狗狗共用完全相同 18×18 點陣精靈圖）
    const mascotCanvas = document.getElementById('menu-dog-mascot');
    if (mascotCanvas) {
      const ctx = mascotCanvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 18, 18);
      ctx.drawImage(getDogSprite(0, 0), 0, 0);
    }
  }

  syncSoundIcons(isMuted) {
    const iconKey = isMuted ? 'soundOff' : 'soundOn';
    document.querySelectorAll('#btn-sound-menu canvas, #btn-sound-hud canvas').forEach((c) => {
      c.dataset.icon = iconKey;
      renderPixelIcon(c, iconKey, PALETTE.ink);
    });
  }

  showScreen(name) {
    Object.entries(this.screens).forEach(([key, node]) => {
      node.classList.toggle('active', key === name);
    });
    if (name === 'menu') {
      this.refreshMenu();
    } else if (name === 'stages') {
      this.renderStageGrid();
    }
  }

  hideAllOverlays() {
    this.el.overlayPause.classList.add('hidden');
    this.el.overlayClear.classList.add('hidden');
    this.el.overlayGameover.classList.add('hidden');
  }

  initNameBinding() {
    const save = loadSave();
    this.el.playerNameInput.value = save.playerName || '';
    this.refreshMenu();

    const syncName = () => {
      savePlayerName(this.el.playerNameInput.value);
      this.refreshMenu();
    };
    this.el.playerNameInput.addEventListener('input', syncName);
    this.el.playerNameInput.addEventListener('blur', syncName);
  }

  refreshMenu() {
    const save = loadSave();
    const perms = getUserPermissions(save.playerName);
    const displayName = save.playerName ? save.playerName : '未領牌玩家';
    this.el.menuDisplayName.textContent = displayName;
    this.el.menuSuperBadge.classList.toggle('hidden', !perms.isSuperUser);
    this.el.menuEndlessBest.textContent = `${save.endlessHighScore} 隻`;
    this.el.menuStageSummary.textContent = perms.unlockAllStages
      ? `超級權限・全 ${STAGES.length} 關`
      : `已通關 ${save.clearedStages.length} / ${STAGES.length} 關`;
  }

  renderStageGrid(onSelectStage) {
    if (onSelectStage) {
      this.onSelectStage = onSelectStage;
    }
    const save = loadSave();
    const perms = getUserPermissions(save.playerName);
    this.el.stagesClearedCount.textContent = perms.unlockAllStages
      ? `全解鎖 (${save.clearedStages.length}/${STAGES.length})`
      : `${save.clearedStages.length} / ${STAGES.length}`;
    this.el.stageGrid.innerHTML = '';

    for (const stage of STAGES) {
      const unlocked = isStageUnlocked(stage.id, save.clearedStages, save.playerName);
      const cleared = save.clearedStages.includes(stage.id);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `stage-card ${cleared ? 'cleared' : ''} ${unlocked ? '' : 'locked'}`;
      card.disabled = !unlocked;

      const isAdminUnlock = perms.unlockAllStages && stage.id > 1 && !save.clearedStages.includes(stage.id - 1);
      const iconKey = cleared ? 'check' : unlocked ? (isAdminUnlock ? 'shield' : null) : 'lock';
      const statusLabel = cleared
        ? '已通關'
        : unlocked
          ? (isAdminUnlock ? '權限解鎖' : '可挑戰')
          : '未解鎖';
      const statusClass = cleared ? 'is-cleared' : unlocked ? 'is-open' : 'is-locked';

      card.innerHTML = `
        <div class="stage-card-top">
          <span class="stage-num">STAGE ${stage.id}</span>
          <span class="stage-status ${statusClass}">
            ${iconKey ? `<canvas class="px-icon" data-stage-icon="${iconKey}" width="12" height="12"></canvas>` : ''}
            <span>${statusLabel}</span>
          </span>
        </div>
        <div class="stage-meta">${stage.title} · ${stage.totalDogs} 隻</div>
        <div class="stage-hint">${stage.hint || ''}</div>
      `;

      const iconCanvas = card.querySelector('canvas[data-stage-icon]');
      if (iconCanvas) {
        const fg = cleared
          ? PALETTE.safeGreen
          : unlocked
            ? PALETTE.signBlue
            : PALETTE.chalkLight;
        renderPixelIcon(iconCanvas, iconKey, fg);
      }

      if (unlocked) {
        card.addEventListener('click', () => this.onSelectStage?.(stage.id));
      }
      this.el.stageGrid.appendChild(card);
    }
  }

  updateHud({ mode, stageId, safeCount, totalDogs, queueCount, boxCount }) {
    const save = loadSave();
    if (mode === 'stage') {
      this.el.hudModeLabel.textContent = `STAGE ${stageId}`;
      this.el.hudPrimaryStat.textContent = `${safeCount} / ${totalDogs}`;
      this.el.hudSecondaryLabel.textContent = '待轉中';
      this.el.hudSecondaryStat.textContent = `${boxCount}`;
    } else {
      const best = Math.max(save.endlessHighScore, safeCount);
      this.el.hudModeLabel.textContent = '無盡模式';
      this.el.hudPrimaryStat.textContent = `${safeCount} 隻`;
      this.el.hudSecondaryLabel.textContent = '最高';
      this.el.hudSecondaryStat.textContent = `${best}`;
    }

    this.el.ctrlQueueCount.textContent = `排隊中: ${queueCount}`;
    this.el.ctrlBoxCount.textContent = `待轉格: ${boxCount}`;
    this.el.btnToBox.classList.toggle('is-disabled', queueCount === 0);
    this.el.btnFromBox.classList.toggle('is-disabled', boxCount === 0);
  }

  showPause(isPaused) {
    this.el.overlayPause.classList.toggle('hidden', !isPaused);
  }

  showStageClear({ stageId, stageTitle, totalDogs }) {
    const hasNext = stageId < STAGES.length;
    this.el.clearTitle.textContent = `STAGE ${stageId} 通關！`;
    this.el.clearDesc.textContent = `「${stageTitle}」成功護送 ${totalDogs} 隻狗狗安全左轉！`;
    this.el.btnNextStage.classList.toggle('hidden', !hasNext);
    this.el.overlayClear.classList.remove('hidden');
  }

  showGameOver(payload) {
    if (payload.mode === 'endless') {
      this.el.gameoverDesc.textContent = `狗狗在待轉途中與「${payload.vehicleLabel}」發生碰撞！`;
      this.el.gameoverStatLabel.textContent = '本次安全護送';
      this.el.gameoverStatValue.textContent = `${payload.score} 隻`;
      this.el.gameoverBestRow.classList.remove('hidden');
      this.el.gameoverBestValue.textContent = `${payload.highScore} 隻`;
      this.el.gameoverNewRecord.classList.toggle('hidden', !payload.isNewRecord);
      this.el.btnStagesGameover.classList.add('hidden');
    } else {
      this.el.gameoverDesc.textContent = `第 ${payload.stageId} 關失敗：撞上行駛中的「${payload.vehicleLabel}」！`;
      this.el.gameoverStatLabel.textContent = '護送進度';
      this.el.gameoverStatValue.textContent = `${payload.safeCount} / ${payload.totalDogs} 隻`;
      this.el.gameoverBestRow.classList.add('hidden');
      this.el.gameoverNewRecord.classList.add('hidden');
      this.el.btnStagesGameover.classList.remove('hidden');
    }
    this.el.overlayGameover.classList.remove('hidden');
  }
}
