import {
  DOG_STARTLE_DURATION,
  BOX_BOTTOM,
  BOX_LEFT,
  BOX_RIGHT,
  BOX_TOP,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CX,
  CY,
  DOG_QUEUE_SLOTS,
  LANE_CENTERS,
  LANE_WIDTH,
  SAFE_ZONE_X,
  STOP_EAST,
  STOP_NORTH,
  STOP_SOUTH,
  STOP_WEST,
  WAITING_BOX_RECT,
  WAITING_BOX_SLOTS,
} from '../config/constants.js';
import { PALETTE } from '../config/palette.js';
import { drawPixelText, getDogSprite, getVehicleSprite, quantizeDir8 } from './sprites.js';

/**
 * 360×640 高精細點陣 2D 渲染器
 * - 嚴格使用 21 色 PALETTE
 * - 降低柏油路面、人行道與斑馬線對比度（背景降噪），凸顯 18×18 狗狗與 8 方向車輛
 * - 整數座標吸附（Math.round），零非 90° 旋轉、零模糊抗鋸齒
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.staticRoadLayer = this.buildStaticRoadLayer();
  }

  buildStaticRoadLayer() {
    const off = document.createElement('canvas');
    off.width = CANVAS_WIDTH;
    off.height = CANVAS_HEIGHT;
    const ctx = off.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // 1. 人行道底色（低對比度沉穩石磚，避免搶走路口視覺焦點）
    ctx.fillStyle = PALETTE.stoneMid;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.fillStyle = PALETTE.asphaltMid;
    for (let y = 0; y < CANVAS_HEIGHT; y += 24) {
      for (let x = 0; x < CANVAS_WIDTH; x += 24) {
        if ((x < BOX_LEFT || x >= BOX_RIGHT) && (y < BOX_TOP || y >= BOX_BOTTOM)) {
          ctx.fillRect(x, y, 23, 1);
          ctx.fillRect(x, y, 1, 23);
        }
      }
    }

    // 街廓屋頂（低調結構塊，保留 1px ink 外框與低對比高光）
    const drawCornerBuilding = (x, y, w, h, roof, hi, shadow) => {
      if (w <= 16 || h <= 16) return;
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = roof;
      ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
      ctx.fillStyle = hi;
      ctx.fillRect(x + 1, y + 1, w - 3, 1);
      ctx.fillRect(x + 1, y + 1, 1, h - 3);
      ctx.fillStyle = shadow;
      ctx.fillRect(x + 10, y + 10, Math.max(10, w - 24), 10);
    };
    drawCornerBuilding(8, 8, BOX_LEFT - 24, BOX_TOP - 28, PALETTE.asphaltMid, PALETTE.stoneMid, PALETTE.asphaltDark);
    drawCornerBuilding(BOX_RIGHT + 18, 8, CANVAS_WIDTH - BOX_RIGHT - 26, BOX_TOP - 28, PALETTE.asphaltMid, PALETTE.stoneMid, PALETTE.asphaltDark);
    drawCornerBuilding(8, BOX_BOTTOM + 18, BOX_LEFT - 24, CANVAS_HEIGHT - BOX_BOTTOM - 28, PALETTE.asphaltMid, PALETTE.stoneMid, PALETTE.asphaltDark);
    drawCornerBuilding(BOX_RIGHT + 24, BOX_BOTTOM + 18, CANVAS_WIDTH - BOX_RIGHT - 32, CANVAS_HEIGHT - BOX_BOTTOM - 28, PALETTE.asphaltMid, PALETTE.stoneMid, PALETTE.asphaltDark);

    // 點陣路樹（保留 1px ink 外框）
    const trees = [
      [58, 34], [24, 152],
      [334, 34], [334, 112],
      [24, 434], [58, 608],
      [334, 438], [334, 578],
    ];
    for (const [tx, ty] of trees) {
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(tx - 6, ty - 6, 12, 12);
      ctx.fillStyle = PALETTE.greenShadow;
      ctx.fillRect(tx - 5, ty - 5, 10, 10);
      ctx.fillStyle = PALETTE.safeGreen;
      ctx.fillRect(tx - 5, ty - 5, 8, 8);
      ctx.fillStyle = PALETTE.mintLight;
      ctx.fillRect(tx - 3, ty - 3, 3, 3);
    }

    // 2. 柏油道路主體（純淨低噪路面，取消全域斑點雜訊以突出角色與車輛）
    ctx.fillStyle = PALETTE.asphaltMid;
    ctx.fillRect(BOX_LEFT, 0, BOX_RIGHT - BOX_LEFT, CANVAS_HEIGHT);
    ctx.fillRect(0, BOX_TOP, CANVAS_WIDTH, BOX_BOTTOM - BOX_TOP);

    // 南向排隊路緣加寬區
    ctx.fillRect(BOX_RIGHT, BOX_BOTTOM, 16, CANVAS_HEIGHT - BOX_BOTTOM);

    // 僅沿路緣內側加上 2px 低調瀝青暗帶（提供層次而不干擾路口中央視線）
    ctx.fillStyle = PALETTE.asphaltDark;
    ctx.fillRect(BOX_LEFT, 0, 2, BOX_TOP);
    ctx.fillRect(BOX_RIGHT - 2, 0, 2, BOX_TOP);
    ctx.fillRect(BOX_LEFT, BOX_BOTTOM, 2, CANVAS_HEIGHT - BOX_BOTTOM);
    ctx.fillRect(0, BOX_TOP, BOX_LEFT, 2);
    ctx.fillRect(BOX_RIGHT, BOX_TOP, CANVAS_WIDTH - BOX_RIGHT, 2);
    ctx.fillRect(0, BOX_BOTTOM - 2, BOX_LEFT, 2);
    ctx.fillRect(BOX_RIGHT, BOX_BOTTOM - 2, CANVAS_WIDTH - BOX_RIGHT, 2);

    // 道路邊緣 1px ink 路緣界線
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(BOX_LEFT - 1, 0, 1, BOX_TOP);
    ctx.fillRect(BOX_RIGHT, 0, 1, BOX_TOP);
    ctx.fillRect(BOX_LEFT - 1, BOX_BOTTOM, 1, CANVAS_HEIGHT - BOX_BOTTOM);
    ctx.fillRect(BOX_RIGHT + 16, BOX_BOTTOM, 1, CANVAS_HEIGHT - BOX_BOTTOM);
    ctx.fillRect(0, BOX_TOP - 1, BOX_LEFT, 1);
    ctx.fillRect(BOX_RIGHT, BOX_TOP - 1, CANVAS_WIDTH - BOX_RIGHT, 1);
    ctx.fillRect(0, BOX_BOTTOM, BOX_LEFT, 1);
    ctx.fillRect(BOX_RIGHT + 16, BOX_BOTTOM, CANVAS_WIDTH - BOX_RIGHT - 16, 1);

    // 3. 中央雙黃線（amberDark 襯底降對比度，保持辨識而不刺眼）
    ctx.fillStyle = PALETTE.signalGold;
    ctx.fillRect(CX - 2, 0, 1, STOP_NORTH);
    ctx.fillRect(CX + 1, 0, 1, STOP_NORTH);
    ctx.fillRect(CX - 2, STOP_SOUTH, 1, CANVAS_HEIGHT - STOP_SOUTH);
    ctx.fillRect(CX + 1, STOP_SOUTH, 1, CANVAS_HEIGHT - STOP_SOUTH);
    ctx.fillRect(0, CY - 2, STOP_WEST, 1);
    ctx.fillRect(0, CY + 1, STOP_WEST, 1);
    ctx.fillRect(STOP_EAST, CY - 2, CANVAS_WIDTH - STOP_EAST, 1);
    ctx.fillRect(STOP_EAST, CY + 1, CANVAS_WIDTH - STOP_EAST, 1);

    // 4. 車道分隔虛線（使用低對比 stoneMid 降噪）
    ctx.fillStyle = PALETTE.stoneMid;
    const drawDashedV = (x, y1, y2) => {
      for (let y = y1; y < y2; y += 16) {
        ctx.fillRect(x, y, 1, Math.min(7, y2 - y));
      }
    };
    const drawDashedH = (y, x1, x2) => {
      for (let x = x1; x < x2; x += 16) {
        ctx.fillRect(x, y, Math.min(7, x2 - x), 1);
      }
    };

    const vDivs = [
      CX - 3 - LANE_WIDTH,
      CX - 3 - LANE_WIDTH * 2,
      CX + 3 + LANE_WIDTH,
      CX + 3 + LANE_WIDTH * 2,
    ];
    for (const x of vDivs) {
      drawDashedV(x, 6, STOP_NORTH - 6);
      drawDashedV(x, STOP_SOUTH + 6, CANVAS_HEIGHT - 6);
    }

    const hDivs = [
      CY - 3 - LANE_WIDTH,
      CY - 3 - LANE_WIDTH * 2,
      CY + 3 + LANE_WIDTH,
      CY + 3 + LANE_WIDTH * 2,
    ];
    for (const y of hDivs) {
      drawDashedH(y, 6, STOP_WEST - 6);
      drawDashedH(y, STOP_EAST + 6, CANVAS_WIDTH - 6);
    }

    // 5. 斑馬線（降噪：使用柔和 chalkLight 取代高反差純白，加寬間距不搶主角焦點）
    ctx.fillStyle = PALETTE.chalkLight;
    for (let x = BOX_LEFT + 8; x <= BOX_RIGHT - 14; x += 14) {
      ctx.fillRect(x, BOX_TOP - 14, 6, 10);
      ctx.fillRect(x, BOX_BOTTOM + 4, 6, 10);
    }
    for (let y = BOX_TOP + 8; y <= BOX_BOTTOM - 14; y += 14) {
      ctx.fillRect(BOX_LEFT - 14, y, 10, 6);
      ctx.fillRect(BOX_RIGHT + 4, y, 10, 6);
    }

    // 6. 停止線（chalkLight 2px 實線）
    ctx.fillStyle = PALETTE.chalkLight;
    ctx.fillRect(CX + 3, STOP_SOUTH, BOX_RIGHT - CX - 3, 2);
    ctx.fillRect(BOX_LEFT, STOP_NORTH - 2, CX - BOX_LEFT - 3, 2);
    ctx.fillRect(STOP_WEST - 2, CY + 3, 2, BOX_BOTTOM - CY - 3);
    ctx.fillRect(STOP_EAST, BOX_TOP, 2, CY - BOX_TOP - 3);

    // 7. 路面方向箭頭標線（低對比 stoneMid，不搶視線）
    this.drawLaneArrows(ctx);

    // 8. 狗狗排隊區（南向右側機慢車停等區）
    ctx.fillStyle = PALETTE.blueShadow;
    ctx.fillRect(277, 420, 23, 104);
    ctx.fillStyle = PALETTE.skyLight;
    ctx.fillRect(277, 420, 23, 1);
    ctx.fillRect(277, 523, 23, 1);
    ctx.fillRect(277, 420, 1, 104);
    ctx.fillRect(299, 420, 1, 104);
    ctx.fillStyle = PALETTE.stoneMid;
    for (const slot of DOG_QUEUE_SLOTS) {
      ctx.fillRect(slot.x - 2, slot.y - 2, 4, 4);
    }

    // 9. 台灣標準四向【待轉區】框線
    const drawOutlineRect = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, 1);
      ctx.fillRect(x, y + h - 1, w, 1);
      ctx.fillRect(x, y, 1, h);
      ctx.fillRect(x + w - 1, y, 1, h);
    };
    // 其餘三側淡化待轉框（stoneMid）
    drawOutlineRect(82, 189, 88, 22, PALETTE.stoneMid);
    drawOutlineRect(79, 297, 22, 88, PALETTE.stoneMid);
    drawOutlineRect(190, 369, 88, 22, PALETTE.stoneMid);

    // 右側玩家使用待轉格（高亮 paperWhite 框線）
    const wb = WAITING_BOX_RECT;
    ctx.fillStyle = PALETTE.blueShadow;
    ctx.fillRect(wb.x, wb.y, wb.w, wb.h);
    drawOutlineRect(wb.x, wb.y, wb.w, wb.h, PALETTE.paperWhite);
    ctx.fillStyle = PALETTE.skyLight;
    for (const slot of WAITING_BOX_SLOTS) {
      ctx.fillRect(slot.x - 1, slot.y - 1, 2, 2);
    }
    // 朝西出發箭頭
    ctx.fillStyle = PALETTE.signalGold;
    ctx.fillRect(wb.x - 9, wb.y + 42, 6, 4);
    ctx.fillRect(wb.x - 12, wb.y + 40, 3, 8);
    ctx.fillRect(wb.x - 15, wb.y + 42, 3, 4);

    // 路旁「待轉區」藍色點陣招牌
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(292, 162, 41, 15);
    ctx.fillStyle = PALETTE.signBlue;
    ctx.fillRect(293, 163, 39, 13);
    drawOutlineRect(293, 163, 39, 13, PALETTE.paperWhite);
    drawPixelText(ctx, '待轉區', 296, 165, PALETTE.sunCream, 2);

    // 南向停止線旁「機慢車兩段左轉」藍圓點陣標誌
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(303, 410, 12, 12);
    ctx.fillStyle = PALETTE.signBlue;
    ctx.fillRect(304, 411, 10, 10);
    ctx.fillStyle = PALETTE.paperWhite;
    ctx.fillRect(310, 413, 2, 6);
    ctx.fillRect(306, 413, 4, 2);

    // 10. 西向【安全區】標示
    ctx.fillStyle = PALETTE.greenShadow;
    ctx.fillRect(10, 189, SAFE_ZONE_X - 10, 30);
    drawOutlineRect(10, 189, SAFE_ZONE_X - 10, 30, PALETTE.mintLight);
    drawPixelText(ctx, '安全區', 15, 200, PALETTE.paperWhite, 2);

    return off;
  }

  drawLaneArrows(ctx) {
    ctx.fillStyle = PALETTE.stoneMid;
    const stampArrow = (cx, cy, dir, turn) => {
      const x = Math.round(cx);
      const y = Math.round(cy);
      if (dir === 'N') {
        ctx.fillRect(x - 1, y - 5, 2, 10);
        if (turn === 0) {
          ctx.fillRect(x - 3, y - 3, 6, 2);
        } else if (turn < 0) {
          ctx.fillRect(x - 5, y - 5, 4, 2);
          ctx.fillRect(x - 5, y - 5, 2, 4);
        } else {
          ctx.fillRect(x + 1, y - 5, 4, 2);
          ctx.fillRect(x + 3, y - 5, 2, 4);
        }
      } else if (dir === 'S') {
        ctx.fillRect(x - 1, y - 5, 2, 10);
        if (turn === 0) {
          ctx.fillRect(x - 3, y + 1, 6, 2);
        } else if (turn < 0) {
          ctx.fillRect(x + 1, y + 3, 4, 2);
          ctx.fillRect(x + 3, y + 1, 2, 4);
        } else {
          ctx.fillRect(x - 5, y + 3, 4, 2);
          ctx.fillRect(x - 5, y + 1, 2, 4);
        }
      } else if (dir === 'E') {
        ctx.fillRect(x - 5, y - 1, 10, 2);
        if (turn === 0) {
          ctx.fillRect(x + 1, y - 3, 2, 6);
        } else if (turn < 0) {
          ctx.fillRect(x + 3, y - 5, 2, 4);
          ctx.fillRect(x + 1, y - 5, 4, 2);
        } else {
          ctx.fillRect(x + 3, y + 1, 2, 4);
          ctx.fillRect(x + 1, y + 3, 4, 2);
        }
      } else {
        ctx.fillRect(x - 5, y - 1, 10, 2);
        if (turn === 0) {
          ctx.fillRect(x - 3, y - 3, 2, 6);
        } else if (turn < 0) {
          ctx.fillRect(x - 5, y + 1, 2, 4);
          ctx.fillRect(x - 5, y + 3, 4, 2);
        } else {
          ctx.fillRect(x - 5, y - 5, 2, 4);
          ctx.fillRect(x - 5, y - 5, 4, 2);
        }
      }
    };

    stampArrow(LANE_CENTERS.N[0], STOP_SOUTH + 24, 'N', -1);
    stampArrow(LANE_CENTERS.N[1], STOP_SOUTH + 24, 'N', 0);
    stampArrow(LANE_CENTERS.N[2], STOP_SOUTH + 24, 'N', 1);

    stampArrow(LANE_CENTERS.S[0], STOP_NORTH - 24, 'S', -1);
    stampArrow(LANE_CENTERS.S[1], STOP_NORTH - 24, 'S', 0);
    stampArrow(LANE_CENTERS.S[2], STOP_NORTH - 24, 'S', 1);

    stampArrow(STOP_WEST - 24, LANE_CENTERS.E[0], 'E', -1);
    stampArrow(STOP_WEST - 24, LANE_CENTERS.E[1], 'E', 0);
    stampArrow(STOP_WEST - 24, LANE_CENTERS.E[2], 'E', 1);

    stampArrow(STOP_EAST + 24, LANE_CENTERS.W[0], 'W', -1);
    stampArrow(STOP_EAST + 24, LANE_CENTERS.W[1], 'W', 0);
    stampArrow(STOP_EAST + 24, LANE_CENTERS.W[2], 'W', 1);
  }

  render({ time, vehicles, dogs, particles, shakeTimer, crashPoint }) {
    const ctx = this.ctx;
    ctx.save();

    if (shakeTimer > 0) {
      const mag = Math.ceil(shakeTimer * 16);
      const dx = Math.round((Math.random() - 0.5) * mag);
      const dy = Math.round((Math.random() - 0.5) * mag);
      ctx.translate(dx, dy);
    }

    ctx.drawImage(this.staticRoadLayer, 0, 0);
    this.drawGuideDots(ctx, time);
    this.drawBrokenTrafficLights(ctx, time);

    for (const v of vehicles) {
      this.drawVehicle(ctx, v);
    }

    for (const d of dogs) {
      this.drawDog(ctx, d, time);
    }

    for (const p of particles) {
      this.drawParticle(ctx, p);
    }

    if (crashPoint) {
      const cx = Math.round(crashPoint.x);
      const cy = Math.round(crashPoint.y);
      const blink = Math.floor(time * 12) % 2 === 0;
      ctx.fillStyle = blink ? PALETTE.alertRed : PALETTE.sunCream;
      ctx.fillRect(cx - 10, cy - 10, 20, 2);
      ctx.fillRect(cx - 10, cy + 8, 20, 2);
      ctx.fillRect(cx - 10, cy - 10, 2, 20);
      ctx.fillRect(cx + 8, cy - 10, 2, 20);
    }

    ctx.restore();
  }

  drawGuideDots(ctx, time) {
    // 流動點陣引導點（使用 muted signalGold 2×2 像素點）
    const phase = (Math.floor(time * 16) % 10);
    ctx.fillStyle = PALETTE.amberDark;
    for (let y = 408; y >= 278; y -= 10) {
      ctx.fillRect(277, y - phase, 2, 2);
    }
    for (let x = 246; x >= 62; x -= 10) {
      ctx.fillRect(x - phase, 203, 2, 2);
    }
  }

  drawBrokenTrafficLights(ctx, time) {
    const poles = [
      { x: BOX_LEFT - 10, y: BOX_TOP - 10 },
      { x: BOX_RIGHT + 10, y: BOX_BOTTOM + 10 },
      { x: BOX_LEFT - 10, y: BOX_BOTTOM + 10 },
    ];
    const blinkA = Math.floor(time * 2.6) % 2 === 0;
    const glitch = Math.sin(time * 31) > 0.92;

    for (let i = 0; i < poles.length; i++) {
      const p = poles[i];
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
      const lit = i % 2 === 0 ? blinkA : !blinkA;
      ctx.fillStyle = lit && !glitch ? PALETTE.sunCream : PALETTE.amberDark;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }

  drawVehicle(ctx, v) {
    // 8 方向離散量化繪製 + 整數像素對齊（杜絕旋轉模糊）
    const dirIndex = quantizeDir8(v.heading);
    const sprite = getVehicleSprite(v.type, v.colorIndex, v.isBraking, dirIndex);
    const drawX = Math.round(v.x - sprite.width * 0.5);
    const drawY = Math.round(v.y - sprite.height * 0.5);
    ctx.drawImage(sprite, drawX, drawY);

    // 按喇叭：車頭前方閃現音波
    if (v.honkTimer > 0) {
      const reach = v.length * 0.5 + 3 + (v.honkTimer < 0.25 ? 4 : 0);
      const fx = Math.round(v.x + Math.cos(v.heading) * reach);
      const fy = Math.round(v.y + Math.sin(v.heading) * reach);
      const px = -Math.sin(v.heading);
      const py = Math.cos(v.heading);
      ctx.fillStyle = PALETTE.sunCream;
      for (const k of [-6, -3, 0, 3, 6]) {
        ctx.fillRect(Math.round(fx + px * k), Math.round(fy + py * k), 2, 2);
      }
    }
  }

  drawDog(ctx, d, time) {
    const isMoving =
      d.state === 'TO_SLOT' || d.state === 'TO_BOX' || d.state === 'TO_EXIT' || d.state === 'STARTLED';
    // 走路採 2 幀快步動畫，待命採緩慢 2 幀呼吸／搖尾動畫
    const frame = isMoving
      ? Math.floor(d.animTimer * 8) % 2
      : Math.floor(d.animTimer * 2.4) % 2;
    const sprite = getDogSprite(d.variant, frame);
    let dx = Math.round(d.x);
    let dy = Math.round(d.y);

    // 受驚動畫：前半段跳起（拋物線），全程左右高頻抖動，皆為整數像素位移
    if (d.state === 'STARTLED') {
      const t = Math.min(1, d.startleTimer / DOG_STARTLE_DURATION);
      const jumpPhase = 0.5;
      if (t < jumpPhase) {
        const u = t / jumpPhase;
        dy -= Math.round(4 * u * (1 - u) * 10);
      }
      const amp = t < jumpPhase ? 1 : 2;
      dx += (Math.floor(d.startleTimer * 40) % 2 === 0 ? -amp : amp);
    }

    // 待轉格內安全保護框
    if (d.state === 'IN_BOX') {
      ctx.fillStyle = PALETTE.skyLight;
      ctx.fillRect(dx - 8, dy - 10, 16, 1);
      ctx.fillRect(dx - 8, dy + 9, 16, 1);
    }

    // 待命第一順位指示框與跳動箭頭
    if (d.isNextQueued || d.isNextInBox) {
      const bob = Math.round(Math.sin(time * 8) * 1.5);
      const frameColor = d.isNextQueued ? PALETTE.skyLight : PALETTE.mintLight;
      ctx.fillStyle = frameColor;
      ctx.fillRect(dx - 11, dy - 11, 22, 1);
      ctx.fillRect(dx - 11, dy + 10, 22, 1);
      ctx.fillRect(dx - 11, dy - 11, 1, 22);
      ctx.fillRect(dx + 10, dy - 11, 1, 22);

      ctx.fillStyle = PALETTE.sunCream;
      ctx.fillRect(dx - 4, dy - 16 + bob, 8, 2);
      ctx.fillRect(dx - 2, dy - 14 + bob, 4, 2);
      ctx.fillRect(dx - 1, dy - 12 + bob, 2, 1);
    }

    const faceLeft =
      d.state === 'IN_BOX' ||
      d.state === 'STARTLED' ||
      d.state === 'TO_EXIT' ||
      d.state === 'TO_BOX' ||
      Math.cos(d.heading) < -0.1;

    ctx.save();
    ctx.translate(dx, dy);
    if (faceLeft) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(sprite, -9, -9);
    ctx.restore();
  }

  drawParticle(ctx, p) {
    if (p.text) {
      drawPixelText(ctx, p.text, p.x - 6, p.y - 3, p.color, 2);
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
  }
}
