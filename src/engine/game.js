import { PALETTE } from '../config/palette.js';
import { getEndlessConfig, getStageConfig } from '../config/stages.js';
import { markStageCleared, updateEndlessHighScore } from '../storage.js';
import { DOG_STARTLE_CHANCE } from '../config/constants.js';
import { checkDogVehicleCollision } from './collision.js';
import { DogManager } from './dogManager.js';
import { TrafficAI } from './trafficAI.js';

/**
 * 《狗才待轉》核心遊戲主引擎與狀態機
 */
export class GameEngine {
  constructor({ renderer, audio, callbacks }) {
    this.renderer = renderer;
    this.audio = audio;
    this.callbacks = callbacks;

    this.dogManager = new DogManager();
    this.trafficAI = new TrafficAI();

    this.state = 'IDLE'; // IDLE | PLAYING | PAUSED | STAGE_CLEAR | GAME_OVER
    this.mode = 'stage'; // stage | endless
    this.stageId = 1;
    this.currentConfig = getStageConfig(1);

    this.time = 0;
    this.particles = [];
    this.shakeTimer = 0;
    this.crashPoint = null;

    this.rafId = null;
    this.lastFrameTs = 0;
  }

  startStage(stageId) {
    this.mode = 'stage';
    this.stageId = stageId;
    this.currentConfig = getStageConfig(stageId);
    this.beginSession();
  }

  startEndless() {
    this.mode = 'endless';
    this.stageId = 0;
    this.currentConfig = getEndlessConfig(0);
    this.beginSession();
  }

  beginSession() {
    this.state = 'PLAYING';
    this.time = 0;
    this.particles = [];
    this.shakeTimer = 0;
    this.crashPoint = null;

    this.dogManager.reset(this.currentConfig.totalDogs, this.currentConfig.dogSpawnInterval);
    this.trafficAI.reset();
    this.trafficAI.seedInitialTraffic(this.currentConfig);

    this.emitHud();
    this.ensureLoop();
  }

  restart() {
    if (this.mode === 'stage') {
      this.startStage(this.stageId);
    } else {
      this.startEndless();
    }
  }

  pause() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
  }

  resume() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.lastFrameTs = performance.now();
  }

  stop() {
    this.state = 'IDLE';
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /**
   * 按鈕 A：前往待轉格
   */
  triggerToBox() {
    if (this.state !== 'PLAYING') return false;
    const dog = this.dogManager.dispatchToBox();
    if (!dog) return false;

    this.audio.playDispatchA();
    this.spawnDust(dog.x, dog.y, PALETTE.skyLight);
    this.emitHud();
    return true;
  }

  /**
   * 按鈕 B：從待轉格出發
   */
  triggerFromBox() {
    if (this.state !== 'PLAYING') return false;
    const dog = this.dogManager.dispatchFromBox();
    if (!dog) return false;

    this.audio.playDispatchB();
    this.spawnDust(dog.x, dog.y, PALETTE.mintLight);
    this.emitHud();
    return true;
  }

  ensureLoop() {
    if (this.rafId !== null) return;
    this.lastFrameTs = performance.now();
    const tick = (now) => {
      const rawDt = (now - this.lastFrameTs) / 1000;
      this.lastFrameTs = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.step(dt);
      this.render();

      if (this.state !== 'IDLE') {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  step(dt) {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    this.updateParticles(dt);

    if (this.state !== 'PLAYING') return;

    this.time += dt;

    if (this.mode === 'endless') {
      this.currentConfig = getEndlessConfig(this.dogManager.safeCount);
      this.dogManager.setSpawnInterval(this.currentConfig.dogSpawnInterval);
    }

    const prevQueue = this.dogManager.getQueueCount();
    const prevBox = this.dogManager.getBoxCount();

    this.trafficAI.update(dt, this.currentConfig, this.dogManager.getBoxDogs(), {
      onHonk: (vehicle) => this.handleHonk(vehicle),
    });
    this.dogManager.update(dt, {
      onDogSafe: (dog, safeCount) => {
        this.audio.playSafe();
        this.spawnSafeBurst(dog.x, dog.y);
        this.emitHud();

        if (this.mode === 'stage' && safeCount >= this.currentConfig.totalDogs) {
          this.handleStageClear();
        }
      },
    });

    if (
      prevQueue !== this.dogManager.getQueueCount() ||
      prevBox !== this.dogManager.getBoxCount()
    ) {
      this.emitHud();
    }

    // 碰撞檢測：移動中的狗狗與行駛中的車輛
    const movingDogs = this.dogManager.getActiveMovingDogs();
    for (const dog of movingDogs) {
      for (const vehicle of this.trafficAI.vehicles) {
        if (checkDogVehicleCollision(dog, vehicle)) {
          this.handleCollision(dog, vehicle);
          return;
        }
      }
    }
  }

  /**
   * 右側來車被待轉區的狗擋住太久而按喇叭：待轉格內每隻狗有機率被嚇到直接衝出
   */
  handleHonk(vehicle) {
    this.audio.playHonk();
    const startled = this.dogManager.scareBoxDogs(DOG_STARTLE_CHANCE);
    for (const dog of startled) {
      this.particles.push({
        x: dog.x,
        y: dog.y - 14,
        vx: 0,
        vy: -10,
        color: PALETTE.alertRed,
        text: '!',
        life: 0.7,
        maxLife: 0.7,
      });
    }
    if (startled.length > 0) this.emitHud();
  }

  handleStageClear() {
    this.state = 'STAGE_CLEAR';
    this.audio.playClear();
    const save = markStageCleared(this.stageId);
    this.callbacks?.onStageClear?.({
      stageId: this.stageId,
      stageTitle: this.currentConfig.title,
      totalDogs: this.currentConfig.totalDogs,
      save,
    });
  }

  handleCollision(dog, vehicle) {
    this.state = 'GAME_OVER';
    this.shakeTimer = 0.35;
    this.crashPoint = { x: dog.x, y: dog.y };
    this.audio.playCrash();
    this.spawnCrashBurst(dog.x, dog.y);

    if (this.mode === 'endless') {
      const score = this.dogManager.safeCount;
      const { save, isNewRecord } = updateEndlessHighScore(score);
      this.callbacks?.onGameOver?.({
        mode: 'endless',
        score,
        highScore: save.endlessHighScore,
        isNewRecord,
        vehicleLabel: vehicle.label,
      });
    } else {
      this.callbacks?.onGameOver?.({
        mode: 'stage',
        stageId: this.stageId,
        safeCount: this.dogManager.safeCount,
        totalDogs: this.currentConfig.totalDogs,
        vehicleLabel: vehicle.label,
      });
    }
  }

  emitHud() {
    this.callbacks?.onHudUpdate?.({
      mode: this.mode,
      stageId: this.stageId,
      safeCount: this.dogManager.safeCount,
      totalDogs: this.currentConfig.totalDogs,
      queueCount: this.dogManager.getQueueCount(),
      boxCount: this.dogManager.getBoxCount(),
    });
  }

  spawnDust(x, y, color) {
    for (let i = 0; i < 4; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 34,
        vy: (Math.random() - 0.5) * 34,
        size: 2,
        color,
        life: 0.28,
        maxLife: 0.28,
      });
    }
  }

  spawnSafeBurst(x, y) {
    this.particles.push({
      x,
      y: y - 8,
      vx: 0,
      vy: -30,
      color: PALETTE.mintLight,
      text: '+1',
      life: 0.75,
      maxLife: 0.75,
    });
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 56,
        vy: (Math.random() - 0.5) * 56,
        size: 2,
        color: i % 2 === 0 ? PALETTE.sunCream : PALETTE.mintLight,
        life: 0.45,
        maxLife: 0.45,
      });
    }
  }

  spawnCrashBurst(x, y) {
    for (let i = 0; i < 14; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 112,
        vy: (Math.random() - 0.5) * 112,
        size: i % 3 === 0 ? 3 : 2,
        color: i % 2 === 0 ? PALETTE.alertRed : PALETTE.sunCream,
        life: 0.55,
        maxLife: 0.55,
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  render() {
    this.renderer.render({
      time: this.time,
      vehicles: this.trafficAI.vehicles,
      dogs: this.dogManager.dogs,
      particles: this.particles,
      shakeTimer: this.shakeTimer,
      crashPoint: this.crashPoint,
    });
  }
}
