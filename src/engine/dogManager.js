import {
  DOG_BOX_CAPACITY,
  DOG_QUEUE_MAX,
  DOG_QUEUE_SLOTS,
  DOG_SPAWN_POS,
  DOG_SPEED,
  DOG_STARTLE_DURATION,
  SAFE_EXIT_X,
  SAFE_ZONE_X,
  STAGE1_CORRIDOR_X,
  STAGE2_CORRIDOR_Y,
  WAITING_BOX_SLOTS,
} from '../config/constants.js';

/**
 * 狗狗排隊、待轉格停靠與兩段式待轉移動管理器（方案 A）
 */
export class DogManager {
  constructor() {
    this.reset(Infinity, 2.0);
  }

  reset(totalDogs, spawnInterval) {
    this.totalDogs = totalDogs;
    this.spawnInterval = spawnInterval;
    this.spawnTimer = 0.25; // 開局短時間內即生成第一隻狗狗
    this.spawnedCount = 0;
    this.safeCount = 0;
    this.nextId = 1;

    this.dogs = [];
    this.queueOrder = []; // 排隊序列（queueOrder[0] 為按鈕 A 優先派遣對象）
    this.boxOrder = [];   // 待轉格內 FIFO 序列（boxOrder[0] 為按鈕 B 優先出發對象）
    this.reservedBoxSlots = new Set(); // 已指派給移動中或停靠中狗狗的待轉格索引
  }

  setSpawnInterval(interval) {
    this.spawnInterval = interval;
  }

  getQueueCount() {
    return this.queueOrder.length;
  }

  getBoxCount() {
    return this.boxOrder.length;
  }

  /** 目前仍停在待轉格內的狗狗（含正在受驚動畫中的，車輛仍須避讓） */
  getBoxDogs() {
    return this.dogs.filter((d) => d.state === 'IN_BOX' || d.state === 'STARTLED');
  }

  getActiveMovingDogs() {
    return this.dogs.filter((d) => d.state === 'TO_BOX' || d.state === 'TO_EXIT');
  }

  update(dt, callbacks) {
    // 1. 生成狗狗進場排隊（達畫面上限暫停生成，直到關卡總狗數全數進場）
    if (this.spawnedCount < this.totalDogs && this.queueOrder.length < DOG_QUEUE_MAX) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnDog();
        this.spawnTimer = this.spawnInterval;
      }
    }

    // 2. 更新每隻狗狗位置與狀態
    for (const dog of this.dogs) {
      dog.animTimer += dt;
      dog.isNextQueued = this.queueOrder[0] === dog;
      dog.isNextInBox = this.boxOrder[0] === dog;

      if (dog.state === 'TO_SLOT' || dog.state === 'QUEUED') {
        const idx = this.queueOrder.indexOf(dog);
        const target = DOG_QUEUE_SLOTS[Math.max(0, idx)];
        const arrived = this.moveToward(dog, target.x, target.y, DOG_SPEED * 0.9, dt);
        if (arrived) {
          dog.state = 'QUEUED';
          dog.heading = -Math.PI / 2; // 朝上面向路口
        } else {
          dog.state = 'TO_SLOT';
        }
      } else if (dog.state === 'TO_BOX') {
        const finished = this.followWaypoints(dog, DOG_SPEED, dt);
        if (finished) {
          dog.state = 'IN_BOX';
          dog.heading = Math.PI; // 朝左準備進行第二段待轉
          this.boxOrder.push(dog);
        }
      } else if (dog.state === 'IN_BOX') {
        dog.heading = Math.PI;
      } else if (dog.state === 'STARTLED') {
        // 原地跳起抖動（位置不變、不參與碰撞），動畫結束後直接衝出
        dog.heading = Math.PI;
        dog.startleTimer += dt;
        if (dog.startleTimer >= DOG_STARTLE_DURATION) {
          this.startExit(dog);
        }
      } else if (dog.state === 'TO_EXIT') {
        const finished = this.followWaypoints(dog, DOG_SPEED, dt);
        // 一旦越過西向停止線安全線即算安全抵達
        if (!dog.countedSafe && dog.x <= SAFE_ZONE_X) {
          dog.countedSafe = true;
          this.safeCount += 1;
          callbacks?.onDogSafe?.(dog, this.safeCount);
        }
        if (finished) {
          dog.state = 'DONE';
        }
      }
    }

    // 3. 清除已完全離場的狗狗
    this.dogs = this.dogs.filter((d) => d.state !== 'DONE');
  }

  spawnDog() {
    const slotIndex = this.queueOrder.length;
    const dog = {
      id: this.nextId++,
      variant: Math.floor(Math.random() * 4),
      x: DOG_SPAWN_POS.x,
      y: DOG_SPAWN_POS.y,
      heading: -Math.PI / 2,
      state: 'TO_SLOT',
      waypoints: [],
      boxSlotIndex: -1,
      countedSafe: false,
      animTimer: Math.random() * 2,
      isNextQueued: false,
      isNextInBox: false,
      slotIndex,
    };
    this.dogs.push(dog);
    this.queueOrder.push(dog);
    this.spawnedCount += 1;
  }

  /**
   * 按鈕 A：派遣右轉道排隊第一順位狗狗前往待轉格
   */
  dispatchToBox() {
    if (this.queueOrder.length === 0) return null;
    const freeSlot = this.findFreeBoxSlot();
    if (freeSlot === -1) return null; // 待轉格已滿

    const dog = this.queueOrder.shift();
    this.reservedBoxSlots.add(freeSlot);
    dog.boxSlotIndex = freeSlot;
    dog.state = 'TO_BOX';
    const slotPos = WAITING_BOX_SLOTS[freeSlot];
    dog.waypoints = [
      { x: STAGE1_CORRIDOR_X, y: Math.min(dog.y, 412) },
      { x: STAGE1_CORRIDOR_X, y: 286 },
      { x: slotPos.x, y: slotPos.y },
    ];
    return dog;
  }

  /**
   * 按鈕 B：派遣待轉格最早抵達（FIFO 第一順位）狗狗出發前往安全地點
   */
  dispatchFromBox() {
    if (this.boxOrder.length === 0) return null;
    return this.startExit(this.boxOrder[0]);
  }

  /**
   * 喇叭驚嚇：待轉格內每隻狗各自以 chance 機率不等指令直接衝出（不一定是 FIFO 第一順位）
   */
  scareBoxDogs(chance) {
    const startled = [];
    for (const dog of [...this.boxOrder]) {
      if (Math.random() < chance) {
        // 立刻退出 FIFO（玩家不能再派遣它），但仍佔著格位直到動畫結束
        this.boxOrder.splice(this.boxOrder.indexOf(dog), 1);
        dog.state = 'STARTLED';
        dog.startleTimer = 0;
        startled.push(dog);
      }
    }
    return startled;
  }

  startExit(dog) {
    const idx = this.boxOrder.indexOf(dog);
    if (idx !== -1) this.boxOrder.splice(idx, 1);
    if (dog.boxSlotIndex !== -1) {
      this.reservedBoxSlots.delete(dog.boxSlotIndex);
      dog.boxSlotIndex = -1;
    }
    dog.state = 'TO_EXIT';
    dog.waypoints = [
      { x: 244, y: STAGE2_CORRIDOR_Y },
      { x: SAFE_ZONE_X, y: STAGE2_CORRIDOR_Y },
      { x: SAFE_EXIT_X, y: STAGE2_CORRIDOR_Y },
    ];
    return dog;
  }

  findFreeBoxSlot() {
    for (let i = 0; i < DOG_BOX_CAPACITY; i++) {
      if (!this.reservedBoxSlots.has(i)) return i;
    }
    return -1;
  }

  followWaypoints(dog, speed, dt) {
    let remaining = speed * dt;
    while (remaining > 0 && dog.waypoints.length > 0) {
      const wp = dog.waypoints[0];
      const dx = wp.x - dog.x;
      const dy = wp.y - dog.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.001) {
        dog.heading = Math.atan2(dy, dx);
      }

      if (dist <= remaining) {
        dog.x = wp.x;
        dog.y = wp.y;
        dog.waypoints.shift();
        remaining -= dist;
      } else {
        dog.x += (dx / dist) * remaining;
        dog.y += (dy / dist) * remaining;
        remaining = 0;
      }
    }
    return dog.waypoints.length === 0;
  }

  moveToward(dog, tx, ty, speed, dt) {
    const dx = tx - dog.x;
    const dy = ty - dog.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (dist <= step || dist < 0.5) {
      dog.x = tx;
      dog.y = ty;
      return true;
    }
    dog.heading = Math.atan2(dy, dx);
    dog.x += (dx / dist) * step;
    dog.y += (dy / dist) * step;
    return false;
  }
}
