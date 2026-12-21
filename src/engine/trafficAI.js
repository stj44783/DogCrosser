import {
  BOX_BOTTOM,
  BOX_LEFT,
  BOX_RIGHT,
  BOX_TOP,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  LANE_CENTERS,
  SAFE_FOLLOW_GAP,
  TRAFFIC_SPAWN_MARGIN,
  VEHICLE_TYPES,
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

/**
 * 交通 AI 與波次生成控制器
 */
export class TrafficAI {
  constructor() {
    this.laneSpecs = createAllLaneSpecs();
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

  update(dt, config) {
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
      s: 0,
      speed: maxSpeed,
      maxSpeed,
      isBraking: false,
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
