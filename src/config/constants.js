/**
 * 360×640 手機直向像素網格常數（透過 CSS 整數倍縮放，保持 image-rendering: pixelated）
 */

export const CANVAS_WIDTH = 360;
export const CANVAS_HEIGHT = 640;

// 路口中心點（微向上偏移，讓下方南向排隊區有充足空間）
export const CX = 180;
export const CY = 290;

// 車道幾何（台灣右行制：雙向六線道，每向 3 線道，容納 28px 寬大貨車）
export const LANE_WIDTH = 34;
export const MEDIAN_HALF = 3; // 中央雙黃線半寬 3px（總寬 6px）
export const ROAD_HALF = MEDIAN_HALF + LANE_WIDTH * 3; // 105px -> 總路寬 210px

export const BOX_LEFT = CX - ROAD_HALF;   // 75
export const BOX_RIGHT = CX + ROAD_HALF;  // 285
export const BOX_TOP = CY - ROAD_HALF;    // 185
export const BOX_BOTTOM = CY + ROAD_HALF; // 395

// 停止線位置（距離路口邊緣留出斑馬線空間）
export const STOP_OFFSET = 20;
export const STOP_NORTH = BOX_TOP - STOP_OFFSET;    // 165
export const STOP_SOUTH = BOX_BOTTOM + STOP_OFFSET; // 415
export const STOP_WEST = BOX_LEFT - STOP_OFFSET;    // 55
export const STOP_EAST = BOX_RIGHT + STOP_OFFSET;   // 305

// 各方向車道中心座標（0=內側左轉, 1=中間直行, 2=外側右轉）
export const LANE_CENTERS = {
  N: [
    CX + MEDIAN_HALF + LANE_WIDTH * 0.5, // 200
    CX + MEDIAN_HALF + LANE_WIDTH * 1.5, // 234
    CX + MEDIAN_HALF + LANE_WIDTH * 2.5, // 268
  ],
  S: [
    CX - MEDIAN_HALF - LANE_WIDTH * 0.5, // 160
    CX - MEDIAN_HALF - LANE_WIDTH * 1.5, // 126
    CX - MEDIAN_HALF - LANE_WIDTH * 2.5, // 92
  ],
  E: [
    CY + MEDIAN_HALF + LANE_WIDTH * 0.5, // 310
    CY + MEDIAN_HALF + LANE_WIDTH * 1.5, // 344
    CY + MEDIAN_HALF + LANE_WIDTH * 2.5, // 378
  ],
  W: [
    CY - MEDIAN_HALF - LANE_WIDTH * 0.5, // 270
    CY - MEDIAN_HALF - LANE_WIDTH * 1.5, // 236
    CY - MEDIAN_HALF - LANE_WIDTH * 2.5, // 202
  ],
};

// 狗狗排隊與待轉格配置（18×18 Sprite，方案 A）
export const DOG_QUEUE_MAX = 4;
export const DOG_BOX_CAPACITY = 6;
export const DOG_SPEED = 136; // px/s
export const DOG_RADIUS = 6.5;

// 排隊點：下方外側右轉道靠路緣位置（與右轉車保持側向空間）
export const DOG_QUEUE_X = 289;
export const DOG_QUEUE_SLOTS = [
  { x: DOG_QUEUE_X, y: 432 },
  { x: DOG_QUEUE_X, y: 458 },
  { x: DOG_QUEUE_X, y: 484 },
  { x: DOG_QUEUE_X, y: 510 },
];
export const DOG_SPAWN_POS = { x: DOG_QUEUE_X, y: 624 };

// 路口內待轉格區域（依台灣標準路口：設於右側橫向來車停止線前、路口框內東北側）
export const WAITING_BOX_RECT = {
  x: 251,
  y: 189,
  w: 32,
  h: 88,
};

export const WAITING_BOX_SLOTS = [
  { x: 260, y: 204 },
  { x: 274, y: 204 },
  { x: 260, y: 233 },
  { x: 274, y: 233 },
  { x: 260, y: 262 },
  { x: 274, y: 262 },
];

// 待轉第一段中繼點（沿著路口右側穿越東西向車流進入待轉格）
export const STAGE1_CORRIDOR_X = 278;

// 西向安全區域（抵達 x <= SAFE_ZONE_X 即安全過關）
export const SAFE_ZONE_X = 54;
export const STAGE2_CORRIDOR_Y = 204;
export const SAFE_EXIT_X = 20;

// 車種規格（面積約 機車 336 : 汽車 836 : 大貨車 1680）
export const VEHICLE_TYPES = {
  moto: {
    id: 'moto',
    label: '機車',
    width: 14,
    length: 24, // 面積 336
    speedRange: [120, 148],
  },
  car: {
    id: 'car',
    label: '汽車',
    width: 22,
    length: 38, // 面積 836 (約機車 2.5×)
    speedRange: [90, 114],
  },
  truck: {
    id: 'truck',
    label: '大貨車',
    width: 28,
    length: 60, // 面積 1680 (約汽車 2×、機車 5×)
    speedRange: [66, 84],
  },
};

// 待轉格被占用時的右側來車行為
export const VEHICLE_BOX_STOP_GAP = 6;     // 車頭與狗狗安全圈之間預留的停車間距（px）
export const VEHICLE_BLOCK_DECEL = 180;    // 接近待轉格時用於計算安全煞停速度的減速度（px/s²）
export const HONK_FIRST_WAIT = 5;          // 停等超過幾秒後，第一次判定是否按喇叭
export const HONK_INTERVAL = 2;            // 之後每隔幾秒再判定一次
export const HONK_CHANCE = 0.5;            // 每次判定按喇叭的機率
export const HONK_VISUAL_TIME = 0.45;      // 喇叭音波特效持續秒數
export const DOG_STARTLE_CHANCE = 0.3;     // 待轉格內每隻狗被喇叭嚇到直接出發的機率
export const DOG_STARTLE_DURATION = 0.7;   // 受驚（跳起＋抖動）動畫秒數，結束後立刻出發

// 車輛之間（跨車道）避讓：以多圓近似車身。車輛可直接開進路口，快撞到時優先權低（較晚出現）的後車減速停下，
// 等前車通過再出發；若多車互相卡死，等最久的車會小心擠出去，後面的車依序跟上，真的動不了才穿過（避免遊戲卡死）。
export const YIELD_HORIZON = 2.0;        // 預測較高優先權車輛未來路徑的秒數
export const GATE_STOP_GAP = 6;          // 在停止線前預留的距離（px）
export const GATE_CLAIM = 90;            // 距停止線多近算「即將進入」，會占位讓較晚到的車等候（px）
export const GATE_LOOK = 140;             // 進路口前只確認「越過停止線後」這一小段路徑是否暢通（px）
export const YIELD_PATIENCE = 2.5;       // 被擋超過幾秒後，取得通行優先並縮小安全距離（慢慢擠出去）
export const YIELD_GHOST_TIME = 8;       // 被擋超過幾秒仍動不了時，才允許穿過（最後手段，避免整個關卡卡死）
export const YIELD_WAIT_CAP = 12;        // 等待計時上限（秒）
export const YIELD_POSE_STEP = 6;        // 沿路徑取樣的間距（px）
export const YIELD_STOP_BACK = 12;       // 讓行車在預測碰撞點前預留的距離（px）
export const YIELD_DECEL = 120;          // 計算安全煞停速度用的減速度（px/s²）
export const VEHICLE_ACCEL = 130;        // 車輛加速度（px/s²）
export const VEHICLE_BRAKE = 280;        // 車輛煞車減速度（px/s²）

export const TRAFFIC_SPAWN_MARGIN = 76;
export const SAFE_FOLLOW_GAP = 16;
export const STORAGE_KEY = 'dog_two_stage_turn_save';
