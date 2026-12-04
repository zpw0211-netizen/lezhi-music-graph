// test-lib.mjs — 共享应用模型、补充数据生成器与五声实验室调式数据的测试。
// 用法：node scripts/test-lib.mjs                   跑全部测试
//       node scripts/test-lib.mjs --mutation-check  变异自证：所有故意 bug 都必须被测试抓到
//       node scripts/test-lib.mjs --run-mutation <id>（内部用，子进程跑单个变异）
//
// 被测的是 TS 文件：用仓库自带的 typescript 包 transpileModule 转成临时 .mjs 再
// import（临时目录用 os.tmpdir()，尊重 TEMP 覆盖；无相对导入，无需改写）。
// 不改被测文件；变异只发生在内存中的源码文本上，不写回仓库。
//
// 变异检查用子进程实现：node:test 的套件一个进程只能跑一遍，每个变异在全新
// 子进程里跑全部测试，用退出码判断「至少有一个测试失败」。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import {
  mergeYearSupplement,
  missingManifestIds,
  serializeYearSupplement,
  writeYearSupplementFiles,
} from "./build-year-supplement.mjs";
import {
  mergePeopleLifetime,
  missingPeopleManifestIds,
  serializePeopleLifetime,
  writePeopleLifetimeFiles,
} from "./build-people-supplement.mjs";
import { BOOK_BY_KEY, BOOK_REGISTRY, PUBLISHED_BOOK_KEYS } from "../data/books.mjs";
import { TEXTBOOK_MODES, validateTextbookSource } from "./lib/textbook-source-check.mjs";
import { detectScoreBlocks, snapScoreBox } from "./lib/score-snap.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(scriptPath), "..");

const SOURCES = {
  routing: path.join(repoRoot, "app", "lib", "app", "routing.ts"),
  unitData: path.join(repoRoot, "app", "lib", "app", "unit-data.ts"),
  books: path.join(repoRoot, "app", "lib", "app", "books.ts"),
  assets: path.join(repoRoot, "app", "lib", "app", "assets.ts"),
  labScales: path.join(repoRoot, "app", "components", "lab", "heptatonic.ts"),
  lupanModel: path.join(repoRoot, "app", "components", "lab", "lupan-model.ts"),
  classroomHelpers: path.join(repoRoot, "app", "lib", "lesson", "classroom-helpers.ts"),
  jianpu: path.join(repoRoot, "app", "lib", "lesson", "jianpu.ts"),
  classroomExport: path.join(repoRoot, "app", "lib", "lesson", "classroom-export.ts"),
  pptxExport: path.join(repoRoot, "app", "lib", "lesson", "pptx-export.ts"),
  teacherWorkbench: path.join(repoRoot, "app", "lib", "lesson", "teacher-workbench.ts"),
  conducting: path.join(repoRoot, "app", "lib", "lesson", "conducting.ts"),
  customSongs: path.join(repoRoot, "app", "lib", "lesson", "custom-songs.ts"),
  usbOfflinePack: path.join(repoRoot, "app", "lib", "lesson", "usb-offline-pack.ts"),
  localMediaStore: path.join(repoRoot, "app", "lib", "lesson", "local-media-store.ts"),
  planSync: path.join(repoRoot, "app", "lib", "lesson", "plan-sync.ts"),
  chatThreads: path.join(repoRoot, "app", "lib", "ai", "chat-threads.ts"),
};

// ---- 变异定义：每条都是「源码文本替换」，替换必须真的发生（否则视为脚本自身出错） ----
const MUTATIONS = [
  {
    id: "a",
    label: "(a) formatRoute 对 records 路由漏掉册参数",
    file: "routing",
    from: 'const book = route.book ? `/${encodeURIComponent(route.book)}` : "";',
    to: 'const book = "";',
    expectedFailure: "往返：records（只有册）",
  },
  {
    id: "b",
    label: "(b) 解码不做 decodeURIComponent",
    file: "routing",
    from: "const [book, ...workParts] = rest.map(decodeURIComponent);",
    to: "const [book, ...workParts] = rest;",
    expectedFailure: "中文与特殊字符：records 详情路由",
  },
  {
    id: "c",
    label: "(c) getPrintedPage 不再回退到 null（现行代码没有 PDF 页码回退，等价实现为固定返回页码 1）",
    file: "unitData",
    from: "return match ? Number(match) : null;",
    to: "return match ? Number(match) : 1;",
    expectedFailure: "页码：无 media / 无标题 → null",
  },
  {
    id: "d",
    label: "(d) parseUnitTask 不识别「练习重点」",
    file: "unitData",
    from: "/（(?=涉及|练习重点：)/",
    to: "/（(?=涉及)/",
    expectedFailure: "任务解析：只有练习重点、没有涉及 → focus 正常解析（变异 d 靠它抓）",
  },
  {
    id: "e",
    label: "(e) records 多段作品名只保留第一段",
    file: "routing",
    from: 'const work = workParts.join("/");',
    to: 'const work = workParts[0] ?? "";',
    expectedFailure: "路由：records 多段作品名保留全部路径段",
  },
  {
    id: "f",
    label: "(f) 井号路由里的未知 view 不回 home",
    file: "routing",
    from: "if (!VIEWS.has(view)) return HOME_ROUTE;",
    to: "if (!VIEWS.has(view)) return { view };",
    expectedFailure: "容错：#/nope 回退 home",
  },
  {
    id: "g",
    label: "(g) ear 不再注册为可用路由",
    file: "routing",
    from: '  "ear",',
    to: '  "disabled-ear",',
    expectedFailure: "往返：ear",
  },
  {
    id: "h",
    label: "(h) 雅乐变徵的半音数偏移",
    file: "labScales",
    from: 'name: "变徵", solfege: "♯fa", degree: "♯4", semitone: 6',
    to: 'name: "变徵", solfege: "♯fa", degree: "♯4", semitone: 7',
    expectedFailure: "七声音阶半音数：雅乐（正声音阶 · 古音阶）",
  },
  {
    id: "i",
    label: "(i) 律盘顺时针拖动反转半音方向",
    file: "lupanModel",
    from: "return normalizePitchClass(startPitchClass - steps);",
    to: "return normalizePitchClass(startPitchClass + steps);",
    expectedFailure: "律盘：顺时针拖动使宫位下移半音",
  },
];

// ---- 转译与加载 ------------------------------------------------------------

const TRANSPILE_OPTIONS = {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
};

function applyMutation(source, mutation) {
  const occurrences = source.split(mutation.from).length - 1;
  if (occurrences !== 1) {
    throw new Error(`变异 ${mutation.id} 的定位文本应恰好出现一次，实际 ${occurrences} 次：${mutation.from}`);
  }
  const mutated = source.replace(mutation.from, mutation.to);
  if (mutated === source) throw new Error(`变异 ${mutation.id} 没有改变源文件：${mutation.from}`);
  return mutated;
}

/** 转译模块（可选注入一个变异）到临时目录并 import。import 完成后删临时目录。 */
async function loadModules(mutation) {
  const tmpDir = path.join(process.env.TEMP ?? tmpdir(), `yapu-test-lib-${process.pid}`);
  mkdirSync(tmpDir, { recursive: true });
  try {
    const modules = {};
    for (const [key, file] of Object.entries(SOURCES)) {
      let source = readFileSync(file, "utf8");
      if (key === "books") {
        source = source.replace(
          'from "../../../data/books.mjs"',
          `from ${JSON.stringify(pathToFileURL(path.join(repoRoot, "data", "books.mjs")).href)}`,
        );
      }
      if (mutation && mutation.file === key) source = applyMutation(source, mutation);
      const relative = path.relative(repoRoot, file).replace(/\.ts$/, ".mjs");
      const out = path.join(tmpDir, relative);
      mkdirSync(path.dirname(out), { recursive: true });
      // ESM 需要显式扩展名：把源码中的相对值导入（如 ../app/assets）改写为 .mjs
      const linked = source.replace(
        /from "(\.\.?\/[^"]+?)"/g,
        (match, specifier) => (specifier.endsWith(".mjs") ? match : `from "${specifier}.mjs"`),
      );
      writeFileSync(out, ts.transpileModule(linked, TRANSPILE_OPTIONS).outputText, "utf8");
      modules[key] = await import(pathToFileURL(out).href);
    }
    return modules;
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

function mutationFromArgv() {
  const index = process.argv.indexOf("--run-mutation");
  if (index < 0) return undefined;
  const id = process.argv[index + 1];
  const mutation = MUTATIONS.find((m) => m.id === id);
  if (!mutation) throw new Error(`未知的变异 id：${id}`);
  return mutation;
}

// 顶层 await：动态 import 返回 promise，等被测模块都就位再注册测试。
const loaded = await loadModules(mutationFromArgv());
const { parseRoute, formatRoute, HOME_ROUTE, studentSearch } = await loaded.routing;
const { isStarredWork, hasMelody, getScoreMedia, getPrintedPage, matchesBookScope, parseUnitTask } = await loaded.unitData;
const { CHROMATIC_PITCH_NAMES, HEPTATONIC_MODES, heptatonicPhrase, transposePitchClass } = await loaded.labScales;
const { makeLupanPhrase, normalizePitchClass, transposeTonicFromDrag } = await loaded.lupanModel;
const {
  transposedKeyLabel, countInBeatsOf, barBeatSpans, normalizeLoopRange, buildMelodySections,
  detectHorizontalSwipe, maskLyricForRecite, pickNextStudent,
  nextVocalMix, vocalMixGains, pitchCueSpec, drillStepConfig, resolveClickerAction,
} = await loaded.classroomHelpers;
const { jianpu: parseJianpu, tupletGroupsOf } = await loaded.jianpu;
const { applySlideOrder, moveSlideKey, serializeLessonPrepPack, parseLessonPrepPack } = await loaded.classroomExport;
const { buildPptxBytes, buildPptxFromPlan } = await loaded.pptxExport;
const { createParallelClasses, advanceClassToNextLesson, pickRandomExamWork, exportExamScoresCsv, buildExamPaperHtml } = await loaded.teacherWorkbench;
const { CONDUCTING_PATTERNS, CURWEN_SIGNS, conductingPathD, inferConductingMeter, sampleConductingPosition } = await loaded.conducting;
const { tokenizeCustomLyrics, parseCustomJianpu, makeCustomSongRecord, serializeCustomSong, parseCustomSongJson } = await loaded.customSongs;
const { safeEmbedJson, buildUsbOfflineHtml, estimateUsbPackKb } = await loaded.usbOfflinePack;
const {
  makeThreadTitle,
  upsertTurnInThreads,
  removeThread,
  formatRelativeTime,
  extractAgentWorkActions,
} = await loaded.chatThreads;
const { inferMediaRole } = await loaded.localMediaStore;
const { buildSlideSyncFromPlan, slideStorageKey } = await loaded.planSync;

// ---- 测试登记（顶层 test()；node:test 在进程退出前执行，失败置非零退出码） ----

let total = 0;
let passed = 0;

/** 登记一个测试并维护自己的通过/总数计数（用于最后一行汇总）。 */
function t(name, fn) {
  total += 1;
  test(name, async () => {
    await fn();
    passed += 1;
  });
}

function textbookSourceFixture(overrides = {}) {
  return {
    key: "g1s1",
    pdfOffset: 10,
    book: [],
    units: [{ no: 1, name: "第一单元 好朋友", page: 1, facts: [["学习目标", "唱游体验", "音乐活动", "明", 1]] }],
    works: [
      { unit: 1, name: "《小星星》", page: 2, mode: "唱歌", facts: [["拍号", "四二拍", "拍号", "谱", 2]], scores: [[2, 0.1, 0.2, 0.8, 0.9]] },
      { unit: 1, name: "《小星星变奏》", page: 3, mode: "音乐游戏", facts: [], scores: [] },
    ],
    concepts: [{ name: "节奏", page: 4, facts: [["定义为", "强弱规律", "音乐概念", "归", 4]] }],
    people: [{ name: "测试作者", facts: [["身份", "作曲家", "人物身份", "补", 4]] }],
    tasks: [],
    ...overrides,
  };
}

function makeRgba(width, height, color = [255, 255, 255, 255]) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) rgba.set(color, pixel * 4);
  return rgba;
}

function paintRect(rgba, width, x0, y0, x1, y1, color = [20, 20, 20, 255]) {
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) rgba.set(color, (y * width + x) * 4);
  }
}

function addSyntheticScorePage() {
  const width = 420;
  const height = 300;
  const rgba = makeRgba(width, height);
  // A compact score heading above the notation.
  paintRect(rgba, width, 58, 61, 59, 69);
  paintRect(rgba, width, 65, 66, 83, 67);
  paintRect(rgba, width, 87, 61, 88, 69);
  // Notes, bar lines and beams across one numbered-notation line.
  for (const x of [54, 112, 170, 228, 286, 344, 390]) paintRect(rgba, width, x, 91, x + 2, 111);
  for (const x of [68, 82, 96, 128, 144, 188, 204, 246, 262, 304, 320, 362, 376]) {
    paintRect(rgba, width, x, 96, x + 3, 104);
    paintRect(rgba, width, x - 2, 102, x + 6, 104);
  }
  // A lyrics line immediately below the score.
  for (const x of [66, 93, 122, 153, 185, 218, 249, 284, 318, 352]) {
    paintRect(rgba, width, x, 120, x + 2, 131);
    paintRect(rgba, width, x - 3, 124, x + 5, 126);
  }
  // Saturated illustration area must not be interpreted as black score rows.
  paintRect(rgba, width, 35, 185, 390, 275, [220, 135, 40, 255]);
  return { rgba, width, height };
}

t("谱例吸附：从简谱像素识别谱头、谱行和歌词，跳过彩色插图", () => {
  const { rgba, width, height } = addSyntheticScorePage();
  const result = detectScoreBlocks(rgba, width, height);
  assert.equal(result.blocks.length, 1);
  const [x0, y0, x1, y1] = result.blocks[0].box;
  assert.ok(x0 < 0.15 && x1 > 0.85, "谱行应覆盖大部分版心");
  assert.ok(y0 < 0.24 && y1 > 0.39, `谱头、谱行和歌词应合并为一个块：${JSON.stringify(result.blocks)}`);
  assert.ok(y1 < 0.55, "彩色插图不应进入谱面块");
});

t("谱例吸附：合并粗框内多个谱面块并保留边距", () => {
  const blocks = [
    { box: [0.24, 0.31, 0.54, 0.42], confidence: 0.9 },
    { box: [0.25, 0.51, 0.55, 0.62], confidence: 0.9 },
  ];
  const result = snapScoreBox([0.2, 0.28, 0.6, 0.67], blocks);
  assert.equal(result.status, "auto");
  assert.equal(result.selectedBlocks.length, 2);
  assert.ok(result.box[0] < 0.24 && result.box[1] < 0.31);
  assert.ok(result.box[2] > 0.55 && result.box[3] > 0.62);
});

t("谱例吸附：框外邻近谱块、无交叠和超阈值变化都转人工", () => {
  const block = { box: [0.2, 0.42, 0.8, 0.53], confidence: 0.9 };
  const adjacent = { box: [0.21, 0.61, 0.79, 0.72], confidence: 0.9 };
  assert.equal(snapScoreBox([0.1, 0.2, 0.9, 0.6], [block, adjacent]).reason, "nearby-score-block-outside-box");
  assert.equal(snapScoreBox([0.1, 0.1, 0.9, 0.3], [block]).reason, "no-overlapping-score-block");
  assert.equal(snapScoreBox([0.2, 0.2, 0.8, 0.8], [block], { maxAreaRatio: 0.2 }).reason, "size-change-over-threshold");
  assert.equal(
    snapScoreBox([0.1, 0.2, 0.9, 0.7], [{ box: [0.15, 0.32, 0.85, 0.62], confidence: 0.9 }]).reason,
    "size-change-over-threshold",
  );
  assert.equal(
    snapScoreBox([0.1, 0.1, 0.9, 0.8], [{ box: [0.06, 0.38, 0.94, 0.66], confidence: 0.9 }]).reason,
    "size-change-over-threshold",
  );
});

t("谱例吸附：稀疏分散的单行片段和明显偏移都转人工", () => {
  const fragments = [0.2, 0.36, 0.52].map((top) => ({
    box: [0.2, top, 0.8, top + 0.02],
    lineCount: 1,
    confidence: 0.9,
  }));
  assert.equal(snapScoreBox([0.1, 0.15, 0.9, 0.7], fragments).reason, "sparse-score-block-fragments");

  const offsetBlock = { box: [0.2, 0.32, 0.8, 0.5], confidence: 0.9 };
  assert.equal(snapScoreBox([0.2, 0.1, 0.8, 0.4], [offsetBlock]).reason, "center-shift-over-threshold");
});

// --- textbook registry and source checks ------------------------------------

t("教材册目：发布小学九册与初中六册", () => {
  assert.deepEqual(BOOK_REGISTRY.map((book) => book.key), [
    "g1s1", "g1s2", "g2s1", "g2s2", "g3s1", "g3s2", "g4s1", "g5s1", "g6s1",
    "g7s1", "g7s2", "g8s1", "g8s2", "g9s1", "g9s2",
  ]);
  assert.deepEqual(PUBLISHED_BOOK_KEYS, [
    "g1s1", "g1s2", "g2s1", "g2s2", "g3s1", "g3s2", "g4s1", "g5s1", "g6s1",
    "g7s1", "g7s2", "g8s1", "g8s2", "g9s1", "g9s2",
  ]);
  assert.equal(BOOK_REGISTRY.filter((book) => book.published && book.stage === "小学").length, 9);
  assert.equal(BOOK_REGISTRY.filter((book) => book.published && book.stage === "初中").length, 6);
  assert.ok(BOOK_REGISTRY.every((book) => book.stage && book.grade && book.semester && book.shortName && book.fullName));
});

t("小学教材图标名：照录已核对的活动类型", () => {
  for (const mode of ["唱歌", "聆听", "演奏", "音乐游戏", "情境表演", "能力进阶", "演唱", "欣赏", "知识与技能", "编创与展示"]) {
    assert.equal(TEXTBOOK_MODES[mode], "学习活动", `${mode} 应作为教材学习活动登记`);
  }
});

t("教材源校验：合法源文件统计单元、作品、谱例和事实层级", () => {
  const result = validateTextbookSource(textbookSourceFixture(), { book: BOOK_BY_KEY.get("g1s1") });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.stats, { units: 1, works: 2, scores: 1 });
  assert.deepEqual(result.layers, { 明: 1, 谱: 1, 归: 1, 补: 1 });
});

t("教材源校验：错误中文定位并检查层级、页码、单元、活动、谱框和重名", () => {
  const sourceText = [
    "export default {",
    ' key: "g1s1",',
    " units: [",
    '   { no: 1, name: "第一单元 好朋友", page: 999, facts: [["主题", "朋友", null, "未知", 1]] },',
    " ],",
    " works: [",
    '   { unit: 9, name: "《重复曲目》", page: 2, mode: "不认识", scores: [[2, -0.1, 0, 1.1, 1]] },',
    '   { unit: 1, name: "重复曲目", page: 2, mode: "唱歌", scores: [] },',
    " ], concepts: [], people: [], tasks: [],",
    "};",
  ].join("\n");
  const source = textbookSourceFixture({
    units: [{ no: 1, name: "第一单元 好朋友", page: 999, facts: [["主题", "朋友", null, "未知", 1]] }],
    works: [
      { unit: 9, name: "《重复曲目》", page: 2, mode: "不认识", scores: [[2, -0.1, 0, 1.1, 1]] },
      { unit: 1, name: "重复曲目", page: 2, mode: "唱歌", scores: [] },
    ],
    concepts: [], people: [], tasks: [],
  });
  const result = validateTextbookSource(source, { book: BOOK_BY_KEY.get("g1s1"), sourceText });
  assert.ok(result.errors.some((error) => error.includes("层级“未知”非法")));
  assert.ok(result.errors.some((error) => error.includes("页码超出全册范围")));
  assert.ok(result.errors.some((error) => error.includes("引用了不存在的单元 9")));
  assert.ok(result.errors.some((error) => error.includes("活动类型“不认识”未登记")));
  assert.ok(result.errors.some((error) => error.includes("坐标必须是 0 到 1 之间的数字")));
  assert.ok(result.errors.some((error) => error.includes("作品重名")));
  assert.ok(result.errors.every((error) => /^第 \d+ 行：/.test(error)));
  assert.ok(result.errors.some((error) => error.startsWith("第 4 行：") && error.includes("页码超出")));
});

// --- routing.ts ---------------------------------------------------------------

/** 往返必须无损的路由集合。 */
const ROUND_TRIP = [
  { name: "home", route: { view: "home" } },
  { name: "assistant", route: { view: "assistant" } },
  { name: "research", route: { view: "research" } },
  { name: "import", route: { view: "import" } },
  { name: "graph+节点", route: { view: "graph", node: "CAN_x" } },
  { name: "records（只有册）", route: { view: "records", book: "g7s1" } },
  { name: "records（册与作品）", route: { view: "records", book: "g7s1", work: "歌唱祖国" } },
  { name: "lesson+作品", route: { view: "lesson", work: "歌唱祖国" } },
  { name: "work+作品", route: { view: "work", work: "义勇军进行曲" } },
  { name: "湘艺课页保留册别", route: { view: "lesson", book: "xy-g8s1", work: "大海啊，故乡" } },
  { name: "湘艺作品页保留册别", route: { view: "work", book: "xy-g7s1", work: "大海啊故乡" } },
  { name: "compose", route: { view: "compose" } },
  { name: "ear", route: { view: "ear" } },
];

for (const { name, route } of ROUND_TRIP) {
  t(`往返：${name}`, () => {
    assert.deepEqual(parseRoute(formatRoute(route)), route, `路由 ${JSON.stringify(route)} 往返失真`);
  });
}

// --- lab/heptatonic.ts --------------------------------------------------------

const EXPECTED_HEPTATONIC_INTERVALS = {
  qingyue: [0, 2, 4, 5, 7, 9, 11],
  yayue: [0, 2, 4, 6, 7, 9, 11],
  yanyue: [0, 2, 4, 5, 7, 9, 10],
};

t("七声音阶半音数：清乐（下徵音阶 · 新音阶）", () => {
  const scale = HEPTATONIC_MODES.qingyue;
  assert.equal(scale.name, "清乐");
  assert.match(scale.alias, /下徵音阶.*新音阶/);
  assert.deepEqual(scale.notes.map((note) => note.semitone), EXPECTED_HEPTATONIC_INTERVALS.qingyue);
  assert.deepEqual(scale.notes.filter((note) => note.altered).map((note) => note.name), ["清角", "变宫"]);
});

t("七声音阶半音数：雅乐（正声音阶 · 古音阶）", () => {
  const scale = HEPTATONIC_MODES.yayue;
  assert.equal(scale.name, "雅乐");
  assert.match(scale.alias, /正声音阶.*古音阶/);
  assert.deepEqual(scale.notes.map((note) => note.semitone), EXPECTED_HEPTATONIC_INTERVALS.yayue);
  assert.deepEqual(scale.notes.filter((note) => note.altered).map((note) => note.name), ["变徵", "变宫"]);
});

t("七声音阶半音数：燕乐（清商音阶 · 俗乐音阶）", () => {
  const scale = HEPTATONIC_MODES.yanyue;
  assert.equal(scale.name, "燕乐");
  assert.equal(scale.alias, "清商音阶 · 俗乐音阶");
  assert.deepEqual(scale.notes.map((note) => note.semitone), EXPECTED_HEPTATONIC_INTERVALS.yanyue);
  assert.deepEqual(scale.notes.filter((note) => note.altered).map((note) => note.name), ["清角", "闰"]);
});

t("偏音关系：清角=5、变徵=6、变宫=11、闰=10 半音", () => {
  const noteAt = (mode, name) => HEPTATONIC_MODES[mode].notes.find((note) => note.name === name)?.semitone;
  assert.equal(noteAt("qingyue", "清角"), 5);
  assert.equal(noteAt("yayue", "变徵"), 6);
  assert.equal(noteAt("qingyue", "变宫"), 11);
  assert.equal(noteAt("yanyue", "闰"), 10);
});

t("十二音高圆盘：移宫后偏音仍落在正确半音位置", () => {
  assert.equal(CHROMATIC_PITCH_NAMES.length, 12);
  assert.equal(transposePitchClass(2, HEPTATONIC_MODES.qingyue.notes.find((note) => note.name === "清角").semitone), 7);
  assert.equal(transposePitchClass(2, HEPTATONIC_MODES.yayue.notes.find((note) => note.name === "变徵").semitone), 8);
  assert.equal(transposePitchClass(2, HEPTATONIC_MODES.yanyue.notes.find((note) => note.name === "闰").semitone), 0);
});

t("律盘：顺时针拖动使宫位下移半音，并在十二音位内循环", () => {
  assert.equal(transposeTonicFromDrag(0, 30), 11);
  assert.equal(transposeTonicFromDrag(11, -30), 0);
  assert.equal(transposeTonicFromDrag(4, 360), 4);
  assert.equal(normalizePitchClass(-1), 11);
});

t("律盘：五声自编走句上行、经过高八度宫音并回到宫", () => {
  const phrase = makeLupanPhrase([
    { name: "宫", degree: "1", semitone: 0 },
    { name: "商", degree: "2", semitone: 2 },
    { name: "角", degree: "3", semitone: 4 },
    { name: "徵", degree: "5", semitone: 7 },
    { name: "羽", degree: "6", semitone: 9 },
  ], 60, true);
  assert.deepEqual(phrase.map((note) => note.midi), [60, 62, 64, 67, 69, 72, 67, 64, 62, 60]);
  assert.equal(phrase[5].octave, true);
  assert.equal(phrase.at(-1)?.name, "宫");
});

t("律盘：七声示范走句保留全部偏音并回到宫", () => {
  const phrase = makeLupanPhrase(HEPTATONIC_MODES.qingyue.notes, 60, false);
  assert.equal(phrase.length, 15);
  assert.deepEqual(phrase.filter((note) => note.altered).map((note) => note.name), ["清角", "变宫", "变宫", "清角"]);
  assert.equal(phrase[7].midi, 72);
  assert.equal(phrase.at(-1)?.midi, 60);
});

t("七声音阶示例走句：一组上行、八度宫音与完整下行", () => {
  const phrase = heptatonicPhrase("qingyue", 62);
  assert.equal(phrase.length, 15);
  assert.deepEqual(phrase.map((note) => note.midi), [62, 64, 66, 67, 69, 71, 73, 74, 73, 71, 69, 67, 66, 64, 62]);
  assert.equal(phrase[7].name, "宫");
});

t("往返：home 的 format 是空串", () => {
  assert.equal(formatRoute({ view: "home" }), "");
});

t("中文与特殊字符：空格、·、括号、&、/、#、% 往返不丢失", () => {
  const names = [
    "春 游",
    "黄河之滨·晨",
    "春之歌（第二乐章）",
    "A&B 合唱",
    "春之歌/第二乐章",
    "C# 调性探究",
    "50% 速度练习",
  ];
  for (const work of names) {
    const route = { view: "lesson", work };
    assert.deepEqual(parseRoute(formatRoute(route)), route, `作品名「${work}」往返失真`);
  }
});

t("中文与特殊字符：records 详情路由往返保留册别与作品名", () => {
  const names = ["歌唱祖国", "春 游", "黄河之滨·晨", "春之歌（第二乐章）", "A&B 合唱", "春之歌/第二乐章", "C# 调性探究", "50% 速度练习"];
  for (const work of names) {
    const route = { view: "records", book: "g7s1", work };
    assert.deepEqual(parseRoute(formatRoute(route)), route, `作品名「${work}」的 records 路由往返失真`);
  }
});

t("路由：records 多段作品名保留全部路径段", () => {
  assert.deepEqual(
    parseRoute("#/records/g7s1/春之歌/第二乐章"),
    { view: "records", book: "g7s1", work: "春之歌/第二乐章" },
  );
});

t("路由：花城版（hc-）与苏少版（ss-）课页和作品页保留册别", () => {
  assert.deepEqual(parseRoute(formatRoute({ view: "lesson", book: "hc-g7s1", work: "歌唱祖国" })), { view: "lesson", book: "hc-g7s1", work: "歌唱祖国" });
  assert.deepEqual(parseRoute(formatRoute({ view: "work", book: "hc-g7s1", work: "歌唱祖国" })), { view: "work", book: "hc-g7s1", work: "歌唱祖国" });
  assert.deepEqual(parseRoute(formatRoute({ view: "lesson", book: "ss-g1s1", work: "快乐的音乐娃" })), { view: "lesson", book: "ss-g1s1", work: "快乐的音乐娃" });
  assert.deepEqual(parseRoute(formatRoute({ view: "work", book: "ss-g2s2", work: "向国歌致敬" })), { view: "work", book: "ss-g2s2", work: "向国歌致敬" });
});

t("路由：畸形百分号编码不抛出 URIError", () => {
  assert.doesNotThrow(() => parseRoute("#/lesson/ss-g1s1/%E6%AD%8C%E5%94"));
  assert.deepEqual(parseRoute("#/lesson/ss-g1s1/100%"), { view: "lesson", book: "ss-g1s1", work: "100%" });
});

t("中文与特殊字符：书名号会被 bare() 剥掉（锁定现行设计行为）", () => {
  // routing.ts 头注释明确 work 字段是不带《》的裸标题，因此带书名号的输入
  // 会得到剥壳结果——这是设计行为而非 bug，测试把它钉住。
  const route = { view: "lesson", work: "《歌唱祖国》" };
  assert.deepEqual(parseRoute(formatRoute(route)), { view: "lesson", work: "歌唱祖国" });
});

t("旧链接兼容：?view=records&book=g7s1", () => {
  assert.deepEqual(parseRoute("", "?view=records&book=g7s1"), { view: "records", book: "g7s1" });
});

t("旧链接兼容：?view=lesson&work=歌唱祖国（含 URL 编码形式）", () => {
  const expected = { view: "lesson", work: "歌唱祖国" };
  assert.deepEqual(parseRoute("", "?view=lesson&work=歌唱祖国"), expected);
  assert.deepEqual(parseRoute("", `?view=lesson&work=${encodeURIComponent("歌唱祖国")}`), expected);
});

t("旧链接兼容：?view=graph&node=CAN_x", () => {
  assert.deepEqual(parseRoute("", "?view=graph&node=CAN_x"), { view: "graph", node: "CAN_x" });
});

t("旧链接兼容：音乐地图、音乐时光机进入取代它们的工具", () => {
  assert.deepEqual(parseRoute("#/atlas"), { view: "compose" });
  assert.deepEqual(parseRoute("#/timeline/extra"), { view: "ear" });
  assert.deepEqual(parseRoute("", "?view=timeline"), { view: "ear" });
  assert.deepEqual(parseRoute("", "?view=atlas"), { view: "compose" });
});

t("旧链接兼容：旧 work 参数同样会被剥书名号", () => {
  assert.deepEqual(parseRoute("", "?view=work&work=《歌唱祖国》"), { view: "work", work: "歌唱祖国" });
});

t("练唱码：课页规整网址时保留 ?student=1（已印出的二维码要继续能用）", () => {
  const route = parseRoute("#/lesson/g7s1/%E6%AD%8C%E5%94%B1%E7%A5%96%E5%9B%BD", "?student=1");
  assert.deepEqual(route, { view: "lesson", book: "g7s1", work: "歌唱祖国" });
  assert.equal(studentSearch(route, "?student=1"), "?student=1");
  assert.equal(studentSearch({ view: "lesson", work: "歌唱祖国" }, "?student=1&from=singlemessage"), "?student=1");
});

t("练唱码：其他参数、非课页和 student≠1 都不保留", () => {
  assert.equal(studentSearch({ view: "lesson", work: "歌唱祖国" }, ""), "");
  assert.equal(studentSearch({ view: "lesson", work: "歌唱祖国" }, "?student=0"), "");
  assert.equal(studentSearch({ view: "lesson", work: "歌唱祖国" }, "?view=lesson&work=歌唱祖国"), "");
  assert.equal(studentSearch({ view: "records", book: "g7s1" }, "?student=1"), "");
  assert.equal(studentSearch(HOME_ROUTE, "?student=1"), "");
});

t("旧链接兼容：未知 view 回退 home", () => {
  assert.deepEqual(parseRoute("", "?view=nope&work=x"), HOME_ROUTE);
});

t("旧链接兼容：lesson 不带 work 回退 records", () => {
  assert.deepEqual(parseRoute("", "?view=lesson"), { view: "records" });
});

t("容错：#/nope 回退 home", () => {
  assert.deepEqual(parseRoute("#/nope"), HOME_ROUTE);
});

t("容错：空井号、#、#/ 回退 home", () => {
  assert.deepEqual(parseRoute(""), HOME_ROUTE);
  assert.deepEqual(parseRoute("#"), HOME_ROUTE);
  assert.deepEqual(parseRoute("#/"), HOME_ROUTE);
});

t("容错：#/records/不存在的册 仍解析为 records 路由（现行代码不校验册号）", () => {
  assert.deepEqual(parseRoute("#/records/不存在的册"), { view: "records", book: "不存在的册" });
});

t("容错：records 直链中的不存在作品保留原路由", () => {
  const route = { view: "records", book: "g7s1", work: "不存在的作品" };
  assert.deepEqual(parseRoute("#/records/g7s1/%E4%B8%8D%E5%AD%98%E5%9C%A8%E7%9A%84%E4%BD%9C%E5%93%81"), route);
  assert.equal(formatRoute(parseRoute(formatRoute(route))), formatRoute(route));
});

t("返回路由：作品详情保留当前册别", () => {
  const detail = parseRoute("#/records/g7s1/%E6%AD%8C%E5%94%B1%E7%A5%96%E5%9B%BD");
  assert.deepEqual(detail, { view: "records", book: "g7s1", work: "歌唱祖国" });
  const bookRoute = formatRoute({ view: "records", book: detail.book });
  assert.equal(bookRoute, "#/records/g7s1");
  assert.deepEqual(parseRoute(bookRoute), { view: "records", book: "g7s1" });
});

t("容错：#/lesson 不带作品回退 records", () => {
  assert.deepEqual(parseRoute("#/lesson"), { view: "records" });
});

t("容错：井号里的多余段会拼回详情（现行行为）", () => {
  assert.deepEqual(parseRoute("#/graph/CAN_x/extra"), { view: "graph", node: "CAN_x/extra" });
});

t("records 默认册改为七上且不改图谱使用的全局默认册", () => {
  const page = readFileSync(path.join(repoRoot, "app", "page.tsx"), "utf8");
  const types = readFileSync(path.join(repoRoot, "app", "lib", "app", "types.ts"), "utf8");
  assert.match(page, /const \[recordsBook, setRecordsBook\] = useState\("g7s1"\)/);
  assert.match(types, /DEFAULT_BOOK_KEY\s*=\s*"g8s2"/);
});

t("幂等与稳定：format(parse(format(route))) 等于 format(route)", () => {
  for (const { route } of ROUND_TRIP) {
    const once = formatRoute(route);
    assert.equal(formatRoute(parseRoute(once)), once, `路由 ${JSON.stringify(route)} 的 format 不稳定`);
  }
});

t("幂等与稳定：format 不产生双 #、不以 / 结尾", () => {
  for (const { route } of ROUND_TRIP) {
    const hash = formatRoute(route);
    assert.ok(!hash.includes("##"), `路由 ${JSON.stringify(route)} 产生双 #`);
    assert.ok(hash === "" || !hash.endsWith("/"), `路由 ${JSON.stringify(route)} 以 / 结尾`);
  }
});

// --- unit-data.ts -------------------------------------------------------------

t("页码：教材第N页 → N", () => {
  assert.equal(getPrintedPage([{ title: "教材第12页" }]), 12);
});

t("页码：只有「教材前置页」→ null", () => {
  assert.equal(getPrintedPage([{ title: "教材前置页" }]), null);
});

t("页码：多个 media 取第一个有页码的", () => {
  assert.equal(getPrintedPage([{ title: "封面" }, { title: "教材第34页" }, { title: "教材第56页" }]), 34);
});

t("页码：无 media / 无标题 → null", () => {
  assert.equal(getPrintedPage(), null);
  assert.equal(getPrintedPage([]), null);
  assert.equal(getPrintedPage([{ title: "谱例图片" }]), null);
});

t("谱例：getScoreMedia 只保留 score 且保持原顺序", () => {
  const media = [
    { kind: "audio", url: "a.mp3" },
    { kind: "score", url: "s1.png" },
    { kind: "score", url: "s2.png" },
    { kind: "video", url: "v.mp4" },
  ];
  const result = getScoreMedia(media);
  assert.deepEqual(
    result.map((asset) => asset.url),
    ["s1.png", "s2.png"],
  );
  assert.deepEqual(getScoreMedia([{ kind: "audio", url: "a.mp3" }]), []);
  assert.deepEqual(getScoreMedia(), []);
});

t("备课册别：只取本册的谱例和事实，保留通用资料", () => {
  const seven = { kind: "score", url: "media/scores/g7s1/song.webp" };
  const four = { kind: "score", url: "media/scores/g4s1/song.webp" };
  const shared = { kind: "score", url: "media/shared/song.webp" };
  assert.deepEqual(getScoreMedia([seven, four, shared], "g4s1"), [four, shared]);
  assert.deepEqual(getScoreMedia([seven, four, shared], "g7s1"), [seven, shared]);
  assert.equal(matchesBookScope("g4s1", ["g7s1"]), false);
  assert.equal(matchesBookScope("g4s1", ["g7s1", "g4s1"]), true);
  assert.equal(matchesBookScope("g4s1", undefined), true);
});

t("重点曲目：有「教材标注」谓语 → true", () => {
  assert.equal(isStarredWork([{ predicate: "教材标注" }]), true);
  assert.equal(isStarredWork([{ predicate: "其他" }, { predicate: "教材标注" }]), true);
});

t("重点曲目：无「教材标注」谓语 → false", () => {
  assert.equal(isStarredWork([]), false);
  assert.equal(isStarredWork([{ predicate: "教材备注" }]), false);
});

t("旋律：hasMelody 对空数组 / 缺键为 false", () => {
  const melodies = { a: [1, 2], b: [] };
  assert.equal(hasMelody("a", melodies), true);
  assert.equal(hasMelody("b", melodies), false);
  assert.equal(hasMelody("missing", melodies), false);
});

t("任务解析：模仿《斗笠舞》动作（涉及《斗笠舞》；练习重点：舞蹈律动）", () => {
  assert.deepEqual(parseUnitTask("模仿《斗笠舞》动作（涉及《斗笠舞》；练习重点：舞蹈律动）"), {
    text: "模仿《斗笠舞》动作",
    works: ["《斗笠舞》"],
    focus: ["舞蹈律动"],
  });
});

t("任务解析：多个重点用「、」分隔", () => {
  const task = parseUnitTask("聆听歌曲（涉及《歌唱祖国》；练习重点：旋律、节奏）");
  assert.deepEqual(task.focus, ["旋律", "节奏"]);
});

t("任务解析：重点里含书名号不被拆开", () => {
  const task = parseUnitTask("欣赏歌曲（涉及《义勇军进行曲》；练习重点：分析《义勇军进行曲》的进行曲风格）");
  assert.deepEqual(task.focus, ["分析《义勇军进行曲》的进行曲风格"]);
});

t("任务解析：只有练习重点、没有涉及 → focus 正常解析（变异 d 靠它抓）", () => {
  const task = parseUnitTask("演唱歌曲（练习重点：节奏）");
  assert.deepEqual(task, { text: "演唱歌曲", works: [], focus: ["节奏"] });
});

t("任务解析：无括号 → 原文返回、works/focus 为空", () => {
  assert.deepEqual(parseUnitTask("聆听歌曲"), { text: "聆听歌曲", works: [], focus: [] });
});

t("任务解析：作品去重", () => {
  const task = parseUnitTask("对比聆听（涉及《歌唱祖国》《歌唱祖国》）");
  assert.deepEqual(task.works, ["《歌唱祖国》"]);
});

t("任务解析：兼容逗号 / 分号分隔的重点", () => {
  const task = parseUnitTask("聆听歌曲（涉及《a》；练习重点：旋律，节奏；力度）");
  assert.deepEqual(task.focus, ["旋律", "节奏", "力度"]);
});

t("任务解析：现行代码不会从正文提取《中国》《歌唱祖国》（锁定现行行为，见回报「疑似缺陷」）", () => {
  // 任务单期望「对比《中国》与《歌唱祖国》的音乐风格」解析出两个作品名，但
  // 现行实现只在（涉及…）后缀里找作品名；这里锁定现行行为并记入疑似缺陷。
  assert.deepEqual(parseUnitTask("对比《中国》与《歌唱祖国》的音乐风格"), {
    text: "对比《中国》与《歌唱祖国》的音乐风格",
    works: [],
    focus: [],
  });
});

// --- supplementary work-year pipeline ---------------------------------------

const YEAR_SUPPLEMENT_MANIFEST = [
  { id: "TEST_WORK_FOUND", name: "《测试作品甲》" },
  { id: "TEST_WORK_TRADITIONAL", name: "《测试作品乙》" },
  { id: "TEST_WORK_NOT_FOUND", name: "《测试作品丙》" },
];
const YEAR_SUPPLEMENT_SOURCE_A = {
  title: "作品资料页",
  url: "https://example.org/work-a",
  publisher: "音乐资料库",
};
const YEAR_SUPPLEMENT_SOURCE_B = {
  title: "馆藏目录",
  url: "https://example.org/catalog-b",
  publisher: "公共图书馆",
};
const YEAR_SUPPLEMENT_RESULTS = [
  [
    {
      id: "TEST_WORK_FOUND",
      name: "《测试作品甲》",
      status: "found",
      event: "作品形成",
      yearText: "20 世纪前期",
      yearRange: [1900, 1949],
      subject: "作品创作",
      sources: [YEAR_SUPPLEMENT_SOURCE_A],
      confidence: "medium",
      note: "交叉核对来源。",
    },
    {
      id: "TEST_WORK_TRADITIONAL",
      name: "《测试作品乙》",
      status: "traditional",
      event: "传统曲目",
      yearText: "传统佳美兰曲目",
      yearRange: null,
      subject: "曲目流传",
      sources: [YEAR_SUPPLEMENT_SOURCE_B],
      confidence: 0.72,
      note: null,
    },
  ],
  [
    {
      id: "TEST_WORK_FOUND",
      name: "《测试作品甲》",
      status: "found",
      event: "作品形成",
      yearText: "20 世纪前期",
      yearRange: [1900, 1949],
      subject: "作品创作",
      sources: [YEAR_SUPPLEMENT_SOURCE_B],
      confidence: "medium",
      note: "交叉核对来源。",
    },
    {
      id: "TEST_WORK_NOT_FOUND",
      name: "《测试作品丙》",
      status: "not_found",
      event: null,
      yearText: null,
      yearRange: null,
      subject: null,
      sources: [],
      confidence: "low",
      note: "暂未找到可靠年代来源。",
    },
  ],
];

function hashTextbookData() {
  const dataRoot = path.join(repoRoot, "public", "data");
  const protectedPaths = ["books", "details", "evidence"];
  const files = [];
  const visit = (absolutePath) => {
    for (const entry of readdirSync(absolutePath, { withFileTypes: true })) {
      const childPath = path.join(absolutePath, entry.name);
      if (entry.isDirectory()) visit(childPath);
      else if (entry.isFile()) files.push(childPath);
    }
  };
  for (const relativePath of protectedPaths) {
    const absolutePath = path.join(dataRoot, relativePath);
    if (relativePath.endsWith(".json")) files.push(absolutePath);
    else visit(absolutePath);
  }
  const hash = createHash("sha256");
  for (const file of files.sort((left, right) => left < right ? -1 : left > right ? 1 : 0)) {
    hash.update(path.relative(dataRoot, file));
    hash.update("\0");
    hash.update(readFileSync(file));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function yearSupplementFixture() {
  return mergeYearSupplement(YEAR_SUPPLEMENT_RESULTS, {
    manifest: YEAR_SUPPLEMENT_MANIFEST,
  });
}

t("年代补充：合并与序列化对批次顺序保持确定", () => {
  const forward = yearSupplementFixture();
  const reversed = mergeYearSupplement(
    YEAR_SUPPLEMENT_RESULTS.slice().reverse().map((group) => group.slice().reverse()),
    { manifest: YEAR_SUPPLEMENT_MANIFEST },
  );
  assert.equal(serializeYearSupplement(forward), serializeYearSupplement(reversed));
  assert.deepEqual(missingManifestIds(forward, YEAR_SUPPLEMENT_MANIFEST), []);
});

t("年代补充：保留 not_found 状态且不带年代", () => {
  const record = yearSupplementFixture().find((work) => work.id === "TEST_WORK_NOT_FOUND");
  assert.ok(record);
  assert.equal(record.status, "not_found");
  assert.equal(record.yearText, null);
  assert.equal(record.yearRange, null);
});

t("年代补充：每条记录保留完整字段、出处与置信度", () => {
  const records = yearSupplementFixture();
  const expectedKeys = [
    "id",
    "name",
    "status",
    "event",
    "yearText",
    "yearRange",
    "subject",
    "sources",
    "confidence",
    "note",
    "kind",
    "label",
  ];
  assert.deepEqual(Object.keys(records[0]), expectedKeys);
  const testWork = records.find((work) => work.id === "TEST_WORK_FOUND");
  assert.ok(testWork);
  assert.equal(testWork.kind, "supplement");
  assert.equal(testWork.label, "补充资料（非教材）");
  assert.equal(testWork.confidence, "medium");
  assert.deepEqual(testWork.sources, [YEAR_SUPPLEMENT_SOURCE_A, YEAR_SUPPLEMENT_SOURCE_B]);
  assert.deepEqual(Object.keys(testWork.sources[0]), ["title", "url", "publisher"]);
});

t("年代补充：写入源数据与发布数据不改教材数据且字节稳定", async () => {
  const records = yearSupplementFixture();
  const before = hashTextbookData();
  const scratch = mkdtempSync(
    path.join(process.env.TEMP ?? tmpdir(), "yapu-year-supplement-test-"),
  );
  try {
    const sourcePath = path.join(scratch, "source", "work-years.json");
    const publicPath = path.join(scratch, "public", "work-years.json");
    const first = await writeYearSupplementFiles(records, { sourcePath, publicPath });
    const second = await writeYearSupplementFiles(records, { sourcePath, publicPath });
    assert.equal(first, second);
    assert.equal(readFileSync(sourcePath, "utf8"), readFileSync(publicPath, "utf8"));
    assert.equal(readFileSync(sourcePath, "utf8"), serializeYearSupplement(records));
    assert.equal(hashTextbookData(), before);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

// --- 人物生卒年补充（people-lifetime） ----------------------------------------

const PEOPLE_MANIFEST = [
  "TEST_PEOPLE_FOUND",
  "TEST_PEOPLE_PARTIAL",
  "TEST_PEOPLE_LOW",
  "TEST_PEOPLE_NOT_FOUND",
  "TEST_PEOPLE_NOT_PERSON",
].map((id) => ({ id, name: `《${id}》` }));

function peopleLifetimeFixture() {
  const source = {
    title: "人物词条（示例）",
    url: "https://bkso.baidu.com/item/测试人物",
    publisher: "百度百科",
  };
  return mergePeopleLifetime(
    [
      [
        { id: "TEST_PEOPLE_FOUND", name: "《TEST_PEOPLE_FOUND》", status: "found", born: 1905, died: 1945, lifetimeText: "1905—1945", subject: "代表作核对", sources: [source], confidence: "high", note: null },
        { id: "TEST_PEOPLE_PARTIAL", name: "《TEST_PEOPLE_PARTIAL》", status: "partial", born: 1938, died: null, lifetimeText: "1938—", subject: "代表作核对", sources: [source], confidence: "medium", note: "在世" },
        { id: "TEST_PEOPLE_LOW", name: "《TEST_PEOPLE_LOW》", status: "partial", born: 1941, died: null, lifetimeText: "1941—", subject: "代表作核对", sources: [source], confidence: "low", note: "无法核实" },
        { id: "TEST_PEOPLE_NOT_FOUND", name: "《TEST_PEOPLE_NOT_FOUND》", status: "not_found", born: null, died: null, lifetimeText: null, subject: null, sources: [], confidence: "low", note: "查不到" },
        { id: "TEST_PEOPLE_NOT_PERSON", name: "《TEST_PEOPLE_NOT_PERSON》", status: "not_person", born: null, died: null, lifetimeText: null, subject: null, sources: [], confidence: "medium", note: "实为乐团" },
      ],
    ],
    { manifest: PEOPLE_MANIFEST },
  );
}

t("人物补充：合并与序列化对批次顺序保持确定", () => {
  const forward = peopleLifetimeFixture();
  const reversed = mergePeopleLifetime(
    [peopleLifetimeFixture().slice().reverse()],
    { manifest: PEOPLE_MANIFEST },
  );
  assert.equal(serializePeopleLifetime(forward), serializePeopleLifetime(reversed));
  assert.deepEqual(missingPeopleManifestIds(forward, PEOPLE_MANIFEST), []);
});

t("人物补充：每条记录保留完整字段、kind 与 label", () => {
  const records = peopleLifetimeFixture();
  const expectedKeys = [
    "id",
    "name",
    "status",
    "born",
    "died",
    "lifetimeText",
    "subject",
    "sources",
    "confidence",
    "note",
    "kind",
    "label",
  ];
  assert.deepEqual(Object.keys(records[0]), expectedKeys);
  const found = records.find((person) => person.id === "TEST_PEOPLE_FOUND");
  assert.ok(found);
  assert.equal(found.kind, "supplement");
  assert.equal(found.label, "补充资料（非教材）");
  assert.equal(found.born, 1905);
  assert.equal(found.died, 1945);
  assert.deepEqual(Object.keys(found.sources[0]), ["title", "url", "publisher"]);
  const notFound = records.find((person) => person.id === "TEST_PEOPLE_NOT_FOUND");
  assert.equal(notFound.born, null);
  assert.equal(notFound.died, null);
  assert.equal(notFound.lifetimeText, null);
  assert.deepEqual(notFound.sources, []);
});

t("人物补充：写入源数据与发布数据不改教材数据且字节稳定", async () => {
  const records = peopleLifetimeFixture();
  const before = hashTextbookData();
  const scratch = mkdtempSync(
    path.join(process.env.TEMP ?? tmpdir(), "yapu-people-supplement-test-"),
  );
  try {
    const sourcePath = path.join(scratch, "source", "people-lifetime.json");
    const publicPath = path.join(scratch, "public", "people-lifetime.json");
    const first = await writePeopleLifetimeFiles(records, { sourcePath, publicPath });
    const second = await writePeopleLifetimeFiles(records, { sourcePath, publicPath });
    assert.equal(first, second);
    assert.equal(readFileSync(sourcePath, "utf8"), readFileSync(publicPath, "utf8"));
    assert.equal(readFileSync(sourcePath, "utf8"), serializePeopleLifetime(records));
    assert.equal(hashTextbookData(), before);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});

// ---- 课堂教唱助手与教案→课件同步 ----

t("课堂移调：0 半音保持原写法，升降半音正确换算调名", () => {
  assert.equal(transposedKeyLabel("1=G", 67, 0), "1=G");
  assert.equal(transposedKeyLabel("1=G", 67, -2), "1=F（-2半音）");
  assert.equal(transposedKeyLabel("1=C", 60, 2), "1=D（+2半音）");
  assert.equal(transposedKeyLabel("1=C", 60, -1), "1=B（-1半音）");
});

t("课堂预备拍：2/4、3/4、4/4、6/8 拍数与时长准确", () => {
  assert.deepEqual(countInBeatsOf("2/4"), { count: 2, beatLen: 1 });
  assert.deepEqual(countInBeatsOf("3/4"), { count: 3, beatLen: 1 });
  assert.deepEqual(countInBeatsOf("4/4"), { count: 4, beatLen: 1 });
  assert.deepEqual(countInBeatsOf("6/8"), { count: 6, beatLen: 0.5 });
});

t("小节拍区间与循环范围规范化", () => {
  const spans = barBeatSpans([[{ d: 1, b: 1 }, { d: 2, b: 1 }], [{ d: 3, b: 2 }]]);
  assert.deepEqual(spans, [{ start: 0, end: 2 }, { start: 2, end: 4 }]);
  assert.deepEqual(normalizeLoopRange(5, 2, 8), { start: 2, end: 5 });
  assert.deepEqual(normalizeLoopRange(-1, 99, 4), { start: 0, end: 3 });
  assert.equal(normalizeLoopRange(0, 0, 0), null);
});

t("智能备课同步上课模式：正确映射目标、重难点、导入语、提问、作业与板书", () => {
  assert.equal(slideStorageKey("renyin", "g8s1", "W1"), "yapu-reflective:v2:renyin:g8s1:W1");
  const sync = buildSlideSyncFromPlan({
    version: 2,
    workName: "《茉莉花》",
    kind: "sing",
    minutes: 40,
    goals: [
      { area: "审美感知", text: "感受江南民歌委婉细腻的旋律。" },
      { area: "艺术表现", text: "用柔和连贯的声音演唱歌曲。" },
    ],
    focus: { key: "用连贯气息唱好一字多音", hard: "第 5 小节切分节奏与高音衔接" },
    board: "《茉莉花》\n江南民歌 · 柔和连贯",
    homework: "回家把歌曲唱给家人听。",
    stages: [
      {
        key: "motivate",
        name: "情境导入",
        theme: "激发兴趣",
        minutes: 5,
        activities: [
          { id: "a1", title: "情境导入 · 完整初听", text: "教师：出示课题，说导入语——“听一听江南春日的花香。”\n学生：完整聆听。", resources: [] },
        ],
      },
      {
        key: "conflict",
        name: "感知体验",
        theme: "审美感知",
        minutes: 8,
        activities: [
          { id: "a2", title: "初听感受", text: "教师：提问引导。\n提问：歌曲的情绪是怎样的？\n提问：速度是快还是慢？", resources: [] },
        ],
      },
    ],
  }, "2026-11-28T10:50:00.000Z");
  assert.equal(sync.kind, "sing");
  assert.equal(sync.edits["r-goal-0"], "感受江南民歌委婉细腻的旋律。");
  assert.equal(sync.edits["r-focus-key"], "用连贯气息唱好一字多音");
  assert.equal(sync.edits["r-focus-hard"], "第 5 小节切分节奏与高音衔接");
  assert.equal(sync.edits["r-scene"], "听一听江南春日的花香。");
  assert.equal(sync.edits["r-first-0"], "歌曲的情绪是怎样的？");
  assert.equal(sync.edits["r-first-1"], "速度是快还是慢？");
  assert.equal(sync.edits["r-homework"], "回家把歌曲唱给家人听。");
  assert.equal(sync.boardNote, "《茉莉花》\n江南民歌 · 柔和连贯");
});

t("曲式结构进度条：仅按教材 marks 拆出 A/B/A′，无段标时不强行生成乐句导航", () => {
  const bars = Array.from({ length: 12 }, () => [{ d: 1, b: 2 }]);
  const form = buildMelodySections(bars, { 0: "A", 4: "B", 8: "A′" });
  assert.equal(form.kind, "form");
  assert.equal(form.items.length, 3);
  assert.deepEqual(form.items.map((x) => [x.label, x.startBar, x.endBar, x.tone]), [
    ["A", 0, 3, "a"],
    ["B", 4, 7, "b"],
    ["A′", 8, 11, "a"],
  ]);
  assert.equal(buildMelodySections(bars, undefined), null);
});

t("课件调序：applySlideOrder 保底不丢新页，moveSlideKey 边界安全", () => {
  const slides = [{ key: "a" }, { key: "b" }, { key: "c" }, { key: "d" }];
  assert.deepEqual(applySlideOrder(slides, ["c", "a"]).map((s) => s.key), ["c", "a", "b", "d"]);
  assert.deepEqual(moveSlideKey(["a", "b", "c"], 1, -1), ["b", "a", "c"]);
  assert.deepEqual(moveSlideKey(["a", "b", "c"], 0, -1), ["a", "b", "c"]);
  assert.deepEqual(moveSlideKey(["a", "b", "c"], 2, 1), ["a", "b", "c"]);
});

t("备课包导入导出：往返保真、过滤非法图片协议并拒绝损坏 JSON", () => {
  const raw = serializeLessonPrepPack({
    workId: "W001",
    workName: "《歌唱祖国》",
    model: "regular",
    exportedAt: "2026-11-28T12:00:00.000Z",
    saved: {
      kind: "sing",
      hidden: ["r-warmup"],
      edits: { "r-scene": "听一听进行曲的步伐" },
      boardNote: "ABA 三部曲式",
      compact: true,
      order: ["r-cover", "custom-1"],
      customSlides: [
        { id: "1", title: "拓展图", body: "对比节奏", imageDataUrl: "data:image/webp;base64,AAAA" },
        { id: "2", title: "恶意图", body: "过滤掉", imageDataUrl: "javascript:alert(1)" },
      ],
    },
  });
  const ok = parseLessonPrepPack(raw);
  assert.equal(ok.ok, true);
  assert.equal(ok.pack.workId, "W001");
  assert.equal(ok.pack.model, "regular");
  assert.deepEqual(ok.pack.saved.hidden, ["r-warmup"]);
  assert.equal(ok.pack.saved.edits?.["r-scene"], "听一听进行曲的步伐");
  assert.equal(ok.pack.saved.compact, true);
  assert.equal(ok.pack.saved.customSlides?.length, 2);
  assert.equal(ok.pack.saved.customSlides?.[0].imageDataUrl, "data:image/webp;base64,AAAA");
  assert.equal(ok.pack.saved.customSlides?.[1].imageDataUrl, undefined);

  assert.equal(parseLessonPrepPack("not-json").ok, false);
  assert.equal(parseLessonPrepPack('{"format":"other","version":1,"saved":{}}').ok, false);

  const scorePack = parseLessonPrepPack(serializeLessonPrepPack({ workId: "W2", workName: "《茉莉花》", model: "score", saved: {} }));
  assert.equal(scorePack.ok, true);
  assert.equal(scorePack.pack.model, "score");
});

t("教室手势与本地音视频角色推断：水平滑页阈值准确，原曲/伴奏/视频自动分类", () => {
  assert.equal(detectHorizontalSwipe(-90, 12, 220), 1);
  assert.equal(detectHorizontalSwipe(95, -18, 300), -1);
  assert.equal(detectHorizontalSwipe(-40, 5, 180), 0);
  assert.equal(detectHorizontalSwipe(-100, 80, 200), 0);
  assert.equal(detectHorizontalSwipe(-120, 10, 1200), 0);

  assert.equal(inferMediaRole("歌唱祖国-交响伴奏.mp3", "audio"), "accomp");
  assert.equal(inferMediaRole("歌唱祖国-童声合唱.mp3", "audio"), "original");
  assert.equal(inferMediaRole("音乐会现场.mp4", "video"), "video");
});

t("OOXML PPTX 导出：生成合法 ZIP/PresentationML，含演讲者备注、内嵌图片与 XML 特殊字符转义", () => {
  // 1x1 透明 PNG
  const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  const bytes = buildPptxBytes({
    workName: "《歌唱祖国》",
    slides: [
      { isCover: true, stage: "motivate", kicker: "七年级上册", title: "《歌唱祖国》", subtitle: "歌唱课 · 常规课", bullets: ["词曲：王莘", "2/4 拍 & 弱起 <重点>"], notes: "教学重点：唱出雄壮感 & 把握弱起" },
      { stage: "construct", kicker: "自定义页", title: "节奏与图文对比", bullets: ["附点节奏 X. X"], imageDataUrl: tinyPng, notes: "提醒第 1 小节弱起" },
    ],
  });
  // ZIP 本地文件头 magic PK\x03\x04 与 EOCD magic PK\x05\x06
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4B);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  const text = new TextDecoder("utf-8").decode(bytes);
  assert.ok(text.includes("[Content_Types].xml"));
  assert.ok(text.includes("ppt/presentation.xml"));
  assert.ok(text.includes("ppt/slides/slide1.xml"));
  assert.ok(text.includes("ppt/slides/slide2.xml"));
  assert.ok(text.includes("ppt/notesSlides/notesSlide1.xml"));
  assert.ok(text.includes("ppt/media/image1.png"));
  assert.ok(text.includes("2/4 拍 &amp; 弱起 &lt;重点&gt;"));
  assert.ok(text.includes("教学重点：唱出雄壮感 &amp; 把握弱起"));

  const planBytes = buildPptxFromPlan({
    version: 2,
    workName: "《茉莉花》",
    kind: "sing",
    minutes: 40,
    goals: [{ area: "审美感知", text: "感受江南民歌的委婉抒情。" }],
    focus: { key: "气息连贯", hard: "一字多音" },
    board: "《茉莉花》\n江南民歌",
    homework: "回家唱给家人听。",
    stages: [{ key: "motivate", name: "情境导入", theme: "激发兴趣", minutes: 5, activities: [{ id: "1", title: "初听", text: "教师引导聆听。", intent: "激发兴趣", resources: [] }] }],
  });
  const planText = new TextDecoder("utf-8").decode(planBytes);
  assert.ok(planText.includes("《茉莉花》"));
  assert.ok(planText.includes("板书设计"));
  assert.ok(planText.includes("设计意图：激发兴趣"));
});

t("视唱/背唱挖空与课堂不重复随机点名", () => {
  assert.equal(maskLyricForRecite("五星", true), "五星");
  assert.equal(maskLyricForRecite("红旗，", false), "＿＿，");
  assert.equal(maskLyricForRecite("五星", true, true), "＿＿");
  assert.equal(maskLyricForRecite(undefined, false), "\u00A0");

  const first = pickNextStudent(3, [1, 3], () => 0);
  assert.deepEqual(first, { picked: 2, reset: false });
  const round2 = pickNextStudent(3, [1, 2, 3], () => 0.4);
  assert.equal(round2.reset, true);
  assert.ok(round2.picked >= 1 && round2.picked <= 3);
});

t("课堂 1–6 升级：原唱伴奏热切、一键给起音、难点四步过关与翻页笔映射", () => {
  // 1. 原唱 ↔ 轻伴唱 ↔ 纯伴奏热切循环与增益
  assert.equal(nextVocalMix("lead"), "soft");
  assert.equal(nextVocalMix("soft"), "accomp");
  assert.equal(nextVocalMix("accomp"), "lead");
  assert.deepEqual(vocalMixGains("lead", true, 2.6), { vocalGain: 1, slowVocalVolume: 0.92, accGain: 2.6 });
  assert.deepEqual(vocalMixGains("lead", false, 2.6), { vocalGain: 1, slowVocalVolume: 0.92, accGain: 0 });
  const accOnly = vocalMixGains("accomp", false, 2.6);
  assert.equal(accOnly.vocalGain, 0);
  assert.equal(accOnly.slowVocalVolume, 0);
  assert.ok(accOnly.accGain > 2.6);

  // 2. 一键给起音与迷你定音键盘
  const spec = pitchCueSpec({
    key: "1=F",
    tonicMidi: 65,
    meter: "2/4",
    bpm: 96,
    bars: [[{ d: 0, b: 0.5 }, { d: 5, b: 0.5, lyric: "太" }, { d: 1, b: 1, o: 1, lyric: "阳" }]],
  }, 0);
  assert.deepEqual(spec.triadMidis, [65, 69, 72]);
  assert.equal(spec.firstNoteMidi, 72);
  assert.ok(spec.firstNoteLabel.includes("5"));
  assert.equal(spec.keys.length, 18);
  assert.ok(spec.keys.some((k) => k.isTonic && k.degreeLabel === "1"));
  assert.ok(spec.keys.some((k) => k.isFirstNote && k.midi === 72));

  // 3. 难点四步过关配置
  const s1 = drillStepConfig("rhythm", 100, true, true);
  assert.equal(s1.rhythmOnly, true);
  assert.equal(s1.countIn, true);
  const s2 = drillStepConfig("slow", 100, true, true);
  assert.equal(s2.vocalRate, 0.75);
  assert.equal(s2.lyricMode, "hide");
  const s4 = drillStepConfig("accomp", 100, true, true);
  assert.equal(s4.vocalMix, "accomp");
  assert.equal(s4.lyricMode, "recite");

  // 4. 翻页笔映射（常规翻页 vs 教唱控制）
  assert.equal(resolveClickerAction("PageDown", "slide", { hasPlayer: true, followActive: false }), "forward");
  assert.equal(resolveClickerAction("PageUp", "slide", { hasPlayer: true, followActive: true }), "back");
  assert.equal(resolveClickerAction("PageDown", "teach", { hasPlayer: false, followActive: false }), "forward");
  assert.equal(resolveClickerAction("PageDown", "teach", { hasPlayer: true, followActive: false }), "toggle-play");
  assert.equal(resolveClickerAction("PageUp", "teach", { hasPlayer: true, followActive: false }), "pitch-cue");
  assert.equal(resolveClickerAction("PageDown", "teach", { hasPlayer: true, followActive: true }), "follow-next");
  assert.equal(resolveClickerAction("PageUp", "teach", { hasPlayer: true, followActive: true }), "follow-repeat");
});

t("教师工作台：平行班批量创建、推进下一课、期末抽签避重、CSV 成绩单与 A4 测验卷", () => {
  const classes = createParallelClasses({
    gradeLabel: "七",
    count: 3,
    bookKey: "g7s1",
    firstWorkName: "歌唱祖国",
    existingNames: ["七（2）班"],
    nowIso: "2026-11-29T00:00:00.000Z",
  });
  assert.deepEqual(classes.map((c) => c.className), ["七（1）班", "七（3）班"]);
  const next = advanceClassToNextLesson(classes[0], ["歌唱祖国", "彩色的中国", "领航"], "2026-11-29T01:00:00.000Z");
  assert.equal(next.workName, "彩色的中国");

  const drawn = pickRandomExamWork(["歌唱祖国", "茉莉花"], "歌唱祖国", () => 0);
  assert.equal(drawn, "茉莉花");

  const csv = exportExamScoresCsv([{
    id: "e1",
    className: "七（1）班",
    studentLabel: "1号 张三",
    bookKey: "g7s1",
    workName: "《歌唱祖国》",
    grade: "优秀",
    comment: "音准稳，弱起准",
    recordedAt: "2026-11-29T02:00:00.000Z",
  }]);
  assert.ok(csv.startsWith("\uFEFF班级,学生/学号"));
  assert.ok(csv.includes("七（1）班,1号 张三,《歌唱祖国》,优秀,音准稳，弱起准"));

  const html = buildExamPaperHtml({
    title: "七年级上册期末音乐测验",
    bookTitle: "人音版七年级上册",
    listeningWorks: ["《歌唱祖国》"],
    questions: [{ prompt: "《歌唱祖国》的拍号是？", options: ["2/4", "3/4", "4/4", "6/8"], answer: "2/4", workName: "《歌唱祖国》" }],
  });
  assert.ok(html.includes("听辨曲目"));
  assert.ok(html.includes("参考答案（教师留存）"));
});

t("动态指挥图式：四类拍号轨迹与连续相位采样准确", () => {
  assert.equal(inferConductingMeter("3/4"), "3/4");
  assert.equal(inferConductingMeter("2/4、4/4"), "2/4");
  assert.equal(inferConductingMeter("6/8"), "6/8");
  assert.equal(inferConductingMeter("散板"), "4/4");
  for (const meter of ["2/4", "3/4", "4/4", "6/8"]) {
    const pat = CONDUCTING_PATTERNS[meter];
    assert.equal(pat.points.length, pat.beats);
    assert.equal(pat.segments.length, pat.beats);
    const d = conductingPathD(meter);
    assert.ok(d.startsWith("M ") && d.includes(" Q "));
    const p0 = sampleConductingPosition(meter, 0);
    assert.equal(p0.beat, 1);
    assert.equal(p0.strength, "强");
    assert.equal(p0.x, pat.points[0].x);
    assert.equal(p0.y, pat.points[0].y);
    const pWrap = sampleConductingPosition(meter, pat.beats + 0.5);
    assert.equal(pWrap.beat, 1);
  }
  assert.equal(CURWEN_SIGNS.length, 8);
  assert.equal(CURWEN_SIGNS[0].midi, 60);
  assert.equal(CURWEN_SIGNS[7].midi, 72);
});

t("自建校歌简谱：中文歌词自动逐字切分、简谱解析与 JSON 往返", () => {
  assert.deepEqual(tokenizeCustomLyrics("校园晨光，照亮~梦想！la"), ["校", "园", "晨", "光", "照", "亮", "~", "梦", "想", "la"]);
  const ok = parseCustomJianpu({
    title: "实验小学校歌",
    key: "1=F",
    meter: "4/4",
    bpm: 100,
    notesText: "1 2 3 5 ｜ 6 5 3 — | 2/ 3/ 5 3 2 | 1 - - 0",
    lyricsText: "朝霞洒满校园草坪歌声响亮",
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.melody.tonicMidi, 65);
  assert.equal(ok.melody.bars.length, 4);
  assert.equal(ok.melody.bars[0][0].lyric, "朝");
  assert.equal(ok.melody.bars[1][2].b, 2);

  const bad = parseCustomJianpu({
    title: "错误示例",
    key: "1=C",
    meter: "4/4",
    bpm: 96,
    notesText: "1 2 X9 | 3 4",
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.error.includes("X9"));

  const rec = makeCustomSongRecord({ title: "校歌测试", key: "1=G", meter: "3/4", bpm: 92, notesText: "1 2 3 | 5 - -", lyricsText: "你好呀啦" });
  const round = parseCustomSongJson(serializeCustomSong(rec));
  assert.equal(round.title, "校歌测试");
  assert.equal(round.key, "1=G");
});

t("U盘离线便携包：生成自包含单文件 HTML 并安全转义脚本注入", () => {
  const escaped = safeEmbedJson({ evil: "</script><img src=x>" });
  assert.ok(!escaped.includes("</script>"));
  const parsed = parseCustomJianpu({
    title: "校歌</script>",
    key: "1=C",
    meter: "4/4",
    bpm: 96,
    notesText: "1 2 3 5 | 6 5 3 -",
    lyricsText: "校园晨光照亮梦想",
  });
  assert.equal(parsed.ok, true);
  const html = buildUsbOfflineHtml({
    editionTitle: "人音版 · 简谱",
    generatedAt: "2026-11-29T08:00:00.000Z",
    songs: [{ id: "s1", title: "校歌</script>", bookTitle: "自建", sourceTag: "自建校歌", melody: parsed.melody, boardNote: "1=C 4/4" }],
    classes: [{ id: "c1", className: "七（1）班", bookKey: "g7s1", workName: "歌唱祖国", transpose: 0, note: "变声期", updatedAt: "2026-11-29T08:00:00.000Z" }],
  });
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes("芽谱AI · U盘离线讲谱包"));
  assert.ok(html.includes("视唱") && html.includes("背唱") && html.includes("指挥图式") && html.includes("随机点名"));
  const dataMatch = html.match(/<script id="yapu-pack-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(dataMatch && !dataMatch[1].includes("</script>"));
  // 校验内嵌离线播放器 JS 语法合法，且包含停止音频清理（sessionGain/activeOscs）与 HTML 转义（esc）
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scriptMatches.length, 1);
  const embeddedJs = scriptMatches[0][1];
  assert.doesNotThrow(() => new Function(embeddedJs));
  assert.ok(embeddedJs.includes("sessionGain") && embeddedJs.includes("activeOscs") && embeddedJs.includes("esc("));
  assert.ok(estimateUsbPackKb(html) >= 8);
});

t("Codex 对话智能体：多会话管理与作品联动卡片提取", () => {
  assert.equal(makeThreadTitle("  《歌唱祖国》是谁写的？  "), "《歌唱祖国》是谁写的");
  assert.ok(makeThreadTitle("一二三四五六七八九十一二三四五六七八九十一二三四五").endsWith("…"));
  const fakeResult = {
    answer: "七年级上册收录了《歌唱祖国》和《义勇军进行曲》，均为 2/4 拍进行曲。",
    shortAnswer: "",
    confidence: "supported",
    evidence: [
      { id: "e1", bookKey: "g7s1", bookTitle: "七年级上册", textbookPage: "4", pdfPage: 4, sourceType: "textbook_explicit", summary: "《游击队歌》亦为进行曲。" },
    ],
    relatedEntities: [{ id: "CAN_1", name: "《歌唱祖国》", type: "音乐作品" }],
    relatedRelationships: [],
    graphFocus: { nodeIds: ["CAN_1"], relationshipIds: [] },
    suggestedQuestions: [],
    missingKnowledge: [],
    candidateKnowledge: [],
  };
  const turn1 = { id: "m1", question: "《歌唱祖国》是谁写的？", result: fakeResult, createdAt: 1_000_000 };
  const s1 = upsertTurnInThreads([], "renyin", null, turn1);
  assert.equal(s1.threads.length, 1);
  assert.equal(s1.threads[0].turns.length, 1);
  const turn2 = { id: "m2", question: "它是什么拍号？", result: fakeResult, createdAt: 1_060_000 };
  const s2 = upsertTurnInThreads(s1.threads, "renyin", s1.activeThreadId, turn2);
  assert.equal(s2.threads.length, 1);
  assert.equal(s2.threads[0].turns.length, 2);
  assert.equal(removeThread(s2.threads, s2.activeThreadId).length, 0);
  assert.equal(formatRelativeTime(1_000_000, 1_010_000), "刚刚");
  assert.equal(formatRelativeTime(1_000_000, 1_300_000), "5 分钟前");

  const actions = extractAgentWorkActions(fakeResult, [
    { id: "CAN_1", name: "《歌唱祖国》", bookKeys: ["g7s1"] },
    { id: "CAN_2", name: "《义勇军进行曲》", bookKeys: ["g7s1"] },
    { id: "CAN_3", name: "《游击队歌》", bookKeys: ["g8s2"] },
  ]);
  assert.deepEqual(actions.map((a) => a.workTitle), ["歌唱祖国", "义勇军进行曲", "游击队歌"]);
  assert.equal(actions[0].bookKey, "g7s1");
  assert.equal(actions[2].bookKey, "g8s2");
});

t("简谱连音分组：三连音、连续三连音、四分三连音、不均分三连音与五/九连音", () => {
  const [barSingle, barConsecutive, barQuarter, barTwoNote, barDotted, barSubdiv, barQuad, barQuint, barNon] = parseJianpu(
    "3./ 1// 5/t 5/t 5/t | 5,/t 5,/t 5,/t 5,/t 5,/t 5,/t | 5, - 5,t 4,t 3,t | #5t ~6/t | 3/t ~2./t ~1//t | 7/t 7/t 7//t 7//t | 5't4 5't4 5't4 5't4 | 4'//t5 ~5'//t5 ~4'//t5 ~6'//t5 ~1'//t5 | 6,,,//t9 6,,//t9 3,//t9 6,//t9 1//t9 4//t9 3//t9 6//t9 1'//t9",
  );
  assert.deepEqual(tupletGroupsOf(barSingle), [{ n: 3, start: 2, end: 4 }]);
  assert.deepEqual(tupletGroupsOf(barConsecutive), [
    { n: 3, start: 0, end: 2 },
    { n: 3, start: 3, end: 5 },
  ]);
  assert.deepEqual(tupletGroupsOf(barQuarter), [{ n: 3, start: 1, end: 3 }]);
  assert.deepEqual(tupletGroupsOf(barTwoNote), [{ n: 3, start: 0, end: 1 }]);
  assert.deepEqual(tupletGroupsOf(barDotted), [{ n: 3, start: 0, end: 2 }]);
  assert.deepEqual(tupletGroupsOf(barSubdiv), [{ n: 3, start: 0, end: 3 }]);
  assert.deepEqual(tupletGroupsOf(barQuad), [{ n: 4, start: 0, end: 3 }]);
  assert.deepEqual(tupletGroupsOf(barQuint), [{ n: 5, start: 0, end: 4 }]);
  assert.deepEqual(tupletGroupsOf(barNon), [{ n: 9, start: 0, end: 8 }]);
});

// ---- 变异检查（父进程）：仅完整测试运行中预期用例失败才算捕获 ----

function runMutationCheck() {
  let caughtCount = 0;
  let checkFailedCount = 0;
  for (const mutation of MUTATIONS) {
    let output = "";
    let status = 0;
    try {
      output = execFileSync(process.execPath, [scriptPath, "--run-mutation", mutation.id], {
        stdio: ["ignore", "pipe", "pipe"],
        encoding: "utf8",
      });
    } catch (error) {
      output = `${error.stdout ?? ""}\n${error.stderr ?? ""}`;
      status = error.status ?? 0;
    }
    const tests = output.match(/^# tests (\d+)$/m);
    const failures = output.match(/^# fail (\d+)$/m);
    const runSummary = output.match(/测试结果：通过 (\d+)\/(\d+)/);
    const unescapeTapName = (value) => value.replace(/\\#/g, "#");
    const expectedAssertionFailed = output.split(/\r?\n/).some((line) =>
      line.startsWith("not ok ") && unescapeTapName(line).includes(unescapeTapName(mutation.expectedFailure)),
    );
    const completeTestFailure = status === 1
      && Number(tests?.[1]) > 0
      && Number(failures?.[1]) > 0
      && runSummary !== null
      && runSummary[1] === String(Number(tests?.[1]) - Number(failures?.[1]))
      && runSummary[2] === tests?.[1]
      && expectedAssertionFailed;

    if (completeTestFailure) {
      caughtCount += 1;
      console.log(`  caught       ${mutation.label} → ${failures?.[1]} 个测试失败`);
    } else if (status === 0 && tests && failures?.[1] === "0" && runSummary?.[1] === tests[1] && runSummary[2] === tests[1]) {
      checkFailedCount += 1;
      console.log(`  SURVIVED     ${mutation.label} → 变异未被测试发现`);
    } else {
      checkFailedCount += 1;
      const reason = !tests || !runSummary
        ? "子进程未完成测试（可能是脚本加载或变异定位失败）"
        : !expectedAssertionFailed
          ? `没有触发预期用例「${mutation.expectedFailure}」`
          : `退出码/汇总不匹配（status=${status}, fail=${failures?.[1] ?? "?"}）`;
      console.log(`  CHECK_ERROR  ${mutation.label} → ${reason}`);
      const diagnostic = output.trim().split(/\r?\n/).slice(-4).join(" | ");
      if (diagnostic) console.log(`               ${diagnostic}`);
    }
  }
  if (caughtCount === MUTATIONS.length && checkFailedCount === 0) {
    console.log(`MUTATION_CHECK_PASSED (${caughtCount}/${MUTATIONS.length} caught)`);
  } else {
    console.log(`MUTATION_CHECK_FAILED (${caughtCount}/${MUTATIONS.length} caught; ${checkFailedCount} check errors or surviving mutations)`);
    process.exitCode = 1;
  }
}

process.on("exit", () => {
  if (process.argv.includes("--run-mutation")) {
    console.log(
      `测试结果：通过 ${passed}/${total}${passed === total ? "（变异未被捕获！测试失效）" : "（存在失败 → 变异被捕获）"}`,
    );
  } else if (!process.argv.includes("--mutation-check")) {
    console.log(`测试结果：通过 ${passed}/${total}`);
  }
});

if (process.argv.includes("--mutation-check")) {
  runMutationCheck();
}
