import {
  BOX_BOTTOM,
  BOX_LEFT,
  BOX_RIGHT,
  BOX_TOP,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DOG_RADIUS,
  GATE_CLAIM,
  GATE_LOOK,
  GATE_STOP_GAP,
  HONK_CHANCE,
  HONK_FIRST_WAIT,
  HONK_INTERVAL,
  HONK_VISUAL_TIME,
  LANE_CENTERS,
  SAFE_FOLLOW_GAP,
  STOP_OFFSET,
  TRAFFIC_SPAWN_MARGIN,
  VEHICLE_ACCEL,
  VEHICLE_BLOCK_DECEL,
  VEHICLE_BOX_STOP_GAP,
  VEHICLE_BRAKE,
  VEHICLE_TYPES,
  YIELD_DECEL,
  YIELD_GHOST_TIME,
  YIELD_HORIZON,
  YIELD_PATIENCE,
  YIELD_POSE_STEP,
  YIELD_STOP_BACK,
  YIELD_WAIT_CAP,
} from '../config/constants.js';

/**
 * 建構單一車道之參數化路徑（直線進場 -> 轉彎貝茲曲線 -> 直線離場）
 * 透過等距弧長採樣提供 O(1) 位姿查詢
 */
function buildSampledPath(points, curve = null) {
  const raw = [];
  raw.push(points[0]);
  if (curve) {
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const omt = 1 - t;
      raw.push({
        x: omt * omt * curve.p0.x + 2 * omt * t * curve.p1.x + t * t * curve.p2.x,
        y: omt * omt * curve.p0.y + 2 * omt * t * curve.p1.y + t * t * curve.p2.y,
      });
    }
  }
  raw.push(points[points.length - 1]);

  const samples = [{ x: raw[0].x, y: raw[0].y, s: 0, heading: 0 }];
  let total = 0;
  for (let i = 1; i < raw.length; i++) {
    const dx = raw[i].x - raw[i - 1].x;
    const dy = raw[i].y - raw[i - 1].y;
    const seg = Math.hypot(dx, dy);
    if (seg < 0.1) continue;
    total += seg;
    samples.push({
      x: raw[i].x,
      y: raw[i].y,
      s: total,
      heading: Math.atan2(dy, dx),
    });
  }
  if (samples.length > 1) {
    samples[0].heading = samples[1].heading;
  }
  return { samples, totalLength: total };
}

function samplePose(path, s) {
  const { samples, totalLength } = path;
  if (s <= 0) return samples[0];
  if (s >= totalLength) return samples[samples.length - 1];

  // 二分搜尋區間
  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s <= s) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.s - a.s);
  const ratio = (s - a.s) / span;

  // 平滑角度插值（處理 -PI / +PI 跳變）
  let diff = b.heading - a.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  return {
    x: a.x + (b.x - a.x) * ratio,
    y: a.y + (b.y - a.y) * ratio,
    heading: a.heading + diff * ratio,
  };
}

function createAllLaneSpecs() {
  const M = TRAFFIC_SPAWN_MARGIN;
  const W = CANVAS_WIDTH;
  const H = CANVAS_HEIGHT;

  // phase: 'A' 表示主要影響第一段（往待轉格），'B' 表示主要影響第二段（出待轉格）
  return [
    // 北向（從下方進入）
    {
      id: 'N0', dir: 'N', lane: 0, phase: 'B',
      path: buildSampledPath(
        [{ x: LANE_CENTERS.N[0], y: H + M }, { x: -M, y: LANE_CENTERS.W[0] }],
        {
          p0: { x: LANE_CENTERS.N[0], y: BOX_BOTTOM },
          p1: { x: LANE_CENTERS.N[0], y: LANE_CENTERS.W[0] },
          p2: { x: BOX_LEFT, y: LANE_CENTERS.W[0] },
        }
      ),
    },
    {
      id: 'N1', dir: 'N', lane: 1, phase: 'B',
      path: buildSampledPath([{ x: LANE_CENTERS.N[1], y: H + M }, { x: LANE_CENTERS.N[1], y: -M }]),
    },
    {
      id: 'N2', dir: 'N', lane: 2, phase: 'A',
      path: buildSampledPath(
        [{ x: LANE_CENTERS.N[2], y: H + M }, { x: W + M, y: LANE_CENTERS.E[2] }],
        {
          p0: { x: LANE_CENTERS.N[2], y: BOX_BOTTOM + 16 },
          p1: { x: LANE_CENTERS.N[2], y: LANE_CENTERS.E[2] },
          p2: { x: BOX_RIGHT + 16, y: LANE_CENTERS.E[2] },
        }
      ),
    },

    // 南向（從上方進入）
    {
      id: 'S0', dir: 'S', lane: 0, phase: 'A',
      path: buildSampledPath(
        [{ x: LANE_CENTERS.S[0], y: -M }, { x: W + M, y: LANE_CENTERS.E[0] }],
        {
          p0: { x: LANE_CENTERS.S[0], y: BOX_TOP },
          p1: { x: LANE_CENTERS.S[0], y: LANE_CENTERS.E[0] },
          p2: { x: BOX_RIGHT, y: LANE_CENTERS.E[0] },
        }
      ),
    },
    {
      id: 'S1', dir: 'S', lane: 1, phase: 'B',
      path: buildSampledPath([{ x: LANE_CENTERS.S[1], y: -M }, { x: LANE_CENTERS.S[1], y: H + M }]),
    },
    {
      id: 'S2', dir: 'S', lane: 2, phase: 'B',
      path: buildSampledPath(
        [{ x: LANE_CENTERS.S[2], y: -M }, { x: -M, y: LANE_CENTERS.W[2] }],
        {
          p0: { x: LANE_CENTERS.S[2], y: BOX_TOP - 16 },
          p1: { x: LANE_CENTERS.S[2], y: LANE_CENTERS.W[2] },
          p2: { x: BOX_LEFT - 16, y: LANE_CENTERS.W[2] },
        }
      ),
    },

    // 東向（從左側進入）
    {
      id: 'E0', dir: 'E', lane: 0, phase: 'B',
      path: buildSampledPath(
        [{ x: -M, y: LANE_CENTERS.E[0] }, { x: LANE_CENTERS.N[0], y: -M }],
        {
          p0: { x: BOX_LEFT, y: LANE_CENTERS.E[0] },
          p1: { x: LANE_CENTERS.N[0], y: LANE_CENTERS.E[0] },
          p2: { x: LANE_CENTERS.N[0], y: BOX_TOP },
        }
      ),
    },
    {
      id: 'E1', dir: 'E', lane: 1, phase: 'A',
      path: buildSampledPath([{ x: -M, y: LANE_CENTERS.E[1] }, { x: W + M, y: LANE_CENTERS.E[1] }]),
    },
    {
      id: 'E2', dir: 'E', lane: 2, phase: 'A',
      path: buildSampledPath(
        [{ x: -M, y: LANE_CENTERS.E[2] }, { x: LANE_CENTERS.S[2], y: H + M }],
        {
          p0: { x: BOX_LEFT - 16, y: LANE_CENTERS.E[2] },
          p1: { x: LANE_CENTERS.S[2], y: LANE_CENTERS.E[2] },
          p2: { x: LANE_CENTERS.S[2], y: BOX_BOTTOM + 16 },
        }
      ),
    },

    // 西向（從右側進入）
    {
      id: 'W0', dir: 'W', lane: 0, phase: 'A',
      path: buildSampledPath(
        [{ x: W + M, y: LANE_CENTERS.W[0] }, { x: LANE_CENTERS.S[0], y: H + M }],
        {
          p0: { x: BOX_RIGHT, y: LANE_CENTERS.W[0] },
          p1: { x: LANE_CENTERS.S[0], y: LANE_CENTERS.W[0] },
          p2: { x: LANE_CENTERS.S[0], y: BOX_BOTTOM },
        }
      ),
    },
    {
      id: 'W1', dir: 'W', lane: 1, phase: 'A',
      path: buildSampledPath([{ x: W + M, y: LANE_CENTERS.W[1] }, { x: -M, y: LANE_CENTERS.W[1] }]),
    },
    {
      id: 'W2', dir: 'W', lane: 2, phase: 'B',
      path: buildSampledPath(
        [{ x: W + M, y: LANE_CENTERS.W[2] }, { x: LANE_CENTERS.N[2], y: -M }],
        {
          p0: { x: BOX_RIGHT + 16, y: LANE_CENTERS.W[2] },
          p1: { x: LANE_CENTERS.N[2], y: LANE_CENTERS.W[2] },
          p2: { x: LANE_CENTERS.N[2], y: BOX_TOP - 16 },
        }
      ),
    },
  ];
}

// 以多顆圓近似車身（沿車長排列），供跨車道碰撞預測使用
const BODY_CIRCLES = {
  moto: { r: 7, offs: [-5, 5] },
  car: { r: 11, offs: [-9, 0, 9] },
  truck: { r: 14, offs: [-16, 0, 16] },
};
const BODY_MARGIN = 5;

function bodiesOverlap(pa, typeA, pb, typeB, margin = BODY_MARGIN) {
  const A = BODY_CIRCLES[typeA];
  const B = BODY_CIRCLES[typeB];
  const ca = Math.cos(pa.heading);
  const sa = Math.sin(pa.heading);
  const cb = Math.cos(pb.heading);
  const sb = Math.sin(pb.heading);
  const lim = A.r + B.r + margin;
  const limSq = lim * lim;
  for (const oa of A.offs) {
    const ax = pa.x + ca * oa;
    const ay = pa.y + sa * oa;
    for (const ob of B.offs) {
      const dx = ax - (pb.x + cb * ob);
      const dy = ay - (pb.y + sb * ob);
      if (dx * dx + dy * dy < limSq) return true;
    }
  }
  return false;
}

/** 從現在起 t 秒內的預估行進距離（不受阻時加速至極速；受阻時視為煞車停止） */
function travelDistance(speed, vmax, t, held) {
  if (held) {
    const tStop = speed / VEHICLE_BRAKE;
    const tt = Math.min(t, tStop);
    return speed * tt - 0.5 * VEHICLE_BRAKE * tt * tt;
  }
  const tAcc = Math.max(0, (vmax - speed) / VEHICLE_ACCEL);
  if (t <= tAcc) return speed * t + 0.5 * VEHICLE_ACCEL * t * t;
  return speed * tAcc + 0.5 * VEHICLE_ACCEL * tAcc * tAcc + vmax * (t - tAcc);
}

/** 預先計算哪些車道組合的路徑會相交／靠近（同車道由跟車邏輯處理） */
function buildLaneConflictMap(specs) {
  const pts = specs.map((spec) => {
    const out = [];
    for (let s = 0; s <= spec.path.totalLength; s += 4) out.push(samplePose(spec.path, s));
    return out;
  });
  const map = new Map();
  for (let i = 0; i < specs.length; i++) {
    for (let j = 0; j < specs.length; j++) {
      if (i === j) continue;
      let near = false;
      for (const a of pts[i]) {
        for (const b of pts[j]) {
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          if (dx * dx + dy * dy < 36 * 36) {
            near = true;
            break;
          }
        }
        if (near) break;
      }
      if (near) map.set(`${specs[i].id}|${specs[j].id}`, true);
    }
  }
  return map;
}

/** 路徑穿越「路口＋斑馬線」範圍（停止線所圍區域）的弧長區間 */
function computeGate(path) {
  const x0 = BOX_LEFT - STOP_OFFSET;
  const x1 = BOX_RIGHT + STOP_OFFSET;
  const y0 = BOX_TOP - STOP_OFFSET;
  const y1 = BOX_BOTTOM + STOP_OFFSET;
  let sIn = null;
  let sOut = null;
  for (let s = 0; s <= path.totalLength; s += 2) {
    const p = samplePose(path, s);
    if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) {
      if (sIn === null) sIn = s;
      sOut = s;
    }
  }
  return { sIn: sIn ?? path.totalLength, sOut: sOut ?? path.totalLength };
}

/**
 * 交通 AI 與波次生成控制器
 */
export class TrafficAI {
  constructor() {
    this.laneSpecs = createAllLaneSpecs();
    for (const spec of this.laneSpecs) spec.gate = computeGate(spec.path);
    this.laneConflicts = buildLaneConflictMap(this.laneSpecs);
    this.reset();
  }

  reset() {
    this.vehicles = [];
    this.nextId = 1;
    this.spawnTimer = 0.2;
    this.waveTimer = 0;
  }

  seedInitialTraffic(config) {
    // 開局先預放 2～3 台已進入視野的車輛，讓路口一開始就有臨場感
    const starterLanes = ['E1', 'W1', 'S1'];
    for (const laneId of starterLanes) {
      const spec = this.laneSpecs.find((l) => l.id === laneId);
      if (!spec) continue;
      const v = this.createVehicle(spec, config);
      v.s = 80 + Math.random() * 60;
      const pose = samplePose(spec.path, v.s);
      v.x = pose.x;
      v.y = pose.y;
      v.heading = pose.heading;
      this.vehicles.push(v);
    }
  }

  /**
   * @param {number} dt
   * @param {object} config 關卡／無盡難度設定
   * @param {Array} boxDogs 目前靜止停在待轉格內的狗狗（車輛必須停下等候）
   * @param {{onHonk?: (vehicle: object) => void}} callbacks
   */
  update(dt, config, boxDogs = [], callbacks = {}) {
    this.waveTimer += dt;
    this.spawnTimer -= dt;

    // 1. 波次生成控制（確保周期內存在可通行空檔）
    if (this.spawnTimer <= 0) {
      if (this.vehicles.length < config.maxVehicles) {
        const spawned = this.trySpawnVehicle(config);
        // 車潮關卡（下班車潮 / 傳說待轉王）有機率連發第二台形成車隊波次
        if (
          spawned &&
          config.platoonChance > 0 &&
          this.vehicles.length < config.maxVehicles &&
          Math.random() < config.platoonChance
        ) {
          this.trySpawnVehicle(config);
        }
      }
      // 略帶隨機性的生成間隔
      const jitter = 0.75 + Math.random() * 0.5;
      this.spawnTimer = config.trafficInterval * jitter;
    }

    // 1.5 跨車道碰撞預測：較新的車讓較舊的車（或讓已停住的車）
    this.computeYieldLimits();

    // 2. 依車道分組並由前到後更新車速（同車道防追撞）
    const byLane = new Map();
    for (const v of this.vehicles) {
      if (!byLane.has(v.laneId)) byLane.set(v.laneId, []);
      byLane.get(v.laneId).push(v);
    }

    for (const list of byLane.values()) {
      list.sort((a, b) => b.s - a.s); // s 較大者在前
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        let targetSpeed = v.maxSpeed;
        v.isBraking = false;

        if (i > 0) {
          const front = list[i - 1];
          const centerDist = front.s - v.s;
          const minGap = front.length * 0.5 + v.length * 0.5 + SAFE_FOLLOW_GAP;
          const slowZone = minGap + 44;

          if (centerDist <= minGap) {
            targetSpeed = Math.min(v.maxSpeed, front.speed * 0.6);
            if (centerDist < minGap - 2) targetSpeed = 0;
            v.isBraking = true;
          } else if (centerDist < slowZone) {
            const ratio = (centerDist - minGap) / (slowZone - minGap);
            const blended = front.speed + (v.maxSpeed - front.speed) * ratio;
            targetSpeed = Math.min(v.maxSpeed, blended);
            if (targetSpeed < v.speed - 4) v.isBraking = true;
          }
        }

        // 待轉格內有狗：車頭需在狗狗安全圈前停下，並依停等時間判定是否按喇叭
        const stopLimit = this.getBoxStopLimit(v, boxDogs);
        v.blockedByDog = false;
        if (stopLimit !== null) {
          const room = stopLimit - v.s;
          const cap = room <= 0.5 ? 0 : Math.sqrt(2 * VEHICLE_BLOCK_DECEL * room);
          if (cap < targetSpeed) {
            targetSpeed = cap;
            v.isBraking = true;
            v.blockedByDog = true;
          }
        }
        // 只有排頭（前車未同樣被擋）的車會不耐煩按喇叭
        const isLeadWaiter = v.blockedByDog && !(i > 0 && list[i - 1].blockedByDog);
        if (!isLeadWaiter) {
          v.waitTime = 0;
          v.nextHonkAt = HONK_FIRST_WAIT;
        } else if (v.speed < 8) {
          v.waitTime += dt;
          if (v.waitTime >= v.nextHonkAt) {
            v.nextHonkAt += HONK_INTERVAL;
            if (Math.random() < HONK_CHANCE) {
              v.honkTimer = HONK_VISUAL_TIME;
              callbacks.onHonk?.(v);
            }
          }
        }
        if (v.honkTimer > 0) v.honkTimer = Math.max(0, v.honkTimer - dt);

        // 被跨車道讓行擋住的時間：停住時累計，順利移動時緩慢遞減（保留一點耐心記錄，讓它擠出去）
        if (v.yieldLimit !== null && v.speed < 5) v.blockWait = Math.min(YIELD_WAIT_CAP, v.blockWait + dt);
        else if (v.yieldLimit === null) v.blockWait = Math.max(0, v.blockWait - dt);

        // 跨車道讓行：在預測碰撞點前煞停
        if (v.yieldLimit !== null) {
          const room = v.yieldLimit - v.s;
          const cap = room <= 0.5 ? 0 : Math.sqrt(2 * YIELD_DECEL * room);
          if (cap < targetSpeed) {
            targetSpeed = cap;
            if (targetSpeed < v.speed - 4) v.isBraking = true;
          }
        }
        v.held = targetSpeed < v.maxSpeed * 0.85;

        // 平滑加減速
        const accel = targetSpeed < v.speed ? 280 : 130;
        if (v.speed < targetSpeed) {
          v.speed = Math.min(targetSpeed, v.speed + accel * dt);
        } else {
          v.speed = Math.max(targetSpeed, v.speed - accel * dt);
        }

        v.s += v.speed * dt;
        const pose = samplePose(v.path, v.s);
        v.x = pose.x;
        v.y = pose.y;
        v.heading = pose.heading;
      }
    }

    // 3. 移除已離開畫面之車輛
    this.vehicles = this.vehicles.filter((v) => v.s < v.path.totalLength);
  }

  /**
   * 為每台車計算 yieldLimit（必須在此弧長前停下），避免與其他車道的車輛互相穿過。
   *  1. 看正前方路徑：若他車「目前的車身」擋在前方就煞停；雙方互相擋住時，優先權高者先行。
   *  2. 優先權低者還會提早避開優先權高、且正在移動的車「未來 YIELD_HORIZON 秒」的路徑（等它先過）。
   *  3. 優先權＝較早出現（id 小）者；被擋太久（blockWait）者升級為最優先，並縮小安全距離慢慢擠出去，
   *     多車繞圈互卡時就能由等最久的那台打開缺口、其他車依序跟上。等太久仍動不了才穿過（最後手段）。
   * 同車道前車必然較舊，所以一般情況不會形成互相等待。
   */
  computeYieldLimits() {
    const vs = this.vehicles;
    for (const v of vs) {
      const halfL0 = v.length * 0.5;
      v._stage = v.s + halfL0 < v.gate.sIn ? 'before' : v.s - halfL0 > v.gate.sOut ? 'after' : 'inside';
      v._patient = v.blockWait >= YIELD_PATIENCE;
      // 優先權：等太久者 > 已在路口內 > 路口外；同級以 id（較早出現）排序
      v._key = v._patient ? -1e6 - v.blockWait : (v._stage === 'inside' ? 0 : 1e9) + v.id;
      v.yieldLimit = null;
      v._swath = null;
      v._now = [{ x: v.x, y: v.y, heading: v.heading }];
    }

    for (const me of vs) {
      if (me.blockWait >= YIELD_GHOST_TIME || me._stage === 'after') continue; // 最後手段：動不了就穿過去
      const D = this.lookaheadDistance(me);
      const margin = me._patient ? 0 : BODY_MARGIN;
      const stopBack = me._patient ? 2 : YIELD_STOP_BACK;
      let best = null;

      for (const other of vs) {
        if (me === other || me.laneId === other.laneId) continue;
        if (!this.laneConflicts.has(`${me.laneId}|${other.laneId}`)) continue;
        const ddx = me.x - other.x;
        const ddy = me.y - other.y;
        if (ddx * ddx + ddy * ddy > 420 * 420) continue;

        if (me._stage === 'before') {
          // 進路口前：只確認越過停止線後的一小段路徑，不要求整段暢通。
          // 擋路者＝任何車目前的位置，以及路口內車輛未來數秒的路徑。
          const halfL = me.length * 0.5;
          const lookD = me.gate.sIn - (me.s + halfL) + GATE_LOOK;
          // 路口內的車、以及比我早抵達停止線附近（即將進入）的車，都視為已「占位」：避開它們未來的路徑
          const claims =
            other._stage === 'inside' ||
            (other._stage === 'before' && other._key < me._key && other.gate.sIn - (other.s + other.length * 0.5) <= GATE_CLAIM);
          const poses = claims && !me._patient ? this.getSwath(other) : other._now;
          if (this.firstForwardHit(me, lookD, poses, other.type, margin) !== null) {
            const gateStop = me.gate.sIn - halfL - GATE_STOP_GAP;
            if (best === null || gateStop < best) best = gateStop;
          }
          continue;
        }

        let hit = this.firstForwardHit(me, D, other._now, other.type, margin);
        if (hit !== null && me._key < other._key) {
          const back = this.firstForwardHit(
            other,
            this.lookaheadDistance(other),
            me._now,
            me.type,
            other._patient ? 0 : BODY_MARGIN,
          );
          if (back !== null) hit = null; // 互相擋住：優先權高者先行
        }
        // 已經貼在一起（實際重疊）：優先權低者原地停住，等對方離開
        if (hit === null && me._key > other._key && bodiesOverlap(me._now[0], me.type, other._now[0], other.type, 0)) {
          hit = 0;
        }
        if (hit !== null) {
          const limit = me.s + hit - stopBack;
          if (best === null || limit < best) best = limit;
        }
      }
      me.yieldLimit = best;
    }
  }

  /** 煞停所需的前瞻距離 */
  lookaheadDistance(v) {
    const vNext = Math.min(v.maxSpeed, v.speed + VEHICLE_ACCEL * 0.4);
    return (vNext * vNext) / (2 * YIELD_DECEL) + 36;
  }

  /** 車輛未來 YIELD_HORIZON 秒內會經過的位置（含目前位置） */
  getSwath(o) {
    if (o._swath) return o._swath;
    const reach = travelDistance(o.speed, o.maxSpeed, YIELD_HORIZON, o.held);
    const poses = [o._now[0]];
    for (let d = YIELD_POSE_STEP; d <= reach; d += YIELD_POSE_STEP) {
      const s = o.s + d;
      if (s >= o.path.totalLength) break;
      poses.push(samplePose(o.path, s));
    }
    o._swath = poses;
    return poses;
  }

  /**
   * 沿 me 的前方路徑（0..D）尋找第一個會與 poses 重疊的位移；
   * 回傳 0 代表已貼近安全距離內（需立即停住）；目前車身已實際重疊（已糾纏）或前方無衝突則回傳 null。
   */
  firstForwardHit(me, D, poses, oType, margin = BODY_MARGIN) {
    const meType = me.type;
    for (let d = 0; d <= D; d += YIELD_POSE_STEP) {
      const s = me.s + d;
      if (s >= me.path.totalLength) return null;
      const pose = d === 0 ? me._now[0] : samplePose(me.path, s);
      for (const p of poses) {
        if (bodiesOverlap(pose, meType, p, oType, margin)) {
          if (d > 0) return d;
          return bodiesOverlap(pose, meType, p, oType, 0) ? null : 0;
        }
      }
    }
    return null;
  }

  /**
   * 回傳車輛沿路徑「必須停下的弧長位置」；若前方路徑不會碰到待轉格內的狗狗則回傳 null。
   * 已經開進狗狗安全圈的車輛視為來不及停，照常通過。
   */
  getBoxStopLimit(v, boxDogs) {
    if (!boxDogs || boxDogs.length === 0) return null;
    const halfL = v.length * 0.5;
    const reach = DOG_RADIUS + v.width * 0.5 + 3;
    const reachSq = reach * reach;
    const startS = v.s + halfL;
    const endS = Math.min(v.path.totalLength, startS + 160);
    let best = null;

    for (const dog of boxDogs) {
      const near = (s) => {
        const p = samplePose(v.path, s);
        const dx = p.x - dog.x;
        const dy = p.y - dog.y;
        return dx * dx + dy * dy < reachSq;
      };
      if (near(startS)) continue;
      for (let s = startS + 2; s <= endS; s += 2) {
        if (near(s)) {
          const limit = s - halfL - VEHICLE_BOX_STOP_GAP;
          if (best === null || limit < best) best = limit;
          break;
        }
      }
    }
    return best;
  }

  isPhaseInGapWindow(phase, config) {
    const cycle = config.waveCycle;
    const t = this.waveTimer % cycle;
    if (phase === 'A') {
      return t < config.gapDuration;
    }
    // Phase B 錯開半個週期
    const offsetT = (this.waveTimer + cycle * 0.5) % cycle;
    return offsetT < config.gapDuration;
  }

  trySpawnVehicle(config) {
    // 篩選不在放行空檔且起點有足夠安全空間的車道
    const candidates = this.laneSpecs.filter((spec) => {
      if (this.isPhaseInGapWindow(spec.phase, config)) return false;
      return this.hasSpawnClearance(spec);
    });

    if (candidates.length === 0) return false;
    const picked = this.pickWeightedLane(candidates, config.laneWeights);
    const vehicle = this.createVehicle(picked, config);

    // 再次確認以車種長度為基準的起點間距
    if (!this.hasSpawnClearance(picked, vehicle.length)) return false;

    this.vehicles.push(vehicle);
    return true;
  }

  pickWeightedLane(candidates, laneWeights) {
    if (!laneWeights) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
    const weightFor = (laneIdx) => {
      if (laneIdx === 0) return laneWeights.left ?? 1;
      if (laneIdx === 1) return laneWeights.straight ?? 1;
      return laneWeights.right ?? 1;
    };
    const total = candidates.reduce((acc, spec) => acc + weightFor(spec.lane), 0);
    let r = Math.random() * total;
    for (const spec of candidates) {
      r -= weightFor(spec.lane);
      if (r <= 0) return spec;
    }
    return candidates[candidates.length - 1];
  }

  hasSpawnClearance(spec, incomingLength = 60) {
    const minDist = incomingLength * 0.5 + 26;
    for (const v of this.vehicles) {
      if (v.laneId === spec.id && v.s < minDist + v.length * 0.5) {
        return false;
      }
    }
    return true;
  }

  createVehicle(spec, config) {
    const type = this.pickVehicleType(config.weights);
    const specData = VEHICLE_TYPES[type];
    const [minSpd, maxSpd] = specData.speedRange;
    const speedMult = config.speedMultiplier ?? 1.0;
    const maxSpeed = (minSpd + Math.random() * (maxSpd - minSpd)) * speedMult;
    const pose = samplePose(spec.path, 0);

    return {
      id: this.nextId++,
      laneId: spec.id,
      type,
      label: specData.label,
      width: specData.width,
      length: specData.length,
      boundingRadius: Math.hypot(specData.length * 0.5, specData.width * 0.5),
      colorIndex: Math.floor(Math.random() * 6),
      path: spec.path,
      gate: spec.gate,
      s: 0,
      speed: maxSpeed,
      maxSpeed,
      isBraking: false,
      held: false,
      yieldLimit: null,
      blockWait: 0,
      blockedByDog: false,
      waitTime: 0,
      nextHonkAt: HONK_FIRST_WAIT,
      honkTimer: 0,
      x: pose.x,
      y: pose.y,
      heading: pose.heading,
    };
  }

  pickVehicleType(weights) {
    const r = Math.random();
    if (r < weights.moto) return 'moto';
    if (r < weights.moto + weights.car) return 'car';
    return 'truck';
  }
}
