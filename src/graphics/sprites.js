import { PALETTE } from '../config/palette.js';

/**
 * 360×640 高精細統一像素圖塊系統（嚴格限定 21 色 PALETTE，零抗鋸齒模糊）
 * - 狗狗：18×18 側面像素（尖耳、口鼻、項圈、捲尾、四腿、1px 深色外框、腳底陰影、2 幀走路動畫）
 * - 車輛：機車 24×14、汽車 38×22、大貨車 60×28（含騎士安全帽、擋風玻璃、頭尾燈、車頭貨斗）
 * - 方向：預先產生 8 方向離散像素幀（正交 90° 無損翻轉 + 45° 整數網格取樣修復外框）
 */

const spriteCache = new Map();

function createOffscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { canvas: c, ctx };
}

function drawMatrix(ctx, matrix, palette, offsetX = 0, offsetY = 0) {
  for (let y = 0; y < matrix.length; y++) {
    const row = matrix[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(offsetX + x, offsetY + y, 1, 1);
    }
  }
}

// =========================================================
// 1. 狗狗 18×18 點陣精靈圖（2 幀走路／待命動畫 + 腳底陰影）
// =========================================================
const DOG_PALETTES = [
  // 柴犬（橘毛＋奶油腹＋紅項圈）
  { S: PALETTE.furShadow, K: PALETTE.ink, B: PALETTE.shibaOrange, H: PALETTE.tanLight, L: PALETTE.bellyCream, E: PALETTE.ink, W: PALETTE.paperWhite, C: PALETTE.alertRed, G: PALETTE.asphaltDark },
  // 黑柴（深灰黑＋杏眉腹＋藍項圈）
  { S: PALETTE.ink, K: PALETTE.ink, B: PALETTE.asphaltDark, H: PALETTE.stoneMid, L: PALETTE.tanLight, E: PALETTE.ink, W: PALETTE.paperWhite, C: PALETTE.signBlue, G: PALETTE.ink },
  // 柯基（暖褐＋白圍巾腹＋綠項圈）
  { S: PALETTE.furShadow, K: PALETTE.ink, B: PALETTE.shibaOrange, H: PALETTE.tanLight, L: PALETTE.paperWhite, E: PALETTE.ink, W: PALETTE.paperWhite, C: PALETTE.safeGreen, G: PALETTE.asphaltDark },
  // 奶油柴（淺杏＋米白＋金項圈）
  { S: PALETTE.furShadow, K: PALETTE.ink, B: PALETTE.tanLight, H: PALETTE.sunCream, L: PALETTE.bellyCream, E: PALETTE.ink, W: PALETTE.paperWhite, C: PALETTE.signalGold, G: PALETTE.asphaltDark },
];

// 預設面向右方 (+X)：18×18 純側面剪影——尖耳、突出口鼻與黑鼻頭、項圈、捲尾、四條腿，外圍 1px 深色外框，腳底帶陰影(G)
const DOG_18_FRAME_0 = [
  '..................',
  '..........K...K...',
  '.........KSK.KSK..',
  '.........KBHHBBK..',
  '.KK......KBBBEBBK.',
  'KSBK.....KBBBBBBBK',
  'KBSK.....KBLLLLLNK',
  'KBBK.....KBBLLLLLK',
  '.KBK.KKKKCCCCCCK..',
  '.KBBBBBBBBBBBBBK..',
  '.KBBBBBBBBBBBBBK..',
  '..KBBBBLLLLLLBBK..',
  '..KBBBBLLLLLLBBK..',
  '..KBK.KBK.KBK.KBK.',
  '..KLK.KLK.KLK.KLK.',
  '..KKK.KKK.KKK.KKK.',
  '..GGG.GGG.GGG.GGG.',
  '..................',
];

const DOG_18_FRAME_1 = [
  '..................',
  '..........K...K...',
  '.........KSK.KSK..',
  '.........KBHHBBK..',
  '.KK......KBBBEBBK.',
  'KSBK.....KBBBBBBBK',
  'KBSK.....KBLLLLLNK',
  'KBBK.....KBBLLLLLK',
  '.KBK.KKKKCCCCCCK..',
  '.KBBBBBBBBBBBBBK..',
  '.KBBBBBBBBBBBBBK..',
  '..KBBBBLLLLLLBBK..',
  '..KBBBBLLLLLLBBK..',
  '.KBK..KBK..KBK.KBK',
  '.KLK..KLK..KLK.KLK',
  '.KKK..KKK..KKK.KKK',
  '.GGG..GGG..GGG.GGG',
  '..................',
];

export function getDogSprite(variantIndex, frameIndex) {
  const v = variantIndex % DOG_PALETTES.length;
  const f = frameIndex % 2;
  const key = `dog18_${v}_${f}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const { canvas, ctx } = createOffscreen(18, 18);
  const matrices = [DOG_18_FRAME_0, DOG_18_FRAME_1];
  drawMatrix(ctx, matrices[f], DOG_PALETTES[v]);
  spriteCache.set(key, canvas);
  return canvas;
}

// =========================================================
// 2. 車輛點陣系統（機車 24×14、汽車 38×22、大貨車 60×28）
// =========================================================
const CAR_SCHEMES = [
  { body: PALETTE.alertRed, light: PALETTE.tanLight, dark: PALETTE.redShadow },
  { body: PALETTE.signBlue, light: PALETTE.skyLight, dark: PALETTE.blueShadow },
  { body: PALETTE.signalGold, light: PALETTE.sunCream, dark: PALETTE.amberDark },
  { body: PALETTE.safeGreen, light: PALETTE.mintLight, dark: PALETTE.greenShadow },
  { body: PALETTE.chalkLight, light: PALETTE.paperWhite, dark: PALETTE.stoneMid },
];

const MOTO_SCHEMES = [
  { body: PALETTE.signBlue, helmet: PALETTE.paperWhite, jacket: PALETTE.asphaltDark },
  { body: PALETTE.alertRed, helmet: PALETTE.sunCream, jacket: PALETTE.asphaltDark },
  { body: PALETTE.safeGreen, helmet: PALETTE.paperWhite, jacket: PALETTE.asphaltMid },
  { body: PALETTE.signalGold, helmet: PALETTE.skyLight, jacket: PALETTE.asphaltDark },
];

const TRUCK_SCHEMES = [
  { cab: PALETTE.paperWhite, cargo: PALETTE.signBlue, stripe: PALETTE.skyLight, dark: PALETTE.blueShadow },
  { cab: PALETTE.sunCream, cargo: PALETTE.alertRed, stripe: PALETTE.bellyCream, dark: PALETTE.redShadow },
  { cab: PALETTE.chalkLight, cargo: PALETTE.safeGreen, stripe: PALETTE.mintLight, dark: PALETTE.greenShadow },
  { cab: PALETTE.chalkLight, cargo: PALETTE.stoneMid, stripe: PALETTE.paperWhite, dark: PALETTE.asphaltMid },
];

/**
 * 繪製 0°（面向右方 +X）之高精度車輛基底像素圖（純淨 1px 整數繪圖，無任何模糊）
 */
function buildBaseVehiclePixelGrid(type, colorIndex, isBraking) {
  const tail = isBraking ? PALETTE.alertRed : PALETTE.redShadow;
  const head = PALETTE.sunCream;
  const ink = PALETTE.ink;
  const glass = PALETTE.asphaltDark;
  const glint = PALETTE.skyLight;

  if (type === 'moto') {
    // 24 × 14（面向右方 +X）
    const w = 24;
    const h = 14;
    const grid = Array.from({ length: h }, () => Array(w).fill(null));
    const put = (x, y, c) => {
      if (x >= 0 && x < w && y >= 0 && y < h) grid[y][x] = c;
    };
    const rect = (x, y, rw, rh, c) => {
      for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) put(xx, yy, c);
    };

    const s = MOTO_SCHEMES[colorIndex % MOTO_SCHEMES.length];
    // 前後輪胎（露頭）
    rect(1, 5, 5, 4, ink);
    rect(18, 5, 5, 4, ink);
    rect(2, 6, 3, 2, PALETTE.asphaltMid);
    rect(19, 6, 3, 2, PALETTE.asphaltMid);

    // 機車車身主體外框 + 填色
    rect(3, 3, 17, 8, ink);
    rect(4, 4, 15, 6, s.body);
    rect(4, 4, 14, 1, PALETTE.chalkLight); // Selout 上緣高光

    // 把手與後照鏡（伸出上下兩側）
    rect(15, 1, 2, 12, ink);
    rect(15, 2, 1, 10, PALETTE.stoneMid);
    put(16, 1, PALETTE.chalkLight);
    put(16, 12, PALETTE.stoneMid);

    // 騎士身軀（外套）
    rect(6, 4, 7, 6, ink);
    rect(7, 5, 5, 4, s.jacket);

    // 騎士安全帽（圓潤點陣輪廓 + 護目鏡反光）
    rect(9, 3, 6, 8, ink);
    rect(10, 4, 4, 6, s.helmet);
    rect(10, 4, 3, 1, PALETTE.paperWhite);
    rect(13, 5, 1, 4, glint); // 面罩高光

    // 頭燈 & 尾燈
    rect(20, 5, 2, 4, head);
    put(21, 6, PALETTE.paperWhite);
    put(21, 7, PALETTE.paperWhite);
    rect(2, 5, 2, 4, tail);

    return { w, h, grid };
  }

  if (type === 'truck') {
    // 60 × 28（面向右方 +X：後方貨斗 + 連接軸 + 前方車頭）
    const w = 60;
    const h = 28;
    const grid = Array.from({ length: h }, () => Array(w).fill(null));
    const put = (x, y, c) => {
      if (x >= 0 && x < w && y >= 0 && y < h) grid[y][x] = c;
    };
    const rect = (x, y, rw, rh, c) => {
      for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) put(xx, yy, c);
    };

    const s = TRUCK_SCHEMES[colorIndex % TRUCK_SCHEMES.length];

    // 6 顆輪胎（突露車側 1px）
    rect(7, 0, 7, 2, ink);
    rect(17, 0, 7, 2, ink);
    rect(46, 0, 7, 2, ink);
    rect(7, 26, 7, 2, ink);
    rect(17, 26, 7, 2, ink);
    rect(46, 26, 7, 2, ink);

    // 貨斗外框與底色（x: 1..41, y: 2..25）
    rect(1, 2, 41, 24, ink);
    rect(2, 3, 39, 22, s.cargo);
    rect(2, 3, 39, 2, s.stripe); // 貨斗上緣高光
    rect(2, 23, 39, 2, s.dark);  // 貨斗下緣陰影
    // 貨櫃雙側條紋與直向壓紋
    rect(4, 7, 35, 2, s.stripe);
    rect(4, 19, 35, 2, s.stripe);
    for (let rx = 8; rx <= 36; rx += 7) {
      rect(rx, 5, 1, 18, s.dark);
    }
    // 貨櫃後門門縫與尾燈
    rect(2, 4, 2, 20, s.dark);
    rect(1, 4, 2, 4, tail);
    rect(1, 20, 2, 4, tail);

    // 車頭與貨斗連結軸
    rect(42, 7, 2, 14, ink);
    rect(42, 9, 2, 10, PALETTE.stoneMid);

    // 車頭外框與駕駛室（x: 43..58, y: 3..24）
    rect(43, 3, 16, 22, ink);
    rect(44, 4, 14, 20, s.cab);
    rect(44, 4, 13, 2, PALETTE.paperWhite); // 車頂亮邊
    rect(44, 22, 14, 2, PALETTE.stoneMid);  // 車頭暗邊

    // 左右後照鏡
    rect(50, 1, 2, 2, ink);
    rect(50, 25, 2, 2, ink);

    // 寬幅前擋風玻璃＋反光條紋
    rect(52, 5, 5, 18, glass);
    rect(53, 6, 1, 12, glint);
    put(54, 7, PALETTE.paperWhite);
    // 駕駛室側面小窗
    rect(46, 5, 4, 2, glass);
    rect(46, 21, 4, 2, glass);

    // 雙前頭燈
    rect(57, 5, 2, 4, head);
    rect(57, 19, 2, 4, head);
    put(58, 6, PALETTE.paperWhite);
    put(58, 20, PALETTE.paperWhite);

    return { w, h, grid };
  }

  // 汽車（38 × 22，面向右方 +X）
  const w = 38;
  const h = 22;
  const grid = Array.from({ length: h }, () => Array(w).fill(null));
  const put = (x, y, c) => {
    if (x >= 0 && x < w && y >= 0 && y < h) grid[y][x] = c;
  };
  const rect = (x, y, rw, rh, c) => {
    for (let yy = y; yy < y + rh; yy++) for (let xx = x; xx < x + rw; xx++) put(xx, yy, c);
  };

  const s = CAR_SCHEMES[colorIndex % CAR_SCHEMES.length];

  // 四輪（微凸 1px）
  rect(5, 0, 6, 2, ink);
  rect(26, 0, 6, 2, ink);
  rect(5, 20, 6, 2, ink);
  rect(26, 20, 6, 2, ink);

  // 車身外框（前後略收窄的流線方角）
  rect(1, 2, 36, 18, ink);
  put(1, 2, null); put(36, 2, null);
  put(1, 19, null); put(36, 19, null);

  // 車身底色與 Selout 明暗
  rect(2, 3, 34, 16, s.body);
  rect(3, 3, 32, 2, s.light); // 上緣受光高光
  rect(3, 17, 32, 2, s.dark); // 下緣陰影

  // 引擎蓋散熱線與車側腰線
  rect(29, 6, 5, 1, s.light);
  rect(29, 15, 5, 1, s.dark);

  // 前擋風玻璃、車頂、後擋風玻璃、側窗
  rect(11, 4, 16, 14, ink);
  rect(22, 5, 5, 12, glass); // 前擋
  rect(23, 6, 1, 8, glint);  // 玻璃高光斜線
  put(24, 7, PALETTE.paperWhite);
  rect(10, 6, 3, 10, glass); // 後擋
  rect(14, 5, 7, 12, s.light); // 車頂高光
  rect(15, 6, 5, 10, s.body);

  // 側窗
  rect(14, 4, 7, 1, glass);
  rect(14, 17, 7, 1, glass);

  // 雙頭燈（亮黃＋白核心）與雙尾燈（煞車自動切換亮紅）
  rect(35, 4, 2, 4, head);
  rect(35, 14, 2, 4, head);
  put(36, 5, PALETTE.paperWhite);
  put(36, 15, PALETTE.paperWhite);

  rect(1, 4, 2, 4, tail);
  rect(1, 14, 2, 4, tail);

  return { w, h, grid };
}

function gridToCanvas(w, h, grid) {
  const { canvas, ctx } = createOffscreen(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = grid[y][x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

function rotateGrid90CW(w, h, grid) {
  const nw = h;
  const nh = w;
  const out = Array.from({ length: nh }, () => Array(nw).fill(null));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      out[x][h - 1 - y] = grid[y][x];
    }
  }
  return { w: nw, h: nh, grid: out };
}

function flipGridH(w, h, grid) {
  const out = grid.map((row) => [...row].reverse());
  return { w, h, grid: out };
}

function flipGridV(w, h, grid) {
  const out = [...grid].reverse().map((row) => [...row]);
  return { w, h, grid: out };
}

/**
 * 產生 45° 對角線精靈圖（離散最近鄰旋轉 + 外圍 1px ink 輪廓完整性修補，零反鋸齒）
 */
function buildDiagonal45Grid(w, h, grid) {
  const size = Math.ceil(Math.hypot(w, h)) + 4;
  const out = Array.from({ length: size }, () => Array(size).fill(null));
  const cxOut = (size - 1) * 0.5;
  const cyOut = (size - 1) * 0.5;
  const cxIn = (w - 1) * 0.5;
  const cyIn = (h - 1) * 0.5;
  const cos = Math.SQRT1_2;
  const sin = Math.SQRT1_2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cxOut;
      const dy = y - cyOut;
      const sx = Math.round(dx * cos + dy * sin + cxIn);
      const sy = Math.round(-dx * sin + dy * cos + cyIn);
      if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
        out[y][x] = grid[sy][sx];
      }
    }
  }

  // 修補斜角邊緣可能出現的 1px 外框斷點，確保與正交方向一樣擁有完整 1px ink 外框
  const outlined = out.map((r) => [...r]);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      if (out[y][x] !== null) continue;
      const hasBodyNeighbor =
        (out[y - 1][x] && out[y - 1][x] !== PALETTE.ink) ||
        (out[y + 1][x] && out[y + 1][x] !== PALETTE.ink) ||
        (out[y][x - 1] && out[y][x - 1] !== PALETTE.ink) ||
        (out[y][x + 1] && out[y][x + 1] !== PALETTE.ink);
      if (hasBodyNeighbor) {
        outlined[y][x] = PALETTE.ink;
      }
    }
  }
  return { w: size, h: size, grid: outlined };
}

/**
 * 將弧度量化為 8 個離散方向索引：
 * 0: E(0°), 1: SE(45°), 2: S(90°), 3: SW(135°), 4: W(180°), 5: NW(225°), 6: N(270°), 7: NE(315°)
 */
export function quantizeDir8(headingRad) {
  let deg = (headingRad * 180) / Math.PI;
  deg = ((deg % 360) + 360) % 360;
  return Math.round(deg / 45) % 8;
}

export function getVehicleSprite(type, colorIndex, isBraking, dirIndex) {
  const d = ((dirIndex % 8) + 8) % 8;
  const key = `veh360_${type}_${colorIndex}_${isBraking ? 1 : 0}_${d}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const base = buildBaseVehiclePixelGrid(type, colorIndex, isBraking);
  let target;

  if (d === 0) {
    target = base;
  } else if (d === 2) {
    target = rotateGrid90CW(base.w, base.h, base.grid);
  } else if (d === 4) {
    target = flipGridH(base.w, base.h, base.grid);
  } else if (d === 6) {
    const r1 = rotateGrid90CW(base.w, base.h, base.grid);
    const r2 = rotateGrid90CW(r1.w, r1.h, r1.grid);
    target = rotateGrid90CW(r2.w, r2.h, r2.grid);
  } else {
    const se = buildDiagonal45Grid(base.w, base.h, base.grid);
    if (d === 1) target = se;
    else if (d === 3) target = flipGridH(se.w, se.h, se.grid);
    else if (d === 5) target = flipGridV(se.w, se.h, flipGridH(se.w, se.h, se.grid).grid);
    else target = flipGridV(se.w, se.h, se.grid);
  }

  const canvas = gridToCanvas(target.w, target.h, target.grid);
  spriteCache.set(key, canvas);
  return canvas;
}

// =========================================================
// 3. 1-bit 點陣字形與 UI 圖示（零模糊、整數 1px 繪製）
// =========================================================
const PIXEL_GLYPHS = {
  '+': ['..#..', '..#..', '#####', '..#..', '..#..'],
  '!': ['##', '##', '##', '..', '##'],
  '0': ['.###.', '#...#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '.###.'],
  '2': ['####.', '....#', '.###.', '#....', '#####'],
  '3': ['####.', '....#', '.###.', '....#', '####.'],
  '4': ['#..#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '####.'],
  '6': ['.###.', '#....', '####.', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..'],
  '8': ['.###.', '#...#', '.###.', '#...#', '.###.'],
  '9': ['.###.', '#...#', '.####', '....#', '.###.'],
  '待': [
    '..#..#...',
    '.#...#...',
    '#..#####.',
    '..#..#...',
    '.##.####.',
    '#.#...#..',
    '..#.####.',
    '..#..##..',
    '..#..#...',
  ],
  '轉': [
    '##...###.',
    '.#.###.#.',
    '###.#.###',
    '#.#.###.#',
    '###..#...',
    '.#.#####.',
    '###...#..',
    '.#..####.',
    '.#....#..',
  ],
  '安': [
    '....#....',
    '.#######.',
    '#.......#',
    '...#.#...',
    '..#####..',
    '.#..#..#.',
    '#########',
    '..#...#..',
    '.#.....#.',
  ],
  '全': [
    '....#....',
    '...#.#...',
    '..#...#..',
    '.#.....#.',
    '..#####..',
    '....#....',
    '..#####..',
    '....#....',
    '.#######.',
  ],
  '區': [
    '#########',
    '#.......#',
    '#.#####.#',
    '#.#.#.#.#',
    '#.#####.#',
    '#.#.#.#.#',
    '#.#####.#',
    '#.......#',
    '#########',
  ],
};

export function drawPixelText(ctx, text, x, y, color, spacing = 2) {
  ctx.fillStyle = color;
  let cx = Math.round(x);
  const cy = Math.round(y);
  for (const ch of text) {
    const g = PIXEL_GLYPHS[ch];
    if (!g) {
      cx += 5;
      continue;
    }
    for (let row = 0; row < g.length; row++) {
      const line = g[row];
      for (let col = 0; col < line.length; col++) {
        if (line[col] === '#') {
          ctx.fillRect(cx + col, cy + row, 1, 1);
        }
      }
    }
    cx += g[0].length + spacing;
  }
}

export const UI_ICON_MATRICES = {
  soundOn: [
    '............',
    '.....#......',
    '....##...#..',
    '.#####....#.',
    '.#####.#..#.',
    '.#####..#.#.',
    '.#####..#.#.',
    '.#####.#..#.',
    '.#####....#.',
    '....##...#..',
    '.....#......',
    '............',
  ],
  soundOff: [
    '............',
    '.....#......',
    '....##......',
    '.#####.#...#',
    '.#####..#.#.',
    '.#####...#..',
    '.#####...#..',
    '.#####..#.#.',
    '.#####.#...#',
    '....##......',
    '.....#......',
    '............',
  ],
  pause: [
    '............',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '..###..###..',
    '............',
  ],
  back: [
    '............',
    '.....##.....',
    '....##......',
    '...##.......',
    '..#########.',
    '.##########.',
    '..#########.',
    '...##.......',
    '....##......',
    '.....##.....',
    '............',
    '............',
  ],
  lock: [
    '....####....',
    '...##..##...',
    '...#....#...',
    '...#....#...',
    '..########..',
    '..########..',
    '..###..###..',
    '..###..###..',
    '..########..',
    '..########..',
    '............',
    '............',
  ],
  check: [
    '............',
    '..........#.',
    '.........##.',
    '........###.',
    '.#.....###..',
    '.##...###...',
    '.###.###....',
    '..#####.....',
    '...###......',
    '....#.......',
    '............',
    '............',
  ],
  shield: [
    '..########..',
    '.##########.',
    '.##########.',
    '.##########.',
    '.##########.',
    '..########..',
    '..########..',
    '...######...',
    '....####....',
    '.....##.....',
    '............',
    '............',
  ],
  turnSign: [
    '....########....',
    '..############..',
    '.##############.',
    '.####......####.',
    '###..##..#..####',
    '###.###..##.####',
    '###......##.####',
    '####.######.####',
    '####......#.####',
    '.#########..###.',
    '.##############.',
    '..############..',
    '....########....',
    '.......##.......',
    '.......##.......',
    '.......##.......',
  ],
  arrowUpRight: [
    '............',
    '....#######.',
    '...########.',
    '..##...####.',
    '..##..##.##.',
    '..##.##..##.',
    '..####......',
    '..###.......',
    '..##........',
    '..##........',
    '............',
    '............',
  ],
  arrowLeft: [
    '............',
    '.....##.....',
    '....###.....',
    '...###......',
    '..#########.',
    '.##########.',
    '..#########.',
    '...###......',
    '....###.....',
    '.....##.....',
    '............',
    '............',
  ],
};

export function renderPixelIcon(canvas, iconKey, fgColor, bgColor = null) {
  const mat = UI_ICON_MATRICES[iconKey];
  if (!canvas || !mat) return;
  const h = mat.length;
  const w = mat[0].length;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);
  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.fillStyle = fgColor;
  for (let y = 0; y < h; y++) {
    const row = mat[y];
    for (let x = 0; x < w; x++) {
      if (row[x] === '#') ctx.fillRect(x, y, 1, 1);
    }
  }
}
