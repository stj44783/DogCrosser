import { DOG_RADIUS } from '../config/constants.js';

/**
 * 旋轉矩形（OBB）與圓形／OBB 之碰撞檢測模組
 */

/**
 * 圓形（狗狗）與旋轉矩形（車輛 OBB）精準碰撞檢測
 */
export function checkDogVehicleCollision(dog, vehicle) {
  const dx = dog.x - vehicle.x;
  const dy = dog.y - vehicle.y;

  // 快速半徑粗篩（Broad-phase）
  const maxReach = vehicle.boundingRadius + DOG_RADIUS;
  if (dx * dx + dy * dy > maxReach * maxReach) {
    return false;
  }

  // 將圓心轉換至車輛局部座標系
  const cos = Math.cos(-vehicle.heading);
  const sin = Math.sin(-vehicle.heading);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;

  const halfL = vehicle.length * 0.5;
  const halfW = vehicle.width * 0.5;

  const clampedX = Math.max(-halfL, Math.min(halfL, localX));
  const clampedY = Math.max(-halfW, Math.min(halfW, localY));

  const distX = localX - clampedX;
  const distY = localY - clampedY;

  return distX * distX + distY * distY <= DOG_RADIUS * DOG_RADIUS;
}

/**
 * 分離軸定理（SAT）檢查兩個旋轉矩形（OBB）是否重疊
 */
export function checkObbOverlap(a, b) {
  const axes = [
    { x: Math.cos(a.heading), y: Math.sin(a.heading) },
    { x: -Math.sin(a.heading), y: Math.cos(a.heading) },
    { x: Math.cos(b.heading), y: Math.sin(b.heading) },
    { x: -Math.sin(b.heading), y: Math.cos(b.heading) },
  ];

  const cornersA = getObbCorners(a);
  const cornersB = getObbCorners(b);

  for (const axis of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    for (const p of cornersA) {
      const proj = p.x * axis.x + p.y * axis.y;
      if (proj < minA) minA = proj;
      if (proj > maxA) maxA = proj;
    }

    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of cornersB) {
      const proj = p.x * axis.x + p.y * axis.y;
      if (proj < minB) minB = proj;
      if (proj > maxB) maxB = proj;
    }

    if (maxA < minB || maxB < minA) {
      return false;
    }
  }
  return true;
}

function getObbCorners(obb) {
  const cos = Math.cos(obb.heading);
  const sin = Math.sin(obb.heading);
  const hl = obb.length * 0.5;
  const hw = obb.width * 0.5;

  return [
    { x: obb.x + hl * cos - hw * sin, y: obb.y + hl * sin + hw * cos },
    { x: obb.x - hl * cos - hw * sin, y: obb.y - hl * sin + hw * cos },
    { x: obb.x - hl * cos + hw * sin, y: obb.y - hl * sin - hw * cos },
    { x: obb.x + hl * cos + hw * sin, y: obb.y + hl * sin - hw * cos },
  ];
}
