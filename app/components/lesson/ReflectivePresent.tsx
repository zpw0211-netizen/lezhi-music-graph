"use client";
// 上课模式，两种课堂模式可切换：
// · 反思型课堂：动机激发 → 认知冲突 → 协同建构 → 应用迁移 → 总结升华，共 15 页（有小测验时 16 页）；
// · 常规课：情境导入 → 感知体验 → 学习表现 → 拓展创编 → 总结评价，围绕四项核心素养展开。
// 文字脚本来自 lib/lesson/reflective.ts 与 lib/lesson/regular.ts；谱例、旋律、插图按本课数据有无决定是否出现，缺数据的页面自动跳过。
// 老师可在“备课”里改课型、隐藏页面、改写提问；这些只存在本机浏览器（localStorage），不影响别人。
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { MelodySet } from "./MelodyPlayer";
import { AnnotationLayer, AnnotationToolbar, BlackoutCurtain, KnowledgeDrawer, LocalMediaDock, PodiumToolkit, TeleprompterCard, type ClassroomKnowledgePoint, type LocalMediaItem, type PenKind, type Stroke } from "./ClassroomExtras";
import { applySlideOrder, compressSlideImage, createCustomSlide, downloadLessonPrepPack, exportClassroomSummaryPng, moveSlideKey, parseLessonPrepPack, serializeLessonPrepPack, type CustomSlide } from "../../lib/lesson/classroom-export";
import { buildPptxBytes, downloadPptx, type PptxSlideSpec } from "../../lib/lesson/pptx-export";
import { detectHorizontalSwipe, resolveClickerAction, type ClickerMode } from "../../lib/lesson/classroom-helpers";
import { deleteStoredMedia, inferMediaRole, listStoredMedia, saveStoredMedia, updateStoredMediaRole, type MediaRole } from "../../lib/lesson/local-media-store";
import type { Melody } from "../../lib/lesson/melodies";
import { WorkbenchIcon } from "../WorkbenchIcon";
import { QrCard, qrSvg } from "../share/SharePanel";
import { ExplorationPage } from "../exploration/ExplorationPage";
import { useExplorationTools, type ExplorationView } from "../exploration/exploration-tools";
import {
  LESSON_KINDS, STAGES, cultureFacts, elementFacts, lessonKindOf, reflectiveScript,
  type LessonFact, type LessonKind, type StageKey,
} from "../../lib/lesson/reflective";
import { SKIN_NAMES, SKIN_SLOTS, isSkinKey, skinOf, type SkinKey } from "../../lib/lesson/skins";
import { REGULAR_STAGES, regularScript } from "../../lib/lesson/regular";
import { STANDARD } from "../../lib/lesson/curriculum";
import { EDITION } from "../../lib/app/books";
import { sharedAssetUrl } from "../../lib/app/assets";
import { workArtPath } from "../../lib/app/unit-art";

type ScoreAsset = { url: string; title?: string };
type Question = { id: string; prompt: string; options: string[]; answer: string };
// art：这一页右侧的课件插画（public/art/lesson/<art>.webp，人教版由 editions/renjiao 覆盖成剪纸风格的同名图）。
type Slide = { key: string; stage: StageKey; step: string; title: string; steps: number; art?: string; render: (step: number) => ReactNode };
// skin：老师在备课里指定的主题图；"none" 是不用主题图，不写就自动：有本课专属插图用专属插图，没有按本课数据选主题图。
type Saved = { kind?: LessonKind; hidden?: string[]; edits?: Record<string, string>; skin?: SkinKey | "none"; syncedFromPlanAt?: string; boardNote?: string; customSlides?: CustomSlide[]; order?: string[]; compact?: boolean };

const STORAGE_PREFIX = "yapu-reflective:";
const EMPTY_STROKES: Stroke[] = [];

// 按词断行：投影上一个词不拆到两行（“歌/曲”“自/己”），标点跟着前后的词走。浏览器没有 Intl.Segmenter 时原样输出。
const SEGMENTER = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("zh-CN", { granularity: "word" }) : null;
const OPENERS = /^[《“‘（(「『【〈]+$/;
const TRAILERS = /^[\s，。、；：？！》”’）)」』】〉…—·/]+$/;
// 分词器拆成两个单字的（换/气、拍/腿）两两并回去。
const HAN = /^\p{Script=Han}$/u;
const ASCII_END = /[!-~]$/;
const ASCII_START = /^[!-~]/;
const PHRASED_CACHE = new Map<string, ReactNode>();
function phrased(value: string): ReactNode {
  if (!SEGMENTER) return value;
  const cached = PHRASED_CACHE.get(value);
  if (cached !== undefined) return cached;
  const words: string[] = [];
  let opener = "";
  for (const { segment } of SEGMENTER.segment(value)) {
    if (OPENERS.test(segment)) { opener += segment; continue; }
    const last = words.length - 1;
    // 前一个词带着开括号时（“（唱”“「跟”），去掉括号再看是不是单字，免得“唱谱”“跟唱”被拆到两行。
    const bare = last >= 0 ? words[last].replace(/^[《“‘（(「『【〈]+/, "") : "";
    if (last >= 0 && !opener && (TRAILERS.test(segment) || (ASCII_END.test(words[last]) && ASCII_START.test(segment)) || (HAN.test(bare) && HAN.test(segment)))) words[last] += segment;
    else { words.push(opener + segment); opener = ""; }
  }
  if (opener) words.push(opener);
  // 书名号里的作品名不长时整个不拆：《国旗国旗真美丽》。
  for (let start = 0; start < words.length; start++) {
    if (!words[start].includes("《") || words[start].includes("》")) continue;
    const end = words.findIndex((word, index) => index > start && word.includes("》"));
    if (end < 0) break;
    const title = words.slice(start, end + 1).join("");
    if (title.length <= 14) words.splice(start, end - start + 1, title);
  }
  // 引号、书名号里的词是这句话的关键（作品名、要做的动作、要唱的词），用阶段色标出。
  let quoted = false;
  const nodes = words.map((word, index) => {
    const key = quoted || /[《“「]/.test(word);
    for (const char of word) { if (/[《“「]/.test(char)) quoted = true; else if (/[》”」]/.test(char)) quoted = false; }
    return <span key={index} className={key ? "reflect-word is-key" : "reflect-word"}>{word}</span>;
  });
  if (PHRASED_CACHE.size > 300) PHRASED_CACHE.clear();
  PHRASED_CACHE.set(value, nodes);
  return nodes;
}
type Model = "regular" | "score" | "reflective";
const MODELS: Record<Model, string> = { regular: "常规课", score: "极简讲谱", reflective: "反思型课堂" };
const SCORE_STAGES: Array<{ key: StageKey; name: string; theme: string; minutes: number }> = [
  { key: "construct", name: "极简讲谱", theme: "谱面直讲 · 知识点联动", minutes: 35 },
  { key: "summary", name: "原谱对照", theme: "教材谱例原图", minutes: 5 },
];
// 课堂模式是老师的习惯，所有课共用一个设置；新用户默认进入最贴近常态课的“常规课”。
const MODEL_KEY = "yapu-lesson-model";
const CLICKER_KEY = "yapu-clicker-mode";
const readClickerMode = (): ClickerMode => {
  try {
    return window.localStorage.getItem(CLICKER_KEY) === "teach" ? "teach" : "slide";
  } catch {
    return "slide";
  }
};
const readModel = (): Model => {
  try {
    const raw = window.localStorage.getItem(MODEL_KEY);
    if (raw === "reflective" || raw === "score" || raw === "regular") return raw;
    return "regular";
  } catch {
    return "regular";
  }
};
const readSaved = (key: string): Saved | null => {
  try { return JSON.parse(window.localStorage.getItem(key) ?? "null") as Saved | null; } catch { return null; }
};
const writeSaved = (key: string, saved: Saved) => {
  try { window.localStorage.setItem(key, JSON.stringify(saved)); } catch { /* 私密窗口等情况下不保存，课件照常可用 */ }
};
const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
const STAGE_ORDINALS = ["第一阶段", "第二阶段", "第三阶段", "第四阶段", "全流程"];
const REGULAR_ORDINALS = ["第一环节", "第二环节", "第三环节", "第四环节", "第五环节"];
// 备课时给老师看的“设计意图”（摘自模板教学过程各阶段），课堂上不显示。
const DESIGN_NOTES: Record<string, string> = {
  cover: "以情境激活兴趣；开课前确认本课课型与各阶段时长。",
  scene: "创设贴合课型的情境，引发审美兴趣与探究欲。",
  wonder: "汇总预习反思单中的疑问，精准把握学生的认知起点；引导学生“带着问题学习、在学习中反思”。",
  perceive: "通过针对性任务积累真实体验，为认知冲突提供基础。",
  elements: "聚焦音乐核心要素，落实审美感知。",
  conflict: "以对比、追问、质疑制造矛盾点，推动反思从“被动接受”转向“主动探究”。",
  self: "组织小组内初步交流，梳理解决冲突的思路。",
  group: "以合作探究为载体，让共同反思成为知识建构的核心过程。巡视指导，记录典型反思案例与共性问题。",
  practice: "针对难点分解练习，降低思考难度。",
  chain: "提供反思支架，引导小组围绕“冲突解决—思路碰撞—共识形成”深度交流。",
  consensus: "记录各组共识，作为下一阶段迁移的依据。",
  transfer: "分层任务让学生在新情境中运用反思成果，实现能力迁移。",
  showcase: "邀请不同层次的学生或小组展示，并简短说明反思调整过程。",
  quiz: "以小测验做即时评价，检验核心知识。",
  summary: "通过复盘与评价固化反思成果，形成完整学习闭环。",
  homework: "布置课后“反思成长档案”，把课堂反思延伸到课外。",
  // 常规课
  "r-cover": "开课前确认本课课型；五个环节按 40 分钟安排，每个环节落在一项主要核心素养上。下面的素养目标和重难点只在备课时显示。",
  "r-warmup": "通过律动、发声或节奏模仿组织教学，让学生进入音乐学习状态。",
  "r-scene": "创设情境，完整初听，激发学习兴趣。",
  "r-first": "审美感知：带着问题初听，说出整体的情绪与速度。",
  "r-elements": "审美感知：复听分析乐句、节拍、旋律等音乐要素，理解要素怎样表现情绪。",
  "r-learn": "艺术表现：按课型分步学唱、学奏或赏析，循序渐进。",
  "r-practice": "艺术表现：针对难点乐句放慢速度、分句练习，可用人声范唱带唱。",
  "r-perform": "艺术表现：用多种形式表现作品，巩固所学。",
  "r-create": "创意实践：分层任务，学生按能力选择，在创编中运用所学。",
  "r-culture": "文化理解：联系作品背景与生活，理解音乐的文化内涵。",
  "r-quiz": "以小测验做即时评价，检验核心知识。",
  "r-review": "按四项核心素养回顾本课，学生自评，教师小结。",
  "r-homework": "布置课后巩固与延伸任务。",
  "s-score": "极简讲谱模式：超大谱面直讲，点击小节起播或圈选 2–4 小节「放大聚焦选段」，上方胶囊可一键弹出本课知识点速查卡。",
  "s-scan": "教材原谱扫描图对照，可配合画笔直接圈画重点记号。",
};

export function ReflectivePresent({
  workId, bookKey, workName, workType, mode, grade, bookName, unitName, scorePage, creators, facts, melody, scores, tasks, questions, knowledgePoints = [], practiceUrl, artUrl, assetUrl, notationStyle = "jianpu", onClose,
}: {
  workId: string; bookKey?: string; workName: string; workType: string; mode?: string; grade?: number; bookName?: string; unitName: string;
  scorePage: number | null; creators: Array<{ id: string; label: string; value: string }>; facts: LessonFact[];
  melody?: Melody[]; scores: ScoreAsset[]; tasks: Array<{ text: string; focus: string[] }>; questions: Question[];
  knowledgePoints?: ClassroomKnowledgePoint[];
  practiceUrl?: string;
  artUrl?: string; assetUrl: (path: string) => string; notationStyle?: "jianpu" | "staff"; onClose: () => void;
}) {
  // 只在点开上课模式后渲染（浏览器端），可以直接读本机保存的备课设置。
  const storageKey = `${STORAGE_PREFIX}v2:${EDITION.key}:${bookKey ?? "unscoped"}:${workId}`;
  const [{ saved, legacy }, setSettings] = useState(() => {
    const saved = readSaved(storageKey);
    // 旧设置只保存作品编号，同名作品在哪册改过要由老师确认。
    return { saved: saved ?? {}, legacy: saved ? null : readSaved(STORAGE_PREFIX + workId) };
  });
  const update = useCallback((patch: Partial<Saved> | ((current: Saved) => Partial<Saved>)) => setSettings(({ saved }) => {
    const resolved = typeof patch === "function" ? patch(saved) : patch;
    const next = { ...saved, ...resolved };
    writeSaved(storageKey, next);
    return { saved: next, legacy: null };
  }), [storageKey]);
  const [preparing, setPreparing] = useState(false);
  const [model, setModelState] = useState<Model>(readModel);
  const kind = saved.kind ?? lessonKindOf(mode, workType, workName);
  const autoSkin = useMemo(() => skinOf({ workName, workType, kind, facts }), [facts, kind, workName, workType]);
  const workArt = workArtPath(bookKey, workName);
  const skin = saved.skin === "none" ? null : isSkinKey(saved.skin) ? saved.skin : workArt ? null : autoSkin;
  // 导入、问题墙、小结三页右侧的图：老师选的主题图 > 本课专属插图 > 自动主题图；都没有就用通用插画。
  const slotArt = skin ? `art/skin/${skin}.webp` : saved.skin === "none" ? null : workArt;
  const script = useMemo(() => reflectiveScript({ workName, kind, grade, facts }), [facts, grade, kind, workName]);
  const regular = useMemo(() => regularScript({ workName, kind, grade, facts, melody: melody?.[0] }), [facts, grade, kind, melody, workName]);
  const stages = model === "regular" ? REGULAR_STAGES : model === "score" ? SCORE_STAGES : STAGES;
  const elements = useMemo(() => elementFacts(facts), [facts]);
  const culture = useMemo(() => cultureFacts(facts), [facts]);

  // 可改写的文字：备课时可直接在页面上改，离开输入框即保存。
  const text = useCallback((id: string, fallback: string, as: "span" | "p" | "h2" = "span") => {
    const value = saved.edits?.[id] ?? fallback;
    const Tag = as;
    if (!preparing) return <Tag>{phrased(value)}</Tag>;
    return <Tag className="reflect-editable" contentEditable suppressContentEditableWarning spellCheck={false}
      onBlur={(event) => {
        const next = event.currentTarget.textContent?.trim() ?? "";
        const edits = { ...(saved.edits ?? {}) };
        if (!next || next === fallback) delete edits[id]; else edits[id] = next;
        update({ edits });
      }}>{value}</Tag>;
  }, [preparing, saved.edits, update]);

  // 课堂互动：初听感知表的勾选、小组共识板、自评星级——本会话内自动暂存，防误退丢失，并支持一键导出课堂记录图。
  const sessionKey = `yapu-session:${storageKey}`;
  const [sessionInit] = useState<{ picks: Record<string, string[]>; boards: string[]; stars: Record<string, number>; quizPicks: Record<string, string>; groupScores: number[] }>(() => {
    try {
      const raw = window.sessionStorage.getItem(sessionKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { picks?: Record<string, string[]>; boards?: string[]; stars?: Record<string, number>; quizPicks?: Record<string, string>; groupScores?: number[] };
        return {
          picks: parsed.picks ?? {},
          boards: Array.isArray(parsed.boards) && parsed.boards.length === 4 ? parsed.boards : ["", "", "", ""],
          stars: parsed.stars ?? {},
          quizPicks: parsed.quizPicks ?? {},
          groupScores: Array.isArray(parsed.groupScores) && parsed.groupScores.length === 4 ? parsed.groupScores : [0, 0, 0, 0],
        };
      }
    } catch { /* ignore */ }
    return { picks: {}, boards: ["", "", "", ""], stars: {}, quizPicks: {}, groupScores: [0, 0, 0, 0] };
  });
  const [picks, setPicks] = useState<Record<string, string[]>>(sessionInit.picks);
  const [boards, setBoards] = useState<string[]>(sessionInit.boards);
  const [stars, setStars] = useState<Record<string, number>>(sessionInit.stars);
  const [quizPicks, setQuizPicks] = useState<Record<string, string>>(sessionInit.quizPicks);
  const [groupScores, setGroupScores] = useState<number[]>(sessionInit.groupScores);
  useEffect(() => {
    try { window.sessionStorage.setItem(sessionKey, JSON.stringify({ picks, boards, stars, quizPicks, groupScores })); } catch { /* ignore */ }
  }, [sessionKey, picks, boards, stars, quizPicks, groupScores]);
  const [homeworkQr, setHomeworkQr] = useState<{ url: string; svg: string } | null>(null);
  const openHomeworkQr = async () => {
    if (!practiceUrl) return;
    try {
      const svg = await qrSvg(practiceUrl);
      setHomeworkQr({ url: practiceUrl, svg });
    } catch { /* ignore */ }
  };
  const [exportNote, setExportNote] = useState("");
  const [teleprompterOpen, setTeleprompterOpen] = useState(false);
  const teleprompterOpenRef = useRef(false);
  useEffect(() => { teleprompterOpenRef.current = teleprompterOpen; }, [teleprompterOpen]);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const [selectedPointName, setSelectedPointName] = useState<string | null>(null);
  const [highlightedPointName, setHighlightedPointName] = useState<string | null>(null);
  const knowledgeOpenRef = useRef(false);
  useEffect(() => { knowledgeOpenRef.current = knowledgeOpen; }, [knowledgeOpen]);
  const [blackout, setBlackout] = useState(false);
  const blackoutRef = useRef(false);
  useEffect(() => { blackoutRef.current = blackout; }, [blackout]);
  const [clickerMode, setClickerModeState] = useState<ClickerMode>(readClickerMode);
  const clickerModeRef = useRef<ClickerMode>(clickerMode);
  useEffect(() => { clickerModeRef.current = clickerMode; }, [clickerMode]);
  const toggleClickerMode = useCallback(() => {
    setClickerModeState((prev) => {
      const next: ClickerMode = prev === "teach" ? "slide" : "teach";
      try { window.localStorage.setItem(CLICKER_KEY, next); } catch { /* ignore */ }
      return next;
    });
  }, []);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuOpenRef = useRef(false);
  useEffect(() => { moreMenuOpenRef.current = moreMenuOpen; }, [moreMenuOpen]);
  const highlightedBars = useMemo(
    () => (highlightedPointName ? (knowledgePoints.find((pt) => pt.name === highlightedPointName)?.bars ?? []) : []),
    [highlightedPointName, knowledgePoints],
  );
  const openKnowledgePoint = (name?: string) => {
    if (name) setSelectedPointName(name);
    setKnowledgeOpen(true);
  };
  const togglePointHighlight = (point: ClassroomKnowledgePoint) => {
    setHighlightedPointName((prev) => (prev === point.name ? null : point.name));
  };
  const customImageInputRef = useRef<HTMLInputElement | null>(null);
  const customImageTargetId = useRef<string | null>(null);
  const prepImportInputRef = useRef<HTMLInputElement | null>(null);
  const compact = Boolean(saved.compact);
  // 讲台课堂扩展：谱面画笔批注（按页暂存）、本地原曲音视频挂载、讲台工具箱（节拍器/定音键/倒计时）。
  const [annotating, setAnnotating] = useState(false);
  const [pen, setPen] = useState<PenKind>("red");
  const [strokesBySlide, setStrokesBySlide] = useState<Record<string, Stroke[]>>({});
  const [mediaOpen, setMediaOpen] = useState(false);
  const [localMedia, setLocalMedia] = useState<LocalMediaItem[]>([]);
  const [activeMediaId, setActiveMediaId] = useState<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const localMediaRef = useRef<LocalMediaItem[]>([]);
  useEffect(() => { localMediaRef.current = localMedia; }, [localMedia]);
  // 载入本课持久化绑定在本机 IndexedDB 的原曲/伴奏/视频，刷新或换天进班直接就绪。
  useEffect(() => {
    let cancelled = false;
    void listStoredMedia(workId).then((records) => {
      if (cancelled || !records.length) return;
      const loaded: LocalMediaItem[] = records.map((rec) => ({
        id: rec.id,
        name: rec.name,
        kind: rec.kind,
        role: rec.role,
        url: URL.createObjectURL(rec.blob),
        persisted: true,
      }));
      setLocalMedia((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        return [...prev, ...loaded.filter((item) => !existingIds.has(item.id))];
      });
      setActiveMediaId((prev) => prev ?? loaded[0]?.id ?? null);
    });
    return () => { cancelled = true; };
  }, [workId]);
  useEffect(() => () => {
    localMediaRef.current.forEach((item) => URL.revokeObjectURL(item.url));
  }, []);
  const onAddLocalMedia = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (!files.length) return;
    const now = Date.now();
    const added: LocalMediaItem[] = [];
    for (let idx = 0; idx < files.length; idx += 1) {
      const file = files[idx];
      const kind: "audio" | "video" = file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv)$/i.test(file.name) ? "video" : "audio";
      const name = file.name.replace(/\.[^.]+$/, "");
      const role = inferMediaRole(file.name, kind);
      const id = `${now}-${idx}-${file.name}`;
      const persisted = await saveStoredMedia({ id, workId, name, kind, role, blob: file, size: file.size, addedAt: now + idx });
      added.push({ id, name, kind, role, url: URL.createObjectURL(file), persisted });
    }
    setLocalMedia((prev) => [...prev, ...added]);
    setActiveMediaId(added[0].id);
    setMediaOpen(true);
  };
  const onRoleChangeLocalMedia = (id: string, role: MediaRole) => {
    setLocalMedia((prev) => prev.map((item) => (item.id === id ? { ...item, role } : item)));
    void updateStoredMediaRole(id, role);
  };
  const onRemoveLocalMedia = (id: string) => {
    void deleteStoredMedia(id);
    setLocalMedia((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      const next = prev.filter((item) => item.id !== id);
      if (activeMediaId === id) setActiveMediaId(next[0]?.id ?? null);
      return next;
    });
  };
  const [podiumOpen, setPodiumOpen] = useState(false);
  const annotatingRef = useRef(false);
  const podiumOpenRef = useRef(false);
  const mediaOpenRef = useRef(false);
  useEffect(() => { annotatingRef.current = annotating; }, [annotating]);
  useEffect(() => { podiumOpenRef.current = podiumOpen; }, [podiumOpen]);
  useEffect(() => { mediaOpenRef.current = mediaOpen; }, [mediaOpen]);
  const togglePick = (row: string, option: string) => setPicks((current) => {
    const list = current[row] ?? [];
    return { ...current, [row]: list.includes(option) ? list.filter((item) => item !== option) : [...list, option] };
  });

  const work = workName.startsWith("《") ? workName : `《${workName}》`;
  const primaryMelody = melody?.length ? [melody[0]] : undefined;

  const quizSlide = (key: string): Slide[] => questions.length ? [{ key, stage: "summary", step: model === "regular" ? "课堂评价" : "多元评价", title: "小测验", steps: 2, render: (step: number) => {
    const hasPicked = questions.some((q) => Boolean(quizPicks[q.id]));
    return <div className="reflect-wide">
      <div className="reflect-quiz-head">
        <h2>小测验</h2>
        {hasPicked && <button type="button" className="reflect-quiz-reset" onClick={() => setQuizPicks({})}>重做本页测验</button>}
      </div>
      <ol className="reflect-quiz">{questions.map((question) => {
        const picked = quizPicks[question.id];
        const revealed = step >= 1;
        return <li key={question.id}><p>{question.prompt}</p>
          <div>{question.options.map((option, k) => {
            const isCorrect = option === question.answer;
            const isPicked = picked === option;
            const cls = isPicked
              ? (isCorrect ? "is-answer" : "is-wrong")
              : revealed
                ? (isCorrect ? "is-answer" : "is-other")
                : "";
            return <button
              key={option}
              type="button"
              className={cls}
              aria-pressed={isPicked}
              onClick={() => setQuizPicks((prev) => ({ ...prev, [question.id]: option }))}
            >
              <em>{"ABCD"[k]}</em>
              <span>{option}</span>
              {isPicked && <b className="quiz-mark">{isCorrect ? "✓" : "✗"}</b>}
            </button>;
          })}</div>
        </li>;
      })}</ol>
    </div>;
  } }] : [];
  const perceiveTable = (rows: Array<{ label: string; options: string[] }>) => <table className="reflect-table"><tbody>{rows.map((row) => <tr key={row.label}>
    <th>{row.label}</th>
    <td>{row.options.map((option) => <button key={option} type="button" aria-pressed={(picks[row.label] ?? []).includes(option)} onClick={() => togglePick(row.label, option)}>{option}</button>)}</td>
  </tr>)}</tbody></table>;

  const regularSlides: Slide[] = [
    { key: "r-cover", stage: "motivate", step: "封面", title: work, steps: 1, render: () => <div className="reflect-cover">
      {artUrl && <Picture className="reflect-cover-art" src={artUrl} />}
      <div className="reflect-cover-copy">
        <small>{[bookName, unitName].filter(Boolean).join(" · ")}</small>
        <h1 style={{ "--len": work.length } as CSSProperties}>{work}</h1>
        <p className="reflect-kind">{LESSON_KINDS[kind]}<i aria-hidden="true" />常规课</p>
        <div className="reflect-meta">
          {creators.map((item) => <span key={item.id}><b>{item.label}</b>{item.value}</span>)}
          {scorePage && <span><b>教材</b>第 {scorePage} 页</span>}
        </div>
      </div>
      <ol className="reflect-roadmap is-regular">{REGULAR_STAGES.map((stage) => <li key={stage.key} data-stage={stage.key}><b>{stage.name}</b><small>{stage.theme}</small><small>{stage.minutes} 分钟</small></li>)}</ol>
    </div> },
    { key: "r-warmup", stage: "motivate", step: "组织教学", title: regular.warmup.title, steps: 1, art: "stage-motivate", render: () => <div className="reflect-wide">
      <h2>{regular.warmup.title}</h2>
      <ol className="reflect-questions is-all">{regular.warmup.steps.map((item, index) => <li key={index} className="is-shown">{text(`r-warmup-${index}`, item)}</li>)}</ol>
    </div> },
    { key: "r-scene", stage: "motivate", step: "情境导入", title: "听一听", steps: 1, render: () => <div className={`reflect-scene${artUrl ? "" : " is-plain"}`}>
      {artUrl && <figure className="reflect-scene-art"><Picture src={artUrl} /></figure>}
      <div className="reflect-scene-copy">
        <h2>听一听</h2>
        {text("r-scene", regular.scene, "p")}
        {primaryMelody && <div className="reflect-listen"><MelodySet melodies={primaryMelody} large notationStyle={notationStyle} /></div>}
      </div>
    </div> },
    { key: "r-first", stage: "conflict", step: "初听感受", title: "初听感受", steps: 1, render: () => <div className="reflect-wide">
      <h2>初听感受</h2>
      <ul className="reflect-starters">{regular.firstListen.questions.map((question, index) => <li key={index}>{text(`r-first-${index}`, question)}</li>)}</ul>
      {perceiveTable(regular.firstListen.rows)}
      {primaryMelody && <div className="reflect-listen"><MelodySet melodies={primaryMelody} large notationStyle={notationStyle} /></div>}
    </div> },
    { key: "r-elements", stage: "conflict", step: "复听分析", title: "复听分析", steps: regular.secondListen.length, art: scores.length || elements.length ? undefined : "stage-conflict", render: (step) => {
      const prompts = <ol className="reflect-questions">{regular.secondListen.map((question, index) => <li key={index} className={index <= step ? "is-shown" : ""}>{text(`r-second-${index}`, question)}</li>)}</ol>;
      if (!scores.length && !elements.length) return <div className="reflect-wide"><h2>复听分析</h2>{prompts}</div>;
      return <div className="reflect-two is-score">
        {scores.length > 0 && <figure className="reflect-score"><Picture src={assetUrl(scores[0].url)} alt={scores[0].title ?? "教材谱例"} /></figure>}
        <div>
          <h2>复听分析</h2>
          {elements.length > 0 && <dl className="reflect-facts is-elements">{elements.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>}
          {prompts}
          {primaryMelody && <div className="reflect-listen is-mini"><MelodySet melodies={primaryMelody} notationStyle={notationStyle} /></div>}
        </div>
      </div>;
    } },
    { key: "r-learn", stage: "construct", step: regular.learn.title, title: regular.learn.title, steps: regular.learn.steps.length,
      // 步骤多（学唱常有六七步）时不配插画，让问题链排成两列；挤在插画旁一列会缩到六成大小，投影上看不清。
      art: regular.learn.steps.length > 4 ? undefined : "stage-construct", render: (step) => <div className="reflect-wide">
      <h2>{regular.learn.title}</h2>
      <ol className="reflect-chain">{regular.learn.steps.map((item, index) => <li key={index} className={index <= step ? "is-shown" : ""}>{text(`r-learn-${index}`, item)}</li>)}</ol>
    </div> },
    ...(melody?.length || scores.length ? [{ key: "r-practice", stage: "construct" as StageKey, step: "难点突破", title: "难点突破", steps: 1, render: () => <div className="reflect-wide is-practice">
      <h2>难点突破</h2>
      {text("r-practice", regular.practiceTip, "p")}
      {melody?.length
        ? <MelodySet melodies={melody} large notationStyle={notationStyle} highlightedBars={highlightedBars} />
        : <Picture className="reflect-score-only" src={assetUrl(scores[0].url)} alt={scores[0].title ?? "教材谱例"} />}
    </div> }] : []),
    { key: "r-perform", stage: "construct", step: "表现巩固", title: regular.perform.title, steps: 1, art: "group-roles", render: () => <div className="reflect-wide">
      <h2>{regular.perform.title}</h2>
      <ul className="reflect-roles">{regular.perform.forms.map((form, index) => <li key={index}><b>{text(`r-perform-${index}`, form)}</b></li>)}</ul>
      {tasks.length > 0 && <div className="reflect-textbook"><b>教材里的活动</b><ul>{tasks.map((task) => <li key={task.text}>{task.text}{task.focus.length > 0 && <small>练习重点：{task.focus.join("、")}</small>}</li>)}</ul></div>}
    </div> },
    { key: "r-create", stage: "transfer", step: "创意实践", title: regular.create.title, steps: 1, art: "stage-transfer", render: () => <div className="reflect-wide">
      <h2>{regular.create.title}</h2>
      <p className="reflect-lead">{phrased("选一个适合自己的任务试一试。")}</p>
      <ol className="reflect-tiers">{regular.create.tasks.map((tier, index) => <li key={tier.level} data-level={index}><b>{tier.level}</b>{text(`r-create-${index}`, tier.task)}</li>)}</ol>
    </div> },
    { key: "r-culture", stage: "transfer", step: "文化理解", title: "走近作品", steps: 1, art: culture.length ? undefined : "wonder-wall", render: () => <div className="reflect-wide">
      <h2>走近作品</h2>
      {text("r-culture", regular.culture, "p")}
      {culture.length > 0 && <dl className="reflect-facts">{culture.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>}
    </div> },
    ...quizSlide("r-quiz"),
    { key: "r-review", stage: "summary", step: "课堂小结", title: "这节课我学会了", steps: 1, art: "stage-summary", render: () => <div className="reflect-wide">
      <h2>这节课我学会了</h2>
      <ul className="reflect-stars is-literacy">{regular.review.map((item, index) => <li key={item.area}>
        <span><em>{item.area}</em>{text(`r-review-${index}`, item.text)}</span>
        <span role="radiogroup" aria-label={item.area}>{[1, 2, 3].map((value) => <button key={value} type="button" role="radio" aria-checked={stars[item.area] === value} aria-label={`${value} 颗星`} className={(stars[item.area] ?? 0) >= value ? "is-on" : ""} onClick={() => setStars((current) => ({ ...current, [item.area]: value }))}>★</button>)}</span>
      </li>)}</ul>
      <div className="reflect-export-row">
        <button type="button" onClick={triggerExportSummary}>{exportNote || "导出本课课堂记录图（PNG）"}</button>
      </div>
    </div> },
    { key: "r-homework", stage: "summary", step: "课后作业", title: "课后作业", steps: 1, art: "homework", render: () => <div className="reflect-wide is-homework">
      <h2>课后作业</h2>
      {text("r-homework", regular.homework, "p")}
      {practiceUrl && <div className="reflect-export-row">
        <button type="button" onClick={() => void openHomeworkQr()}>投影学生回家练唱码（扫码跟唱）</button>
      </div>}
    </div> },
  ];

  const reflectiveSlides: Slide[] = [
    { key: "cover", stage: "motivate", step: "封面", title: work, steps: 1, render: () => <div className="reflect-cover">
      {artUrl && <Picture className="reflect-cover-art" src={artUrl} />}
      <div className="reflect-cover-copy">
        <small>{[bookName, unitName].filter(Boolean).join(" · ")}</small>
        <h1 style={{ "--len": work.length } as CSSProperties}>{work}</h1>
        <p className="reflect-kind">{LESSON_KINDS[kind]}<i aria-hidden="true" />反思型课堂</p>
        <div className="reflect-meta">
          {creators.map((item) => <span key={item.id}><b>{item.label}</b>{item.value}</span>)}
          {scorePage && <span><b>教材</b>第 {scorePage} 页</span>}
        </div>
      </div>
      <ol className="reflect-roadmap">{STAGES.map((stage) => <li key={stage.key} data-stage={stage.key}><b>{stage.name}</b><small>{stage.theme} · {stage.minutes} 分钟</small></li>)}</ol>
    </div> },
    { key: "scene", stage: "motivate", step: "情境导入", title: "听一听，想一想", steps: 1, render: () => <div className={`reflect-scene${artUrl ? "" : " is-plain"}`}>
      {artUrl && <figure className="reflect-scene-art"><Picture src={artUrl} /></figure>}
      <div className="reflect-scene-copy">
        <h2>听一听，想一想</h2>
        {text("scene", script.scene, "p")}
        {culture.length > 0 && <dl className="reflect-facts">{culture.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>}
        {primaryMelody && <div className="reflect-listen"><MelodySet melodies={primaryMelody} large notationStyle={notationStyle} /></div>}
      </div>
    </div> },
    { key: "wonder", stage: "motivate", step: "预习反馈", title: "带着问题来学习", steps: 1, art: "wonder-wall", render: () => <div className="reflect-wonder">
      <h2>带着问题来学习</h2>
      <p className="reflect-lead">{phrased("通过预习或刚才的聆听，你最想探究什么？把问题写在便签上，贴到问题墙。")}</p>
      <ul className="reflect-notes">{script.questionStarters.map((starter, index) => <li key={starter} style={{ "--i": index } as CSSProperties}>{text(`starter-${index}`, starter)}</li>)}</ul>
    </div> },
    { key: "perceive", stage: "conflict", step: "核心感知", title: "初听感知表", steps: 1, art: "stage-motivate", render: () => <div className="reflect-wide">
      <h2>初听感知表</h2>
      {text("perceive", script.perceive.task, "p")}
      <table className="reflect-table"><tbody>{script.perceive.rows.map((row) => <tr key={row.label}>
        <th>{row.label}</th>
        <td>{row.options.map((option) => <button key={option} type="button" aria-pressed={(picks[row.label] ?? []).includes(option)} onClick={() => togglePick(row.label, option)}>{option}</button>)}</td>
      </tr>)}</tbody></table>
      {primaryMelody && <div className="reflect-listen"><MelodySet melodies={primaryMelody} large notationStyle={notationStyle} /></div>}
    </div> },
    ...(scores.length || elements.length ? [{ key: "elements", stage: "conflict" as StageKey, step: "核心感知", title: "看谱 · 找要素", steps: Math.max(1, scores.length), render: (step: number) => <div className="reflect-two is-score">
      {scores.length > 0 && <figure className="reflect-score">
        <Picture src={assetUrl(scores[step].url)} alt={scores[step].title ?? "教材谱例"} />
        {scores.length > 1 && <figcaption>谱例 {step + 1} / {scores.length}</figcaption>}
      </figure>}
      <div>
        <h2>看谱 · 找要素</h2>
        {elements.length > 0
          ? <dl className="reflect-facts is-elements">{elements.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
          : <p className="reflect-lead">{phrased("在谱例中找一找：调号、拍号、速度和最有特点的节奏。")}</p>}
        {primaryMelody && <div className="reflect-listen is-mini"><MelodySet melodies={primaryMelody} notationStyle={notationStyle} /></div>}
      </div>
    </div> }] : []),
    { key: "conflict", stage: "conflict", step: "矛盾触发", title: "想一想：为什么？", steps: script.conflicts.length, art: "stage-conflict", render: (step) => <div className="reflect-wide">
      <h2>想一想：为什么？</h2>
      <ol className="reflect-questions">{script.conflicts.map((question, index) => <li key={index} className={index <= step ? "is-shown" : ""}>{text(`conflict-${index}`, question)}</li>)}</ol>
    </div> },
    { key: "self", stage: "conflict", step: "自主反思 · 小组交流", title: "自主反思", steps: 1, render: () => <div className="reflect-wide">
      <h2>自主反思</h2>
      <ol className="reflect-questions is-all">{script.selfReflect.map((question, index) => <li key={index} className="is-shown">{text(`self-${index}`, question)}</li>)}</ol>
      <Countdown seconds={120} label="小组交流" />
    </div> },
    { key: "group", stage: "construct", step: "合作探究", title: "小组任务", steps: 1, art: "group-roles", render: () => <div className="reflect-wide">
      <h2>小组任务</h2>
      {text("group", script.groupTask, "p")}
      <ul className="reflect-roles">{script.roles.map((role, index) => <li key={role.role}><b>{text(`role-${index}`, role.role)}</b><small>{text(`duty-${index}`, role.duty)}</small></li>)}</ul>
      {tasks.length > 0 && <div className="reflect-textbook"><b>教材里的活动</b><ul>{tasks.map((task) => <li key={task.text}>{task.text}{task.focus.length > 0 && <small>练习重点：{task.focus.join("、")}</small>}</li>)}</ul></div>}
    </div> },
    ...(melody?.length || scores.length ? [{ key: "practice", stage: "construct" as StageKey, step: "难点突破", title: "难点突破", steps: 1, render: () => <div className="reflect-wide is-practice">
      <h2>难点突破</h2>
      {text("practice", script.practiceTip, "p")}
      {melody?.length
        ? <MelodySet melodies={melody} large notationStyle={notationStyle} highlightedBars={highlightedBars} />
        : <Picture className="reflect-score-only" src={assetUrl(scores[0].url)} alt={scores[0].title ?? "教材谱例"} />}
    </div> }] : []),
    { key: "chain", stage: "construct", step: "共同反思问题链", title: "共同反思", steps: script.chain.length, art: "stage-construct", render: (step) => <div className="reflect-wide">
      <h2>共同反思</h2>
      <ol className="reflect-chain">{script.chain.map((question, index) => <li key={index} className={index <= step ? "is-shown" : ""}>{text(`chain-${index}`, question)}</li>)}</ol>
    </div> },
    { key: "consensus", stage: "construct", step: "共识形成", title: "我们的共识", steps: 1, render: () => <div className="reflect-wide">
      <h2>我们的共识</h2>
      <div className="reflect-boards">{boards.map((value, index) => <label key={index}>
        <span>第 {index + 1} 组</span>
        <textarea value={value} placeholder="记下小组的结论或改进办法" onChange={(event) => setBoards((current) => current.map((item, k) => (k === index ? event.target.value : item)))} />
      </label>)}</div>
    </div> },
    { key: "transfer", stage: "transfer", step: "实践运用 · 迁移创新", title: "挑战任务", steps: 1, art: "stage-transfer", render: () => <div className="reflect-wide">
      <h2>挑战任务</h2>
      <p className="reflect-lead">{phrased("选一个适合自己的挑战，把刚才的反思用起来。")}</p>
      <ol className="reflect-tiers">{script.transfer.map((tier, index) => <li key={tier.level} data-level={index}><b>{tier.level}</b>{text(`transfer-${index}`, tier.task)}</li>)}</ol>
    </div> },
    { key: "showcase", stage: "transfer", step: "成果展示 · 自我反思", title: "展示与自评", steps: 1, render: () => <div className="reflect-two is-even">
      <section className="reflect-panel">
        <h2>展示时说一说</h2>
        <ul className="reflect-starters">{script.showcase.map((question, index) => <li key={index}>{text(`show-${index}`, question)}</li>)}</ul>
      </section>
      <section className="reflect-panel">
        <h2>自评</h2>
        <ul className="reflect-stars">{script.selfCheck.map((criterion) => <li key={criterion}><span>{criterion}</span>
          <span role="radiogroup" aria-label={criterion}>{[1, 2, 3].map((value) => <button key={value} type="button" role="radio" aria-checked={stars[criterion] === value} aria-label={`${value} 颗星`} className={(stars[criterion] ?? 0) >= value ? "is-on" : ""} onClick={() => setStars((current) => ({ ...current, [criterion]: value }))}>★</button>)}</span>
        </li>)}</ul>
      </section>
    </div> },
    ...quizSlide("quiz"),
    { key: "summary", stage: "summary", step: "多元评价 · 复盘梳理", title: "回顾这节课", steps: 1, art: "stage-summary", render: () => <div className="reflect-wide">
      <h2>回顾这节课</h2>
      <ol className="reflect-roadmap is-done">{STAGES.slice(0, 4).map((stage) => <li key={stage.key} data-stage={stage.key}><b>{stage.name}</b><small>{stage.theme}</small></li>)}</ol>
      <ul className="reflect-starters">{script.wrapUp.map((question, index) => <li key={index}>{text(`wrap-${index}`, question)}</li>)}</ul>
      <div className="reflect-export-row">
        <button type="button" onClick={triggerExportSummary}>{exportNote || "导出本课课堂记录图（PNG）"}</button>
      </div>
    </div> },
    { key: "homework", stage: "summary", step: "反思成长档案", title: "课后任务", steps: 1, art: "homework", render: () => <div className="reflect-wide is-homework">
      <h2>课后任务</h2>
      {text("homework", script.homework, "p")}
      {practiceUrl && <div className="reflect-export-row">
        <button type="button" onClick={() => void openHomeworkQr()}>投影学生回家练唱码（扫码跟唱）</button>
      </div>}
    </div> },
  ];

  const updateCustomSlide = (id: string, patch: Partial<CustomSlide>) => {
    update((current) => ({
      customSlides: (current.customSlides ?? []).map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };
  const deleteCustomSlide = (id: string) => {
    const key = `custom-${id}`;
    update((current) => ({
      customSlides: (current.customSlides ?? []).filter((item) => item.id !== id),
      order: (current.order ?? []).filter((k) => k !== key),
      hidden: (current.hidden ?? []).filter((k) => k !== key),
    }));
    setPosition(({ slide, step }) => ({ slide: Math.max(0, Math.min(slide, Math.max(0, countsRef.current.length - 2))), step: Math.min(step, 0) }));
  };
  const openCustomImagePicker = (id: string) => {
    customImageTargetId.current = id;
    customImageInputRef.current?.click();
  };
  const onPickCustomImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    const targetId = customImageTargetId.current;
    if (!file || !targetId) return;
    try {
      const dataUrl = await compressSlideImage(file);
      updateCustomSlide(targetId, { imageDataUrl: dataUrl });
    } catch { /* ignore invalid image */ }
  };

  const customSlideObjs: Slide[] = (saved.customSlides ?? []).map((cs) => ({
    key: `custom-${cs.id}`,
    stage: "construct" as StageKey,
    step: "自定义页",
    title: cs.title.trim() || "自定义页",
    steps: 1,
    render: () => (
      preparing ? (
        <div className="reflect-wide reflect-custom-edit">
          <h2>自定义课件页</h2>
          <label><span>页面标题</span>
            <input value={cs.title} placeholder="例如：乐器实物观察 / 节奏卡片" onChange={(event) => updateCustomSlide(cs.id, { title: event.target.value })} />
          </label>
          <label><span>投影正文（大字展示给学生）</span>
            <textarea rows={4} value={cs.body} placeholder="输入要投在大屏上的核心内容，换行分段…" onChange={(event) => updateCustomSlide(cs.id, { body: event.target.value })} />
          </label>
          <label><span>教师提词备注（仅在提词卡与备课中可见）</span>
            <input value={cs.note ?? ""} placeholder="例如：提醒学生注意附点后的十六分音符" onChange={(event) => updateCustomSlide(cs.id, { note: event.target.value })} />
          </label>
          <div className="reflect-custom-actions">
            <button type="button" onClick={() => openCustomImagePicker(cs.id)}>
              {cs.imageDataUrl ? "更换配图" : "+ 插入本地图片"}
            </button>
            {cs.imageDataUrl && <button type="button" onClick={() => updateCustomSlide(cs.id, { imageDataUrl: undefined })}>移除配图</button>}
            <button type="button" className="is-danger" onClick={() => deleteCustomSlide(cs.id)}>删除此自定义页</button>
          </div>
          {cs.imageDataUrl && <figure className="reflect-custom-preview"><Picture src={cs.imageDataUrl} alt={cs.title || "自定义配图"} /></figure>}
        </div>
      ) : (
        <div className={`reflect-wide reflect-custom-view${cs.imageDataUrl ? " has-img" : ""}`}>
          <div className="reflect-custom-copy">
            <h2>{cs.title.trim() || "拓展展示"}</h2>
            {cs.body.split(/\r?\n/).filter((line) => line.trim()).map((line, idx) => <p key={idx}>{phrased(line)}</p>)}
          </div>
          {cs.imageDataUrl && <figure className="reflect-custom-img"><Picture src={cs.imageDataUrl} alt={cs.title || "自定义配图"} /></figure>}
        </div>
      )
    ),
  }));

  // 极简讲谱模式：专为常态课一线教师打造的“电子音乐黑板”——一屏直上大谱面 + 本课知识点胶囊速查。
  const scoreSlides: Slide[] = [
    {
      key: "s-score",
      stage: "construct",
      step: "极简讲谱",
      title: `${work} · 讲谱`,
      steps: 1,
      render: () => (
        <div className="reflect-wide is-practice reflect-score-mode">
          <div className="reflect-score-header">
            <div>
              <h2>{work}</h2>
              <small>{[bookName, unitName, scorePage ? `教材第 ${scorePage} 页` : ""].filter(Boolean).join(" · ")}</small>
            </div>
            {knowledgePoints.length > 0 && (
              <div className="reflect-score-points" aria-label="本课知识点快捷卡">
                {knowledgePoints.map((pt) => (
                  <button
                    key={pt.name}
                    type="button"
                    className={`pk-chip hue-${pt.hue}${highlightedPointName === pt.name ? " is-active" : ""}`}
                    onClick={() => openKnowledgePoint(pt.name)}
                    title={pt.bars.length ? `点击查看讲解，并在谱面标出第 ${pt.bars.slice(0, 5).map((b) => b + 1).join("、")} 小节` : "点击查看本课知识点讲解"}
                  >
                    {pt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {melody?.length
            ? <MelodySet melodies={melody} large notationStyle={notationStyle} highlightedBars={highlightedBars} />
            : scores.length > 0
              ? <Picture className="reflect-score-only" src={assetUrl(scores[0].url)} alt={scores[0].title ?? "教材谱例"} />
              : <p className="reflect-lead">{phrased("本课暂未收录交互乐谱，可点底部「音视频」直接播放本机原曲或伴奏。")}</p>}
        </div>
      ),
    },
    ...(melody?.length && scores.length > 0 ? [{
      key: "s-scan",
      stage: "summary" as StageKey,
      step: "教材原谱",
      title: "教材原谱对照",
      steps: Math.max(1, scores.length),
      render: (step: number) => (
        <div className="reflect-wide">
          <h2>教材原谱对照</h2>
          <figure className="reflect-score">
            <Picture src={assetUrl(scores[Math.min(step, scores.length - 1)].url)} alt={scores[Math.min(step, scores.length - 1)].title ?? "教材谱例"} />
            {scores.length > 1 && <figcaption>谱例 {step + 1} / {scores.length}</figcaption>}
          </figure>
        </div>
      ),
    }] : []),
  ];

  const baseSlides = model === "regular" ? regularSlides : model === "score" ? scoreSlides : reflectiveSlides;
  const allSlides = applySlideOrder([...baseSlides, ...customSlideObjs], saved.order);
  const hidden = useMemo(() => new Set(saved.hidden ?? []), [saved.hidden]);
  const visibleSlides = allSlides.filter((slide) => !hidden.has(slide.key));
  const slides = preparing || !visibleSlides.length ? allSlides : visibleSlides;
  const [position, setPosition] = useState({ slide: 0, step: 0 });
  const slideSteps = slides.map((item) => item.steps);
  const countsRef = useRef(slideSteps);
  useEffect(() => { countsRef.current = slideSteps; });
  const forward = useCallback(() => setPosition(({ slide, step }) => {
    const counts = countsRef.current;
    const cur = Math.min(slide, Math.max(0, counts.length - 1));
    return step + 1 < (counts[cur] ?? 1) ? { slide: cur, step: step + 1 } : cur + 1 < counts.length ? { slide: cur + 1, step: 0 } : { slide: cur, step };
  }), []);
  const back = useCallback(() => setPosition(({ slide, step }) => {
    const counts = countsRef.current;
    const cur = Math.min(slide, Math.max(0, counts.length - 1));
    return step > 0 ? { slide: cur, step: step - 1 } : cur > 0 ? { slide: cur - 1, step: Math.max(0, (counts[cur - 1] ?? 1) - 1) } : { slide: cur, step };
  }), []);
  const goTo = useCallback((index: number) => setPosition({ slide: index, step: 0 }), []);
  const setModel = (next: Model) => {
    try { window.localStorage.setItem(MODEL_KEY, next); } catch { /* 不保存也能上课 */ }
    setModelState(next);
    setPosition({ slide: 0, step: 0 });
  };

  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  // 课堂工具：右下角圆钮打开“音乐探索与创造”，盖在课件上；关上后回到原来那一页。
  const renderTool = useExplorationTools();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolView, setToolView] = useState<ExplorationView>("compose");
  const toolsOpenRef = useRef(false);
  useEffect(() => { toolsOpenRef.current = toolsOpen; }, [toolsOpen]);
  const toolsButtonRef = useRef<HTMLButtonElement | null>(null);
  const toolsCloseRef = useRef<HTMLButtonElement | null>(null);
  const closeTools = useCallback(() => setToolsOpen(false), [setToolsOpen]);
  const toolsWereOpen = useRef(false);
  useEffect(() => {
    if (toolsOpen) toolsCloseRef.current?.focus();
    else if (toolsWereOpen.current) toolsButtonRef.current?.focus();
    toolsWereOpen.current = toolsOpen;
  }, [toolsOpen]);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const activePlayer = useCallback(() => stageRef.current?.querySelector<HTMLElement>(".melody-player") ?? null, []);
  const togglePlayback = useCallback(() => { stageRef.current?.querySelector<HTMLButtonElement>(".melody-play")?.click(); }, []);
  const triggerStageVocalMix = useCallback(() => { activePlayer()?.dispatchEvent(new CustomEvent("yapu:cycle-vocal-mix")); }, [activePlayer]);
  const triggerStagePitchCue = useCallback(() => { activePlayer()?.dispatchEvent(new CustomEvent("yapu:pitch-cue")); }, [activePlayer]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      // While a tool is open its own keys (1–5, space…) belong to it; Esc only closes the tool panel.
      if (toolsOpenRef.current) {
        if (event.key === "Escape" && !target?.closest("textarea, input, [contenteditable=true]")) { event.preventDefault(); closeTools(); }
        return;
      }
      if (target?.closest("textarea, input, [contenteditable=true]")) { if (event.key === "Escape") target.blur(); return; }
      const onWidget = Boolean(target?.closest("button, select, a, summary, audio, video"));
      const noMods = !event.ctrlKey && !event.metaKey && !event.altKey;
      if (event.key === "Escape") {
        event.preventDefault();
        if (blackoutRef.current) setBlackout(false);
        else if (moreMenuOpenRef.current) setMoreMenuOpen(false);
        else if (annotatingRef.current) setAnnotating(false);
        else if (knowledgeOpenRef.current) setKnowledgeOpen(false);
        else if (podiumOpenRef.current) setPodiumOpen(false);
        else if (mediaOpenRef.current) setMediaOpen(false);
        else if (teleprompterOpenRef.current) setTeleprompterOpen(false);
        else closeRef.current();
      }
      else if ((event.key === "b" || event.key === "B") && noMods) {
        event.preventDefault();
        setBlackout((on) => !on);
      }
      else if ((event.key === "v" || event.key === "V") && noMods && !blackoutRef.current) {
        const player = activePlayer();
        if (player) { event.preventDefault(); player.dispatchEvent(new CustomEvent("yapu:cycle-vocal-mix")); }
      }
      else if ((event.key === "p" || event.key === "P") && noMods && !blackoutRef.current) {
        const player = activePlayer();
        if (player) { event.preventDefault(); player.dispatchEvent(new CustomEvent("yapu:pitch-cue")); }
      }
      else if ((event.key === "PageDown" || event.key === "PageUp") && !blackoutRef.current) {
        event.preventDefault();
        const player = activePlayer();
        const action = resolveClickerAction(event.key, clickerModeRef.current, {
          hasPlayer: Boolean(player),
          followActive: player?.getAttribute("data-follow-active") === "1",
        });
        if (action === "forward") forward();
        else if (action === "back") back();
        else if (action === "toggle-play") togglePlayback();
        else if (action === "follow-next") player?.dispatchEvent(new CustomEvent("yapu:follow-next"));
        else if (action === "follow-repeat") player?.dispatchEvent(new CustomEvent("yapu:follow-repeat"));
        else if (action === "pitch-cue") player?.dispatchEvent(new CustomEvent("yapu:pitch-cue"));
      }
      else if (event.key === "ArrowRight" && !blackoutRef.current) { event.preventDefault(); forward(); }
      else if (event.key === "ArrowLeft" && !blackoutRef.current) { event.preventDefault(); back(); }
      else if (event.key === " " && !onWidget) { event.preventDefault(); togglePlayback(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activePlayer, back, forward, togglePlayback, closeTools]);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const canFullscreen = typeof document !== "undefined" && document.fullscreenEnabled;
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen?.();
    };
  }, []);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { dialogRef.current?.focus(); }, []);

  // 备课里隐藏页面后页数会变少，当前位置按新页数收拢。
  const current = Math.min(position.slide, slides.length - 1);
  const slide = slides[current];
  const stageIndex = Math.max(0, stages.findIndex((stage) => stage.key === slide.stage));
  const stage = stages[stageIndex];


  // 内容自适应：在首帧绘制前同步量一次并直接写 DOM zoom，零二次 React 重渲染、零动画中途跳帧。
  const fitRef = useRef<HTMLDivElement | null>(null);
  const slideKey = slide.key;
  const step = position.step;
  useLayoutEffect(() => {
    const stageEl = stageRef.current, content = fitRef.current;
    if (!stageEl || !content) return;
    let raf = 0;
    const applyFit = () => {
      const avail = stageEl.clientHeight;
      if (!(avail > 0)) return;
      // 先在原比例下同步测量自然高度（发生在浏览器 paint 之前，肉眼无闪跳）。
      content.style.zoom = "";
      const natural = content.offsetHeight;
      if (!(natural > 0)) return;
      if (natural <= avail) {
        stageEl.style.overflowY = "hidden";
        return;
      }
      let target = Math.max(0.5, Math.min(1, (avail - 12) / natural));
      content.style.zoom = String(target);
      // 缩小后文字可能变少换行，如仍略溢出再同步收紧一次，杜绝多帧 rAF 抖动。
      const afterHeight = content.getBoundingClientRect().height;
      if (afterHeight > avail + 1) {
        target = Math.max(0.5, target * ((avail - 12) / afterHeight));
        content.style.zoom = String(target);
      }
      const finalHeight = content.getBoundingClientRect().height;
      stageEl.style.overflowY = finalHeight <= avail + 1 ? "hidden" : "";
    };
    applyFit();
    // 仅监听舞台视口尺寸变化（窗口缩放/全屏切换），不在翻页动画期间重复触发。
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(applyFit);
    });
    observer.observe(stageEl);
    return () => { observer.disconnect(); cancelAnimationFrame(raf); };
  }, [slideKey, step, preparing, compact]);

  // 进入上课模式就把各页要用的图（谱例、情境图、主题图）先拉回并预解码到 GPU/位图缓存，翻页零解码卡顿。
  const preloadList = [artUrl, ...scores.map((score) => assetUrl(score.url)),
    ...slides.map((item) => (item.art ? (slotArt && SKIN_SLOTS.has(item.art) ? sharedAssetUrl(slotArt) : assetUrl(`art/lesson/${item.art}.webp`)) : ""))].filter(Boolean).join("\n");
  const preloaded = useRef<HTMLImageElement[]>([]);
  useEffect(() => {
    preloaded.current = [...new Set(preloadList.split("\n").filter(Boolean))].map((url) => {
      const image = new Image();
      image.decoding = "async";
      image.src = url;
      void image.decode?.().catch(() => {});
      return image;
    });
    return () => { preloaded.current = []; };
  }, [preloadList]);

  // 难点突破页的谱面在框内滚动：播放时把正在唱的音保持在可见范围里。
  useEffect(() => {
    if (!slideKey.endsWith("practice") || !stageRef.current) return;
    const root = stageRef.current;
    const follow = () => {
      const note = root.querySelector<HTMLElement>(".melody-score .is-active");
      const box = note?.closest<HTMLElement>(".melody-score");
      if (!note || !box || box.scrollHeight <= box.clientHeight) return;
      const top = note.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (top < 0 || top > box.clientHeight - 60) box.scrollTop += top - box.clientHeight / 3;
    };
    const observer = new MutationObserver(follow);
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [slideKey]);

  const isHidden = hidden.has(slide.key);
  const canToggleHidden = isHidden || visibleSlides.length > 1;
  const toggleHidden = () => update({ hidden: isHidden ? [...hidden].filter((key) => key !== slide.key) : [...hidden, slide.key] });
  const addCustomSlide = () => {
    const newSlide = createCustomSlide();
    const newKey = `custom-${newSlide.id}`;
    const currentKeys = allSlides.map((item) => item.key);
    const insertAt = Math.max(0, currentKeys.indexOf(slide.key) + 1);
    const nextOrder = [...currentKeys.slice(0, insertAt), newKey, ...currentKeys.slice(insertAt)];
    update({ customSlides: [...(saved.customSlides ?? []), newSlide], order: nextOrder });
    setPreparing(true);
    setPosition({ slide: insertAt, step: 0 });
  };
  const moveCurrentSlide = (delta: -1 | 1) => {
    const keys = allSlides.map((item) => item.key);
    const idx = keys.indexOf(slide.key);
    const nextOrder = moveSlideKey(keys, idx, delta);
    if (nextOrder === keys) return;
    update({ order: nextOrder });
    setPosition({ slide: idx + delta, step: 0 });
  };
  const triggerExportSummary = () => {
    const ok = exportClassroomSummaryPng({
      work,
      bookName,
      unitName,
      modelLabel: MODELS[model],
      picks,
      boards,
      stars,
      groupScores,
    });
    setExportNote(ok ? "✓ 课堂记录图已保存" : "导出失败");
    window.setTimeout(() => setExportNote(""), 3000);
  };
  const triggerExportPrepPack = () => {
    const json = serializeLessonPrepPack({ workId, workName: work, model, saved });
    const ok = downloadLessonPrepPack(json, work);
    setExportNote(ok ? "✓ 备课包已保存（可带到教室导入）" : "导出失败");
    window.setTimeout(() => setExportNote(""), 3500);
  };
  const triggerExportPptx = () => {
    const edited = (id: string, fallback: string) => saved.edits?.[id] ?? fallback;
    const deckSlides = (visibleSlides.length ? visibleSlides : allSlides).map((item): PptxSlideSpec => {
      const stageMeta = stages.find((st) => st.key === item.stage);
      const kicker = [stageMeta?.name, item.step].filter(Boolean).join(" · ");
      const baseNote = [
        DESIGN_NOTES[item.key] ? `设计意图：${DESIGN_NOTES[item.key]}` : "",
        item.key === "r-cover" || item.key === "cover"
          ? `教学重点：${edited("r-focus-key", regular.focus.key)}\n教学难点：${edited("r-focus-hard", regular.focus.hard)}`
          : "",
        saved.boardNote && (item.key === "r-review" || item.key === "summary" || item.key === "s-score")
          ? `板书设计：\n${saved.boardNote}`
          : "",
      ].filter(Boolean).join("\n");

      if (item.key.startsWith("custom-")) {
        const cs = (saved.customSlides ?? []).find((c) => `custom-${c.id}` === item.key);
        return {
          stage: item.stage,
          kicker: "自定义拓展页",
          title: cs?.title.trim() || item.title,
          bullets: (cs?.body ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
          imageDataUrl: cs?.imageDataUrl,
          notes: cs?.note || baseNote || undefined,
        };
      }
      if (item.key === "r-cover" || item.key === "cover") {
        return {
          isCover: true,
          stage: item.stage,
          kicker: [bookName, unitName].filter(Boolean).join(" · ") || "芽谱 AI · 音乐教学课件",
          title: work,
          subtitle: `${LESSON_KINDS[kind]} · ${MODELS[model]}${scorePage ? ` · 教材第 ${scorePage} 页` : ""}`,
          bullets: [
            ...creators.map((c) => `${c.label}：${c.value}`),
            ...stages.map((st, idx) => `环节 ${idx + 1}：${st.name}（${st.theme} · ${st.minutes} 分钟）`),
          ],
          notes: baseNote || undefined,
        };
      }
      if (item.key === "s-score") {
        return {
          stage: item.stage,
          kicker,
          title: `${work} · 讲谱要点`,
          subtitle: [bookName, unitName, scorePage ? `教材第 ${scorePage} 页` : ""].filter(Boolean).join(" · "),
          bullets: [
            ...knowledgePoints.map((pt) => `${pt.label}（${pt.groupName}）${pt.defs[0]?.text ? `：${pt.defs[0].text}` : ""}`),
            ...elements.map((fact) => `${fact.label}：${fact.value}`),
          ].slice(0, 8),
          notes: baseNote || undefined,
        };
      }
      if (item.key === "r-warmup") return { stage: item.stage, kicker, title: regular.warmup.title, bullets: regular.warmup.steps.map((s, i) => edited(`r-warmup-${i}`, s)), notes: baseNote || undefined };
      if (item.key === "r-scene" || item.key === "scene") return { stage: item.stage, kicker, title: item.title, subtitle: edited(item.key, item.key === "scene" ? script.scene : regular.scene), bullets: culture.map((f) => `${f.label}：${f.value}`), notes: baseNote || undefined };
      if (item.key === "r-first") return { stage: item.stage, kicker, title: item.title, bullets: [...regular.firstListen.questions.map((q, i) => edited(`r-first-${i}`, q)), ...regular.firstListen.rows.map((r) => `${r.label}：${r.options.join(" / ")}`)], notes: baseNote || undefined };
      if (item.key === "r-elements" || item.key === "elements") return { stage: item.stage, kicker, title: item.title, bullets: [...elements.map((f) => `${f.label}：${f.value}`), ...(item.key === "r-elements" ? regular.secondListen.map((q, i) => edited(`r-second-${i}`, q)) : [])], notes: baseNote || undefined };
      if (item.key === "r-learn") return { stage: item.stage, kicker, title: regular.learn.title, bullets: regular.learn.steps.map((s, i) => edited(`r-learn-${i}`, s)), notes: baseNote || undefined };
      if (item.key === "r-practice" || item.key === "practice") return { stage: item.stage, kicker, title: item.title, subtitle: edited(item.key, item.key === "practice" ? script.practiceTip : regular.practiceTip), bullets: knowledgePoints.slice(0, 5).map((pt) => `关注要点 · ${pt.label}${pt.bars.length ? `（第 ${pt.bars.slice(0, 6).map((b) => b + 1).join("、")} 小节）` : ""}`), notes: baseNote || undefined };
      if (item.key === "r-perform") return { stage: item.stage, kicker, title: regular.perform.title, bullets: [...regular.perform.forms.map((f, i) => edited(`r-perform-${i}`, f)), ...tasks.map((t) => `教材活动：${t.text}`)], notes: baseNote || undefined };
      if (item.key === "r-create") return { stage: item.stage, kicker, title: regular.create.title, bullets: regular.create.tasks.map((tier, i) => `【${tier.level}】${edited(`r-create-${i}`, tier.task)}`), notes: baseNote || undefined };
      if (item.key === "r-culture") return { stage: item.stage, kicker, title: item.title, subtitle: edited("r-culture", regular.culture), bullets: culture.map((f) => `${f.label}：${f.value}`), notes: baseNote || undefined };
      if (item.key === "r-quiz" || item.key === "quiz") return { stage: item.stage, kicker, title: "小测验", bullets: questions.map((q, i) => `${i + 1}. ${q.prompt}（${q.options.map((opt, k) => `${"ABCD"[k]}.${opt}`).join("  ")}）`), notes: `参考答案：\n${questions.map((q, i) => `${i + 1}. ${q.answer}`).join("\n")}` };
      if (item.key === "r-review") return { stage: item.stage, kicker, title: item.title, bullets: regular.review.map((r, i) => `${r.area}：${edited(`r-review-${i}`, r.text)}`), notes: baseNote || undefined };
      if (item.key === "r-homework" || item.key === "homework") return { stage: item.stage, kicker, title: item.title, subtitle: edited(item.key, item.key === "homework" ? script.homework : regular.homework), notes: baseNote || undefined };
      if (item.key === "wonder") return { stage: item.stage, kicker, title: item.title, bullets: script.questionStarters.map((s, i) => edited(`starter-${i}`, s)), notes: baseNote || undefined };
      if (item.key === "perceive") return { stage: item.stage, kicker, title: item.title, subtitle: edited("perceive", script.perceive.task), bullets: script.perceive.rows.map((r) => `${r.label}：${r.options.join(" / ")}`), notes: baseNote || undefined };
      if (item.key === "conflict") return { stage: item.stage, kicker, title: item.title, bullets: script.conflicts.map((q, i) => edited(`conflict-${i}`, q)), notes: baseNote || undefined };
      if (item.key === "self") return { stage: item.stage, kicker, title: item.title, bullets: script.selfReflect.map((q, i) => edited(`self-${i}`, q)), notes: baseNote || undefined };
      if (item.key === "group") return { stage: item.stage, kicker, title: item.title, subtitle: edited("group", script.groupTask), bullets: script.roles.map((r, i) => `${edited(`role-${i}`, r.role)}：${edited(`duty-${i}`, r.duty)}`), notes: baseNote || undefined };
      if (item.key === "chain") return { stage: item.stage, kicker, title: item.title, bullets: script.chain.map((q, i) => edited(`chain-${i}`, q)), notes: baseNote || undefined };
      if (item.key === "consensus") return { stage: item.stage, kicker, title: item.title, bullets: boards.map((b, i) => `第 ${i + 1} 组：${b.trim() || "（课堂现场记录）"}`), notes: baseNote || undefined };
      if (item.key === "transfer") return { stage: item.stage, kicker, title: item.title, bullets: script.transfer.map((tier, i) => `【${tier.level}】${edited(`transfer-${i}`, tier.task)}`), notes: baseNote || undefined };
      if (item.key === "showcase") return { stage: item.stage, kicker, title: item.title, bullets: [...script.showcase.map((q, i) => edited(`show-${i}`, q)), ...script.selfCheck.map((c) => `自评：${c}`)], notes: baseNote || undefined };
      if (item.key === "summary") return { stage: item.stage, kicker, title: item.title, bullets: script.wrapUp.map((q, i) => edited(`wrap-${i}`, q)), notes: baseNote || undefined };
      return { stage: item.stage, kicker, title: item.title, notes: baseNote || undefined };
    });
    const ok = downloadPptx(buildPptxBytes({ workName: work, slides: deckSlides }), work);
    setExportNote(ok ? "✓ PPTX 课件已保存（含演讲者备注）" : "导出失败");
    window.setTimeout(() => setExportNote(""), 3500);
  };
  const onImportPrepPack = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const textContent = await file.text();
      const result = parseLessonPrepPack(textContent);
      if (!result.ok) {
        setExportNote(`导入失败：${result.error}`);
        window.setTimeout(() => setExportNote(""), 4000);
        return;
      }
      const { pack } = result;
      const incoming = pack.saved;
      const nextSaved: Saved = {
        kind: incoming.kind && incoming.kind in LESSON_KINDS ? incoming.kind as LessonKind : undefined,
        skin: incoming.skin === "none" ? "none" : (incoming.skin && isSkinKey(incoming.skin) ? incoming.skin : undefined),
        hidden: incoming.hidden,
        edits: incoming.edits,
        syncedFromPlanAt: incoming.syncedFromPlanAt,
        boardNote: incoming.boardNote,
        customSlides: incoming.customSlides,
        order: incoming.order,
        compact: incoming.compact,
      };
      writeSaved(storageKey, nextSaved);
      setSettings({ saved: nextSaved, legacy: null });
      if (pack.model) setModel(pack.model);
      setPosition({ slide: 0, step: 0 });
      const crossNote = pack.workId && pack.workId !== workId && pack.workName ? `（原曲目：${pack.workName}）` : "";
      setExportNote(`✓ 已导入备课包${crossNote}`);
      window.setTimeout(() => setExportNote(""), 4000);
    } catch {
      setExportNote("导入失败：无法读取该文件");
      window.setTimeout(() => setExportNote(""), 4000);
    }
  };
  const activeCustomSlide = slide.key.startsWith("custom-") ? (saved.customSlides ?? []).find((cs) => `custom-${cs.id}` === slide.key) : undefined;
  const currentAllIndex = allSlides.findIndex((item) => item.key === slide.key);
  const togglePreparing = () => {
    const next = !preparing;
    const nextSlides = next || !visibleSlides.length ? allSlides : visibleSlides;
    const index = nextSlides.findIndex((item) => item.key === slide.key);
    setPosition({ slide: index >= 0 ? index : Math.min(current, nextSlides.length - 1), step: index >= 0 ? position.step : 0 });
    setPreparing(next);
  };

  const swipeStart = useRef<{ x: number; y: number; t: number } | null>(null);
  const onStagePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch" || annotating || preparing) return;
    const el = event.target as HTMLElement | null;
    if (el?.closest("input, textarea, select, button, audio, video, .melody-score")) return;
    swipeStart.current = { x: event.clientX, y: event.clientY, t: Date.now() };
  };
  const onStagePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || event.pointerType !== "touch" || annotating || preparing) return;
    const dir = detectHorizontalSwipe(event.clientX - start.x, event.clientY - start.y, Date.now() - start.t);
    if (dir === 1) forward();
    else if (dir === -1) back();
  };

  return <div ref={dialogRef} className={`present reflect${compact ? " is-compact-screen" : ""}${annotating ? " is-annotating" : ""}`} data-stage={slide.stage} data-slide={slide.key} role="dialog" aria-modal="true" aria-label={`上课模式 · ${MODELS[model]}`} tabIndex={-1}
    style={artUrl ? { "--art": `url("${artUrl}")` } as CSSProperties : undefined}>
    <header className="reflect-band">
      <span className="reflect-band-stage"><em>{model === "score" ? (stageIndex === 0 ? "讲谱" : "原谱") : (model === "regular" ? REGULAR_ORDINALS : STAGE_ORDINALS)[stageIndex]}</em>{stage.name} · {stage.theme}</span>
      <span className="reflect-band-step">{slide.step}</span>
      <ol className="reflect-band-progress" aria-hidden="true">{stages.map((item, index) => <li key={item.key} data-stage={item.key} className={index < stageIndex ? "is-past" : index === stageIndex ? "is-now" : ""} style={{ flexGrow: item.minutes }} />)}</ol>
      <StageTimer key={`${model}-${slide.stage}`} minutes={stage.minutes} />
    </header>
    {preparing && <div className="reflect-prep">
      <div className="reflect-prep-tools">
        <label>课型
          <select value={kind} onChange={(event) => update({ kind: event.target.value as LessonKind })}>
            {(Object.keys(LESSON_KINDS) as LessonKind[]).map((key) => <option key={key} value={key}>{LESSON_KINDS[key]}</option>)}
          </select>
        </label>
        <label>主题图
          <select value={saved.skin ?? "auto"} onChange={(event) => update({ skin: event.target.value === "auto" ? undefined : event.target.value as SkinKey | "none" })}>
            <option value="auto">{workArt ? "自动（本课插图）" : autoSkin ? `自动（${SKIN_NAMES[autoSkin]}）` : "自动（通用插画）"}</option>
            <option value="none">不用主题图</option>
            {(Object.keys(SKIN_NAMES) as SkinKey[]).map((key) => <option key={key} value={key}>{SKIN_NAMES[key]}</option>)}
          </select>
        </label>
        <button type="button" aria-pressed={isHidden} disabled={!canToggleHidden} onClick={toggleHidden}>{isHidden ? "上课时显示这一页" : "上课时隐藏这一页"}</button>
        <button type="button" onClick={addCustomSlide}>+ 插一页</button>
        <button type="button" disabled={currentAllIndex <= 0} onClick={() => moveCurrentSlide(-1)} title="把当前页向前移一页">← 左移</button>
        <button type="button" disabled={currentAllIndex < 0 || currentAllIndex >= allSlides.length - 1} onClick={() => moveCurrentSlide(1)} title="把当前页向后移一页">右移 →</button>
        {saved.order && saved.order.length > 0 && <button type="button" onClick={() => update({ order: undefined })}>恢复顺序</button>}
        <label className="reflect-compact-toggle">
          <input type="checkbox" checked={compact} onChange={(event) => update({ compact: event.target.checked })} />
          大屏大字
        </label>
        <button type="button" onClick={triggerExportSummary}>导出课堂记录</button>
        <button type="button" onClick={triggerExportPptx} title="导出标准 16:9 PPTX 课件（含老师修改、自定义页与演讲者备注），可直接交教务或导入希沃白板">导出 PPTX 课件</button>
        <button type="button" onClick={triggerExportPrepPack} title="把本课的插页、调序、隐藏页、改写提问和板书打包成文件，带到教室电脑直接导入">导出备课包</button>
        <button type="button" onClick={() => prepImportInputRef.current?.click()} title="从家里或同事发来的备课包文件恢复本课设置">导入备课包</button>
        {exportNote && <span className="reflect-sync-badge">{exportNote}</span>}
        {!canToggleHidden && <span>上课至少保留一页。</span>}
        {!visibleSlides.length && <span>旧设置隐藏了全部页面，上课时会恢复显示。</span>}
        {legacy && <button type="button" onClick={() => update(legacy)}>将旧投屏设置导入本册</button>}
        {saved.edits && Object.keys(saved.edits).length > 0 && <button type="button" onClick={() => update({ edits: {}, syncedFromPlanAt: undefined })}>恢复默认文字</button>}
        {saved.syncedFromPlanAt && <span className="reflect-sync-badge">✓ 已同步智能备课教案</span>}
        <span>虚线框里的文字可直接改写；导出备课包可带到教室电脑一键导入。</span>
      </div>
      <aside className="reflect-teacher" aria-label="教师提示（课堂上不显示）">
        <p><b>设计意图</b>{DESIGN_NOTES[slide.key]}</p>
        {saved.boardNote && <p><b>板书设计（同步自教案）</b><span className="reflect-board-note">{saved.boardNote}</span></p>}
        {(slide.key === "cover" || slide.key === "r-cover") && <p><b>课标依据</b>{regular.standard.band} · 学习任务“{regular.standard.task}”（{STANDARD}第 {regular.standard.page} 页）</p>}
        {(slide.key === "cover" || slide.key === "wonder") && <div className="reflect-teacher-goals"><b>教学目标</b>
          <ul>{script.goals.map((goal, index) => <li key={goal.area}><em>{goal.area}</em>{text(`goal-${index}`, goal.text)}</li>)}</ul>
        </div>}
        {slide.key === "r-cover" && <div className="reflect-teacher-goals"><b>核心素养目标</b>
          <ul>{regular.goals.map((goal, index) => <li key={goal.area}><em>{goal.area}</em>{text(`r-goal-${index}`, goal.text)}</li>)}</ul>
        </div>}
        {slide.key === "r-cover" && <div className="reflect-teacher-goals"><b>教学重难点</b>
          <ul><li><em>重点</em>{text("r-focus-key", regular.focus.key)}</li><li><em>难点</em>{text("r-focus-hard", regular.focus.hard)}</li></ul>
        </div>}
      </aside>
    </div>}
    <div className="present-stage-wrap">
      <div className={`present-stage${preparing && isHidden ? " is-muted" : ""}${slide.art ? " has-art" : ""}`} key={`${slide.key}-${kind}-${model}`} ref={stageRef} onPointerDown={onStagePointerDown} onPointerUp={onStagePointerUp}>
        {slide.art && (slotArt && SKIN_SLOTS.has(slide.art)
          ? <Picture className="reflect-art is-skin" src={sharedAssetUrl(slotArt)} art={skin ?? `work-${workId}`} />
          : <Picture className="reflect-art" src={assetUrl(`art/lesson/${slide.art}.webp`)} art={slide.art} />)}
        <div className="present-fit" ref={fitRef}>{slide.render(Math.min(position.step, slide.steps - 1))}</div>
      </div>
      <AnnotationLayer
        active={annotating}
        pen={pen}
        strokes={strokesBySlide[slide.key] ?? EMPTY_STROKES}
        onStrokesChange={(next) => setStrokesBySlide((prev) => ({ ...prev, [slide.key]: next }))}
      />
    </div>
    <input ref={mediaInputRef} type="file" accept="audio/*,video/*" multiple hidden onChange={(event) => void onAddLocalMedia(event)} />
    <input ref={customImageInputRef} type="file" accept="image/*" hidden onChange={(event) => void onPickCustomImage(event)} />
    <input ref={prepImportInputRef} type="file" accept=".json,application/json" hidden onChange={(event) => void onImportPrepPack(event)} />
    {knowledgeOpen && knowledgePoints.length > 0 && (
      <KnowledgeDrawer
        points={knowledgePoints}
        selectedName={selectedPointName}
        highlightedName={highlightedPointName}
        onSelect={setSelectedPointName}
        onToggleHighlight={togglePointHighlight}
        onClose={() => setKnowledgeOpen(false)}
      />
    )}
    {teleprompterOpen && (
      <TeleprompterCard
        slideTitle={slide.title}
        designNote={DESIGN_NOTES[slide.key]}
        customNote={activeCustomSlide?.note}
        focusKey={saved.edits?.["r-focus-key"] ?? regular.focus.key}
        focusHard={saved.edits?.["r-focus-hard"] ?? regular.focus.hard}
        boardNote={saved.boardNote}
        compact={compact}
        onToggleCompact={() => update({ compact: !compact })}
        onClose={() => setTeleprompterOpen(false)}
      />
    )}
    {annotating && (
      <AnnotationToolbar
        pen={pen}
        hasStrokes={(strokesBySlide[slide.key]?.length ?? 0) > 0}
        onPenChange={setPen}
        onUndo={() => setStrokesBySlide((prev) => ({ ...prev, [slide.key]: (prev[slide.key] ?? []).slice(0, -1) }))}
        onClear={() => setStrokesBySlide((prev) => ({ ...prev, [slide.key]: [] }))}
        onClose={() => setAnnotating(false)}
      />
    )}
    {mediaOpen && (
      <LocalMediaDock
        items={localMedia}
        activeId={activeMediaId}
        onSelect={setActiveMediaId}
        onRoleChange={onRoleChangeLocalMedia}
        onRemove={onRemoveLocalMedia}
        onAddClick={() => mediaInputRef.current?.click()}
        onClose={() => setMediaOpen(false)}
      />
    )}
    {podiumOpen && <PodiumToolkit defaultMeter={melody?.[0]?.meter} defaultBpm={melody?.[0]?.bpm} groupScores={groupScores} onGroupScoresChange={setGroupScores} onClose={() => setPodiumOpen(false)} />}
    {homeworkQr && (
      <QrCard
        title={`${work} · 学生回家练唱码`}
        url={homeworkQr.url}
        svg={homeworkQr.svg}
        tip="请家长或同学扫码打开极简练唱卡，回家跟着原速/慢速范唱练习。"
        onClose={() => setHomeworkQr(null)}
      />
    )}
    {blackout && <BlackoutCurtain workName={work} onDismiss={() => setBlackout(false)} />}
    {moreMenuOpen && (
      <div className="present-more-popover" role="group" aria-label="更多课堂工具">
        {knowledgePoints.length > 0 && <button type="button" aria-pressed={knowledgeOpen} onClick={() => { setKnowledgeOpen((on) => !on); setMoreMenuOpen(false); }}>知识点速查</button>}
        <button type="button" aria-pressed={teleprompterOpen} onClick={() => { setTeleprompterOpen((on) => !on); setMoreMenuOpen(false); }}>教师提词卡</button>
        <button type="button" aria-pressed={mediaOpen} onClick={() => { setMediaOpen((on) => !on); setMoreMenuOpen(false); }}>{localMedia.length ? `本地音视频 (${localMedia.length})` : "挂载本地音视频"}</button>
        <button type="button" aria-pressed={blackout} onClick={() => { setBlackout((on) => !on); setMoreMenuOpen(false); }}>黑屏纯听（B）</button>
        <button type="button" aria-pressed={clickerMode === "teach"} onClick={toggleClickerMode} title="翻页笔模式：教唱模式下 PageDown=播停/下一句、PageUp=给起音/重唱本句；方向键始终翻页">
          {clickerMode === "teach" ? "✓ 翻页笔：教唱控制" : "翻页笔：常规翻页"}
        </button>
        <button type="button" aria-pressed={preparing} onClick={() => { togglePreparing(); setMoreMenuOpen(false); }}>{preparing ? "完成备课" : "进入备课"}</button>
        {canFullscreen && <button type="button" onClick={() => { toggleFullscreen(); setMoreMenuOpen(false); }}>{isFullscreen ? "退出全屏" : "全屏授课"}</button>}
      </div>
    )}
    <footer className="present-bar">
      <span>{work} · {LESSON_KINDS[kind]}</span>
      <div className="present-model" role="radiogroup" aria-label="课堂模式">{(Object.keys(MODELS) as Model[]).map((key) => <button key={key} type="button" role="radio" aria-checked={model === key} className={model === key ? "is-active" : ""} onClick={() => setModel(key)}>{key === "regular" ? "常规课" : key === "score" ? "讲谱" : "反思型"}</button>)}</div>
      <nav className="reflect-dots" aria-label="页面">{slides.map((item, index) => <button key={item.key} type="button" data-stage={item.stage}
        className={`${index === current ? "active" : ""}${hidden.has(item.key) ? " is-hidden" : ""}`} aria-label={`第 ${index + 1} 页 ${item.title}`} aria-current={index === current ? "step" : undefined}
        style={{ "--i": index } as CSSProperties} onClick={() => goTo(index)} />)}</nav>
      <div className="present-nav">
        {Boolean(melody?.length) && /^(r-first|r-elements|r-learn|r-practice|s-score|perceive|practice)$/.test(slide.key) && <>
          <button type="button" className="is-touch-action" title="底栏快速播放/暂停（空格）" onClick={togglePlayback}>播/停</button>
          <button type="button" className="is-touch-action" title="原唱 / 轻伴唱 / 纯伴奏不断流热切（快捷键 V）" onClick={triggerStageVocalMix}>原/伴</button>
          <button type="button" className="is-touch-action" title="一键给起音：1-3-5 → 首音（快捷键 P）" onClick={triggerStagePitchCue}>起音</button>
        </>}
        {clickerMode === "teach" && <button type="button" className="is-clicker-badge" title="当前翻页笔控制教唱（PageDown 播停/下一句，PageUp 起音/重来），点此切回翻页" onClick={toggleClickerMode}>笔控教唱</button>}
        <button type="button" aria-pressed={annotating} title="在乐谱或课件上直接画线圈重点" onClick={() => setAnnotating((on) => !on)}>画笔</button>
        <button type="button" aria-pressed={podiumOpen} title="讲台工具：节拍器、定音琴键、动态指挥与柯尔文手势、倒计时、点名" onClick={() => setPodiumOpen((on) => !on)}>讲台</button>
        <button type="button" className={`present-more-btn${moreMenuOpen ? " is-open" : ""}`} aria-expanded={moreMenuOpen} title="更多课堂功能（知识点、提词卡、音视频、黑屏、翻页笔、备课、全屏）" onClick={() => setMoreMenuOpen((on) => !on)}>
          更多{localMedia.length || preparing ? " ·" : ""}
        </button>
        <button type="button" onClick={back} aria-label="上一段"><WorkbenchIcon name="left" /><span>上一段</span></button>
        <button type="button" className="is-next" onClick={forward} aria-label="下一段"><span>下一段</span><WorkbenchIcon name="right" /></button>
        <button type="button" onClick={onClose}>退出</button>
      </div>
    </footer>
    {renderTool && !toolsOpen && <button ref={toolsButtonRef} type="button" className="present-tools-fab" onClick={() => setToolsOpen(true)}
      aria-label="打开课堂工具：音乐探索与创造" title="音乐探索与创造">
      <WorkbenchIcon name="spark" aria-hidden="true" /><span>工具</span>
    </button>}
    {renderTool && toolsOpen && <div className="present-tools" role="region" aria-label="课堂工具 · 音乐探索与创造">
      <div className="present-tools-bar">
        <span>课堂工具 · {work}</span>
        <button ref={toolsCloseRef} type="button" onClick={closeTools}><WorkbenchIcon name="left" aria-hidden="true" />回到课件</button>
      </div>
      <div className="present-tools-body route-view-exploration">
        <ExplorationPage activeView={toolView} onViewChange={setToolView}>{renderTool(toolView)}</ExplorationPage>
      </div>
    </div>}
  </div>;
}

// 课件插图与谱例都是静态导出的现成图片，不经过 next/image；显式 async 解码避免翻页首帧阻塞。
function Picture({ src, alt = "", className, art }: { src: string; alt?: string; className?: string; art?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className} src={src} alt={alt} data-art={art} decoding="async" />;
}

// 本阶段计时：换阶段时组件重建，从 0 开始，对照模板建议时长；超时变色提醒。
function StageTimer({ minutes }: { minutes: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className={`reflect-band-timer${elapsed > minutes * 60 ? " is-over" : ""}`} title="本阶段已用时间 / 建议时长">{clock(elapsed)} / {minutes} 分钟</span>;
}

function Countdown({ seconds, label }: { seconds: number; label: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (left == null || left <= 0) return;
    const timer = window.setTimeout(() => setLeft((value) => (value == null ? null : value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);
  return <div className={`reflect-countdown${left === 0 ? " is-done" : ""}`}>
    <button type="button" onClick={() => setLeft(left == null || left === 0 ? seconds : null)}>{left == null ? `开始${label}` : left === 0 ? "时间到 · 再来一次" : "停止"}</button>
    <b aria-live="polite">{clock(left ?? seconds)}</b>
  </div>;
}
