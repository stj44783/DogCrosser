/**
 * 《狗才待轉》21 色有限主色票（Hue-Shifted Master Palette）
 * 全遊戲之道路、車輛、狗狗、UI 元件皆強制從此色票取值，禁止混用未定義色碼。
 */

export const PALETTE = {
  // 1. 中性結構（6 色：冷偏斜深黑 -> 灰藍 -> 紙白）
  ink: '#12131a',
  asphaltDark: '#232736',
  asphaltMid: '#373e52',
  stoneMid: '#6d778f',
  chalkLight: '#cfd7e6',
  paperWhite: '#f2f5fa',

  // 2. 號誌琥珀（3 色：暖褐暗部 -> 標誌黃 -> 奶油高光）
  amberDark: '#9e4b16',
  signalGold: '#e89f24',
  sunCream: '#fce28b',

  // 3. 交通標誌藍（3 色：深靛 -> 標誌藍 -> 天藍亮緣）
  blueShadow: '#132d63',
  signBlue: '#2158b8',
  skyLight: '#6eb5ff',

  // 4. 柴犬／磚暖（4 色：紅褐陰影 -> 柴犬橘 -> 淺杏 -> 米白）
  furShadow: '#783c18',
  shibaOrange: '#d4682a',
  tanLight: '#ebb067',
  bellyCream: '#faebd0',

  // 5. 安全綠／植栽（3 色：藍綠暗部 -> 安全綠 -> 薄荷高光）
  greenShadow: '#124737',
  safeGreen: '#258f55',
  mintLight: '#78d98e',

  // 6. 煞車／警報紅（2 色：暗紫紅 -> 煞車警報紅）
  redShadow: '#6e1530',
  alertRed: '#de3545',
};
