import { SoundFX } from './engine/audio.js';
import { GameEngine } from './engine/game.js';
import { Renderer } from './graphics/renderer.js';
import { HUDController } from './ui/hud.js';

function updateIntegerScale() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // 確保 360×640 畫布在大螢幕維持整數倍縮放（手機直向 1×，超高解析螢幕 2×）
  const scaleByW = Math.floor(vw / 360);
  const scaleByH = Math.floor((vh - 150) / 640);
  const intScale = Math.max(1, Math.min(2, scaleByW, scaleByH));
  document.documentElement.style.setProperty('--canvas-scale', String(intScale));
}

function bootstrap() {
  updateIntegerScale();
  window.addEventListener('resize', updateIntegerScale);

  const canvas = document.getElementById('game-canvas');
  const renderer = new Renderer(canvas);
  const audio = new SoundFX();
  const hud = new HUDController();

  const game = new GameEngine({
    renderer,
    audio,
    callbacks: {
      onHudUpdate: (data) => hud.updateHud(data),
      onStageClear: (data) => hud.showStageClear(data),
      onGameOver: (data) => hud.showGameOver(data),
    },
  });

  // 初始化車牌名稱與選關畫面
  hud.initNameBinding();
  hud.renderStageGrid((stageId) => {
    hud.hideAllOverlays();
    hud.showScreen('game');
    game.startStage(stageId);
  });

  // 音效開關同步（改用 12×12 點陣圖示）
  const soundButtons = [
    document.getElementById('btn-sound-menu'),
    document.getElementById('btn-sound-hud'),
  ];
  const syncSoundUI = () => {
    hud.syncSoundIcons(audio.muted);
    soundButtons.forEach((btn) => {
      if (btn) btn.setAttribute('aria-pressed', String(audio.muted));
    });
  };
  syncSoundUI();

  soundButtons.forEach((btn) => {
    btn?.addEventListener('click', () => {
      audio.toggleMute();
      syncSoundUI();
    });
  });

  // 主畫面模式切換
  document.getElementById('btn-stage-mode').addEventListener('click', () => {
    audio.ensureContext();
    hud.showScreen('stages');
  });

  document.getElementById('btn-endless-mode').addEventListener('click', () => {
    audio.ensureContext();
    hud.hideAllOverlays();
    hud.showScreen('game');
    game.startEndless();
  });

  document.getElementById('btn-stages-back').addEventListener('click', () => {
    hud.showScreen('menu');
  });

  // 底部街頭實體按鈕：pointerdown 立即下沉觸發，支援快速連點
  const bindActionTap = (btn, handler) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.ensureContext();
      btn.classList.add('is-pressed');
      handler();
    });
    const clearPress = () => btn.classList.remove('is-pressed');
    btn.addEventListener('pointerup', clearPress);
    btn.addEventListener('pointercancel', clearPress);
    btn.addEventListener('pointerleave', clearPress);
  };

  bindActionTap(document.getElementById('btn-to-box'), () => game.triggerToBox());
  bindActionTap(document.getElementById('btn-from-box'), () => game.triggerFromBox());

  // 暫停與結算面板按鈕
  document.getElementById('btn-pause').addEventListener('click', () => {
    if (game.state === 'PLAYING') {
      game.pause();
      hud.showPause(true);
    } else if (game.state === 'PAUSED') {
      hud.showPause(false);
      game.resume();
    }
  });

  document.getElementById('btn-resume').addEventListener('click', () => {
    hud.showPause(false);
    game.resume();
  });

  document.getElementById('btn-restart-pause').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.restart();
  });

  document.getElementById('btn-menu-pause').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.stop();
    hud.showScreen('menu');
  });

  document.getElementById('btn-next-stage').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.startStage(game.stageId + 1);
  });

  document.getElementById('btn-retry-clear').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.restart();
  });

  document.getElementById('btn-stages-clear').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.stop();
    hud.showScreen('stages');
  });

  document.getElementById('btn-menu-clear').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.stop();
    hud.showScreen('menu');
  });

  document.getElementById('btn-retry-gameover').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.restart();
  });

  document.getElementById('btn-stages-gameover').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.stop();
    hud.showScreen('stages');
  });

  document.getElementById('btn-menu-gameover').addEventListener('click', () => {
    hud.hideAllOverlays();
    game.stop();
    hud.showScreen('menu');
  });

  // 鍵盤輔助操作
  window.addEventListener('keydown', (e) => {
    if (game.state !== 'PLAYING' && game.state !== 'PAUSED') return;
    if (e.repeat) return;

    if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyJ') {
      e.preventDefault();
      game.triggerToBox();
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight' || e.code === 'KeyK' || e.code === 'Space') {
      e.preventDefault();
      game.triggerFromBox();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (game.state === 'PLAYING') {
        game.pause();
        hud.showPause(true);
      } else if (game.state === 'PAUSED') {
        hud.showPause(false);
        game.resume();
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.state === 'PLAYING') {
      game.pause();
      hud.showPause(true);
    }
  });
}

bootstrap();
