// 动态指挥图式（2/4、3/4、4/4、6/8）与柯尔文手势纯逻辑模块。
// 零运行时相对导入，便于独立单测与离线复用。

export type ConductingMeter = "2/4" | "3/4" | "4/4" | "6/8";
export type BeatStrength = "强" | "弱" | "次强";

export type ConductingPoint = {
  x: number;
  y: number;
  beat: number;
  strength: BeatStrength;
  direction: string;
};

export type ConductingSegment = {
  from: [number, number];
  ctrl: [number, number];
  to: [number, number];
};

export type ConductingPattern = {
  meter: ConductingMeter;
  beats: number;
  title: string;
  formula: string;
  tip: string;
  points: ConductingPoint[];
  segments: ConductingSegment[];
};

export type CurwenSign = {
  id: string;
  degree: string;
  solfege: string;
  midi: number;
  color: string;
  heightLabel: string;
  postureTip: string;
  level: number;
};

/** 课本常用拍号标准指挥图式（240 × 190 坐标系，符合国内中小学音乐教材常规图式方向）。 */
export const CONDUCTING_PATTERNS: Record<ConductingMeter, ConductingPattern> = {
  "2/4": {
    meter: "2/4",
    beats: 2,
    title: "二拍子指挥图式",
    formula: "强 — 弱（下 → 上）",
    tip: "第一拍垂直向下落点有力，第二拍向外划弧轻抬回顶点。",
    points: [
      { x: 120, y: 158, beat: 1, strength: "强", direction: "下" },
      { x: 120, y: 34, beat: 2, strength: "弱", direction: "上" },
    ],
    segments: [
      // Beat 1 -> Beat 2: 从底部右侧划弧回到顶点
      { from: [120, 158], ctrl: [188, 126], to: [120, 34] },
      // Beat 2 -> Beat 1: 从顶点微弧垂直下落至第一拍落点
      { from: [120, 34], ctrl: [88, 96], to: [120, 158] },
    ],
  },
  "3/4": {
    meter: "3/4",
    beats: 3,
    title: "三拍子指挥图式",
    formula: "强 — 弱 — 弱（下 → 右 → 上）",
    tip: "三角形轨迹：一拍直下、二拍向右外展、三拍斜上收回顶点。",
    points: [
      { x: 102, y: 158, beat: 1, strength: "强", direction: "下" },
      { x: 194, y: 126, beat: 2, strength: "弱", direction: "右" },
      { x: 112, y: 32, beat: 3, strength: "弱", direction: "上" },
    ],
    segments: [
      { from: [102, 158], ctrl: [152, 166], to: [194, 126] },
      { from: [194, 126], ctrl: [176, 62], to: [112, 32] },
      { from: [112, 32], ctrl: [92, 95], to: [102, 158] },
    ],
  },
  "4/4": {
    meter: "4/4",
    beats: 4,
    title: "四拍子指挥图式",
    formula: "强 — 弱 — 次强 — 弱（下 → 左 → 右 → 上）",
    tip: "经典十字形：一拍向下、二拍向左内收、三拍向右展开、四拍回顶。",
    points: [
      { x: 120, y: 158, beat: 1, strength: "强", direction: "下" },
      { x: 46, y: 116, beat: 2, strength: "弱", direction: "左" },
      { x: 196, y: 112, beat: 3, strength: "次强", direction: "右" },
      { x: 120, y: 30, beat: 4, strength: "弱", direction: "上" },
    ],
    segments: [
      { from: [120, 158], ctrl: [78, 158], to: [46, 116] },
      { from: [46, 116], ctrl: [120, 140], to: [196, 112] },
      { from: [196, 112], ctrl: [178, 56], to: [120, 30] },
      { from: [120, 30], ctrl: [112, 92], to: [120, 158] },
    ],
  },
  "6/8": {
    meter: "6/8",
    beats: 6,
    title: "六拍子指挥图式",
    formula: "强 弱 弱 次强 弱 弱（下 → 左 → 左 → 右 → 右 → 上）",
    tip: "慢速 6/8 拍分六拍挥拍：一拍直下，二三向左两小弧，四拍跨右（次强），五六轻抬回顶。",
    points: [
      { x: 120, y: 162, beat: 1, strength: "强", direction: "下" },
      { x: 76, y: 136, beat: 2, strength: "弱", direction: "内左" },
      { x: 38, y: 108, beat: 3, strength: "弱", direction: "外左" },
      { x: 164, y: 128, beat: 4, strength: "次强", direction: "右" },
      { x: 204, y: 92, beat: 5, strength: "弱", direction: "外右" },
      { x: 120, y: 28, beat: 6, strength: "弱", direction: "上" },
    ],
    segments: [
      { from: [120, 162], ctrl: [98, 160], to: [76, 136] },
      { from: [76, 136], ctrl: [56, 132], to: [38, 108] },
      { from: [38, 108], ctrl: [108, 146], to: [164, 128] },
      { from: [164, 128], ctrl: [194, 122], to: [204, 92] },
      { from: [204, 92], ctrl: [182, 46], to: [120, 28] },
      { from: [120, 28], ctrl: [112, 94], to: [120, 162] },
    ],
  },
};

/** 从课本拍号文本（如 "3/4"、"2/4、3/4"）推断最合适的初始指挥图式拍号。 */
export function inferConductingMeter(raw?: string): ConductingMeter {
  const text = (raw ?? "").trim();
  if (text.includes("6/8")) return "6/8";
  if (text.includes("3/4") || text.includes("3/8")) return "3/4";
  if (text.includes("2/4") || text.includes("2/2")) return "2/4";
  return "4/4";
}

/** 根据连续相位 phase ∈ [0, beats) 计算当前指挥落点坐标与拍号信息。
 *  phase = 0 恰好落在第 1 拍点，phase ∈ [k, k+1) 沿第 k 段弧线前往第 k+1 拍点。
 */
export function sampleConductingPosition(
  meter: ConductingMeter,
  phase: number,
): { x: number; y: number; beatIndex: number; beat: number; strength: BeatStrength; direction: string } {
  const pattern = CONDUCTING_PATTERNS[meter];
  const n = pattern.beats;
  const wrapped = ((phase % n) + n) % n;
  const beatIndex = Math.floor(wrapped);
  const localT = wrapped - beatIndex;
  // 缓出-缓入曲线让击拍点（t ≈ 0）停留感清晰、过渡弧线轻盈连贯
  const eased = localT < 0.5
    ? 2 * localT * localT
    : 1 - ((-2 * localT + 2) ** 2) / 2;
  const seg = pattern.segments[beatIndex] ?? pattern.segments[0];
  const inv = 1 - eased;
  const x = inv * inv * seg.from[0] + 2 * inv * eased * seg.ctrl[0] + eased * eased * seg.to[0];
  const y = inv * inv * seg.from[1] + 2 * inv * eased * seg.ctrl[1] + eased * eased * seg.to[1];
  const point = pattern.points[beatIndex] ?? pattern.points[0];
  return {
    x: Number(x.toFixed(1)),
    y: Number(y.toFixed(1)),
    beatIndex,
    beat: point.beat,
    strength: point.strength,
    direction: point.direction,
  };
}

/** 构造完整封闭 SVG 轨迹路径。 */
export function conductingPathD(meter: ConductingMeter): string {
  const pattern = CONDUCTING_PATTERNS[meter];
  if (!pattern.segments.length) return "";
  const [first, ...rest] = pattern.segments;
  const cmds = [`M ${first.from[0]} ${first.from[1]}`, `Q ${first.ctrl[0]} ${first.ctrl[1]} ${first.to[0]} ${first.to[1]}`];
  for (const seg of rest) {
    cmds.push(`Q ${seg.ctrl[0]} ${seg.ctrl[1]} ${seg.to[0]} ${seg.to[1]}`);
  }
  return cmds.join(" ");
}

/** 柯达伊柯尔文手势（1 do → 高音 1 do'），对照人音版/人教版中小学音乐教材标准：含身体高度、手型要领与对应 C 大调 MIDI 音高。 */
export const CURWEN_SIGNS: CurwenSign[] = [
  { id: "do", degree: "1", solfege: "do", midi: 60, color: "#C83E32", heightLabel: "腰间", postureTip: "轻握实拳，拳心向下、拇指收于拳侧，稳重落地", level: 0 },
  { id: "re", degree: "2", solfege: "re", midi: 62, color: "#D97724", heightLabel: "小腹上方", postureTip: "五指并拢伸直，掌心斜向下，手掌斜向上方约 45°", level: 1 },
  { id: "mi", degree: "3", solfege: "mi", midi: 64, color: "#C99A1E", heightLabel: "胸下 / 胃前", postureTip: "五指并拢伸直，手掌水平放平、掌心朝下，平稳舒展", level: 2 },
  { id: "fa", degree: "4", solfege: "fa", midi: 65, color: "#2D8A56", heightLabel: "胸口微下", postureTip: "四指轻握拳，大拇指伸出垂直向下指，表现向 mi 的下行倾向", level: 3 },
  { id: "sol", degree: "5", solfege: "sol", midi: 67, color: "#25788C", heightLabel: "胸口正前", postureTip: "五指并拢水平侧立伸出，大拇指朝上、小指朝下，掌心面向自己", level: 4 },
  { id: "la", degree: "6", solfege: "la", midi: 69, color: "#4C62A6", heightLabel: "下巴下方", postureTip: "手腕微抬拱起，五指自然放松向下垂落，柔和抒情", level: 5 },
  { id: "si", degree: "7", solfege: "si", midi: 71, color: "#80499B", heightLabel: "眉眼附近", postureTip: "其余四指轻握拳，食指伸直斜向上指，强烈指向高音 do", level: 6 },
  { id: "do2", degree: "1'", solfege: "do'", midi: 72, color: "#AF4236", heightLabel: "额头前", postureTip: "高音 do：同低音 do 轻握实拳，举至额前上方，明亮圆满", level: 7 },
];
