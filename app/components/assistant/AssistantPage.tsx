"use client";
import { useRef, useState, useEffect, type CSSProperties, type KeyboardEvent } from "react";
import { enrichGraph, graphAnswer, type RagGraph, type EvidencePayload, type AnswerResult } from "../../lib/ai/graph-rag";
import { questionEdition, saveEditionQuestion, takeEditionQuestion } from "../../lib/ai/edition-scope";
import { isUnitWorksQuestion, isVolumeWorksQuestion, unitWorksAnswer, volumeWorksAnswer, type UnitCatalog } from "../../lib/ai/unit-works";
import { meterAnswerFromScores, textbookQuestion } from "../../lib/ai/textbook-facts";
import { PendingKnowledge } from "./PendingKnowledge";
import { EDITION, PUBLISHED_BOOK_COUNT_LABEL, PUBLISHED_EDITION_LABEL } from "../../lib/app/books";
import { fetchWithRetry } from "../../lib/app/fetch-retry";

// 首页示例问题分「学生常问 / 备课常用」两组，按教材版本分别配置，并逐题跑过本地图谱问答
// （scripts/test-sample-questions.mjs）：答案非空、引用教材证据、口径为 supported。
// 增删问题必须同步复跑该脚本。
const AI_API_URL = process.env.NEXT_PUBLIC_AI_API_URL ?? "";
type SampleQuestion = { readonly q: string; readonly tag: string; readonly hint: string };
type SampleQuestionSet = { readonly student: readonly SampleQuestion[]; readonly teacher: readonly SampleQuestion[] };
export const SAMPLE_QUESTIONS_BY_EDITION: Record<string, SampleQuestionSet> = {
  renyin: {
    student: [
      { q: "《歌唱祖国》是谁写的？", tag: "作品解读 · 词曲作者", hint: `${EDITION.label}七年级上册 · 词曲作者与创作背景` },
      { q: "《游击队歌》的音乐特点是什么？", tag: "音乐特点 · 节奏动机", hint: `${EDITION.label}八年级下册 · 小军鼓动机与前八后十六` },
      { q: "什么是五声调式？", tag: "乐理常识 · 调式体系", hint: "宫、商、角、徵、羽五阶民族调式" },
      { q: "《义勇军进行曲》是谁作曲的？", tag: "词曲作者 · 国歌", hint: `${EDITION.label}七年级上册 · 中华人民共和国国歌` },
      { q: "琵琶属于哪类乐器？", tag: "乐器常识 · 民族乐器", hint: `${EDITION.label}民族乐器分类 · 弹拨乐器` },
    ],
    teacher: [
      { q: "序曲赏听单元有哪些作品？", tag: "单元备课 · 单元曲目", hint: `${EDITION.label}七年级下册 · 单元收录全部曲目` },
      { q: "哪些作品用了 2/4 拍？", tag: "按知识点选曲 · 节拍", hint: "节拍节奏 · 进行曲与舞曲常用节拍" },
      { q: "哪些作品适合作为合唱曲目？", tag: "按形式选曲 · 合唱", hint: `${EDITION.label}演唱形式 · 多声部与合唱曲目` },
      { q: "哪些作品的曲作者是贺绿汀？", tag: "按作者选曲 · 作曲家", hint: `${EDITION.label}中国近现代作曲家 · 作品名录` },
      { q: "备课：哪些作品可以用来讲进行曲？", tag: "备课专题 · 进行曲", hint: `${EDITION.label}音乐体裁 · 教学选曲与曲目推荐` },
    ],
  },
  renjiao: {
    student: [
      { q: "《歌唱祖国》是谁写的？", tag: "作品解读 · 词曲作者", hint: `${EDITION.label}七年级上册 · 词曲作者与创作背景` },
      { q: "《游击队歌》是谁写的？", tag: "作品解读 · 词曲作者", hint: `${EDITION.label}四年级上册 / 七年级下册 · 词曲作者` },
      { q: "什么是五声调式？", tag: "乐理常识 · 调式体系", hint: `${EDITION.label}四年级上册 · 宫、商、角、徵、羽与简谱对应` },
      { q: "《欢乐颂》是谁作曲的？", tag: "词曲作者 · 合唱经典", hint: `${EDITION.label}二年级下册 · 贝多芬与合唱作品` },
      { q: "《回声》是谁作曲的？", tag: "词曲作者 · 无伴奏合唱", hint: `${EDITION.label}二年级下册 / 九年级上册 · 拉索` },
    ],
    teacher: [
      { q: "多彩的音乐风格单元有哪些作品？", tag: "单元备课 · 单元曲目", hint: `${EDITION.label}七年级上册 · 单元收录全部曲目` },
      { q: "哪些作品用了 2/4 拍？", tag: "按知识点选曲 · 节拍", hint: "节拍节奏 · 进行曲与舞曲常用节拍" },
      { q: "哪些作品适合作为合唱曲目？", tag: "按形式选曲 · 合唱", hint: `${EDITION.label}演唱形式 · 多声部与合唱曲目` },
      { q: "哪些作品的曲作者是冼星海？", tag: "按作者选曲 · 作曲家", hint: `${EDITION.label}中国近现代作曲家 · 作品名录` },
      { q: "备课：哪些作品可以用来讲进行曲？", tag: "备课专题 · 进行曲", hint: `${EDITION.label}音乐体裁 · 教学选曲与曲目推荐` },
    ],
  },
  xiangyi: {
    student: [
      { q: "《中华人民共和国国歌（义勇军进行曲）》是谁作曲的？", tag: "词曲作者 · 国歌", hint: `${EDITION.label}七年级上册 · 田汉作词、聂耳作曲` },
      { q: "《不忘初心》是谁写的？", tag: "作品解读 · 词曲作者", hint: `${EDITION.label}七年级上册 · 词曲作者与谱面要素` },
      { q: "《没有共产党就没有新中国》是谁写的？", tag: "作品解读 · 红色经典", hint: `${EDITION.label}七年级上册 · 词曲作者与拍号速度` },
      { q: "《七子之歌——澳门》是谁写的？", tag: "作品解读 · 合唱歌曲", hint: `${EDITION.label}五年级上册 · 闻一多作词、李海鹰作曲` },
      { q: "《放马山歌》有什么音乐特点？", tag: "民歌体裁 · 衬词", hint: `${EDITION.label}七年级上册 · 云南民歌与山歌衬词` },
    ],
    teacher: [
      { q: "哪些作品用了 2/4 拍？", tag: "按知识点选曲 · 节拍", hint: "节拍节奏 · 进行曲与舞曲常用节拍" },
      { q: "哪些作品用了 3/4 拍？", tag: "按知识点选曲 · 节拍", hint: "节拍节奏 · 圆舞曲与抒情歌曲常用节拍" },
      { q: "哪些作品的曲作者是谷建芬？", tag: "按作者选曲 · 作曲家", hint: `${EDITION.label}中国当代作曲家 · 作品名录` },
      { q: "哪些作品的曲作者是冼星海？", tag: "按作者选曲 · 作曲家", hint: `${EDITION.label}中国近现代作曲家 · 作品名录` },
      { q: "备课：哪些作品可以用来讲进行曲？", tag: "备课专题 · 进行曲", hint: `${EDITION.label}音乐体裁 · 教学选曲与曲目推荐` },
    ],
  },
  huacheng: {
    student: [
      { q: "《歌唱祖国》是谁写的？", tag: "作品解读 · 词曲作者", hint: `${EDITION.label}八年级上册 · 词曲作者与二声部合唱` },
      { q: "《祖国颂》是谁写的？", tag: "作品解读 · 合唱曲式", hint: `${EDITION.label}八年级上册 · 乔羽作词、刘炽作曲` },
      { q: "《保卫黄河（选段）》的表演形式是什么？", tag: "演唱形式 · 轮唱卡农", hint: `${EDITION.label}八年级上册 · 轮唱与卡农` },
      { q: "《游击队歌》是谁写的？", tag: "作品解读 · 词曲作者", hint: `${EDITION.label}三年级下册 · 贺绿汀词曲` },
      { q: "什么是五声调式？", tag: "乐理常识 · 调式体系", hint: `${EDITION.label}六年级上册 / 八年级上册 · 民族调式` },
    ],
    teacher: [
      { q: "红色足迹·时代号角（三）单元有哪些作品？", tag: "单元备课 · 单元曲目", hint: `${EDITION.label}八年级上册 · 单元收录全部曲目` },
      { q: "哪些作品用了 2/4 拍？", tag: "按知识点选曲 · 节拍", hint: "节拍节奏 · 进行曲与舞曲常用节拍" },
      { q: "哪些作品的曲作者是贺绿汀？", tag: "按作者选曲 · 作曲家", hint: `${EDITION.label}中国近现代作曲家 · 作品名录` },
      { q: "哪些作品的曲作者是冼星海？", tag: "按作者选曲 · 作曲家", hint: `${EDITION.label}中国近现代作曲家 · 作品名录` },
      { q: "备课：哪些作品可以用来讲进行曲？", tag: "备课专题 · 进行曲", hint: `${EDITION.label}音乐体裁 · 教学选曲与曲目推荐` },
    ],
  },
  sushao: {
    student: [
      { q: "《中华人民共和国国歌》是谁写的？", tag: "词曲作者 · 国歌", hint: `${EDITION.label}一年级上册 / 二年级下册 · 田汉作词、聂耳作曲` },
      { q: "《快乐的音乐娃》是谁写的？", tag: "作品解读 · 词曲作者", hint: `${EDITION.label}一年级上册 · 第1单元 快乐音乐娃` },
      { q: "《小小雨点》是谁作曲的？", tag: "作品解读 · 词曲作者", hint: `${EDITION.label}一年级下册 · 第1单元 小苗盼春天` },
      { q: "《摇篮曲（舒伯特）》是谁作曲的？", tag: "作品解读 · 作曲家", hint: `${EDITION.label}二年级上册 · 舒伯特经典摇篮曲` },
      { q: "《在钟表店里（选段）》是谁作曲的？", tag: "作品解读 · 器乐曲", hint: `${EDITION.label}二年级下册 · 第2单元 时钟嘀嗒响` },
    ],
    teacher: [
      { q: "快乐音乐娃单元有哪些作品？", tag: "单元备课 · 单元曲目", hint: `${EDITION.label}一年级上册 · 第1单元收录全部曲目` },
      { q: "向国歌致敬单元有哪些作品？", tag: "单元备课 · 单元曲目", hint: `${EDITION.label}二年级下册 · 第1单元收录全部曲目` },
      { q: "时钟嘀嗒响单元有哪些作品？", tag: "单元备课 · 单元曲目", hint: `${EDITION.label}二年级下册 · 第2单元收录全部曲目` },
      { q: "小苗盼春天单元有哪些作品？", tag: "单元备课 · 单元曲目", hint: `${EDITION.label}一年级下册 · 第1单元收录全部曲目` },
      { q: "哪些作品的曲作者是苏音？", tag: "按作者选曲 · 作曲家", hint: `${EDITION.label}一至二年级 · 作品名录` },
    ],
  },
  gaozhong: {
    student: [
      { q: "《不忘初心》是谁写的？", tag: "作品鉴赏 · 词曲作者", hint: "高中必修1《音乐鉴赏》· 序篇 不忘初心" },
      { q: "《吐鲁番的葡萄熟了》的音乐特点是什么？", tag: "作品鉴赏 · 音乐特点", hint: "高中必修1《音乐鉴赏》· 维吾尔族手鼓节奏" },
      { q: "《轻骑兵序曲》是谁作曲的？", tag: "作品鉴赏 · 作曲家", hint: "高中必修1《音乐鉴赏》· 第一单元 学会聆听" },
      { q: "《娱乐升平》的音乐特点是什么？", tag: "作品鉴赏 · 广东音乐", hint: "高中必修1《音乐鉴赏》· 丝竹相和" },
      { q: "《祝酒歌》是谁写的？", tag: "作品鉴赏 · 词曲作者", hint: "高中必修1《音乐鉴赏》· 音乐情感及情绪" },
    ],
    teacher: [
      { q: "学会聆听单元有哪些作品？", tag: "单元备课 · 单元曲目", hint: "高中必修1《音乐鉴赏》· 第一单元收录全部曲目" },
      { q: "哪些作品用了 4/4 拍？", tag: "按知识点选曲 · 节拍", hint: "节拍节奏 · 鉴赏与编创谱例检索" },
      { q: "哪些作品的曲作者是冼星海？", tag: "按作者选曲 · 作曲家", hint: "高中音乐教材 · 冼星海相关作品" },
      { q: "哪些作品的曲作者是施光南？", tag: "按作者选曲 · 作曲家", hint: "高中音乐教材 · 施光南相关作品" },
      { q: "哪些作品的曲作者是赵季平？", tag: "按作者选曲 · 作曲家", hint: "高中音乐教材 · 赵季平相关作品" },
    ],
  },
};
const SAMPLE_EDITION_KEY = EDITION.key.replace(/-staff$/, "");
export const SAMPLE_QUESTIONS: SampleQuestionSet =
  SAMPLE_QUESTIONS_BY_EDITION[SAMPLE_EDITION_KEY] ?? SAMPLE_QUESTIONS_BY_EDITION.renyin;

type Message = { question: string; result: AnswerResult };

const citationPageLabel = (textbookPage: string | number, pdfPage: number | null) => {
  const printedPage = String(textbookPage ?? "").trim();
  return /^\d+(?:\s*[-–—]\s*\d+)?$/.test(printedPage)
    ? `第 ${printedPage} 页`
    : `PDF 第 ${pdfPage ?? "—"} 页`;
};

const NUMERALS_FORMAL = ["〔壹〕", "〔贰〕", "〔叁〕", "〔肆〕", "〔伍〕", "〔陆〕", "〔柒〕", "〔捌〕", "〔玖〕", "〔拾〕"];
const NUMERALS_SIMPLE = [
  "〔一〕", "〔二〕", "〔三〕", "〔四〕", "〔五〕", "〔六〕", "〔七〕", "〔八〕", "〔九〕", "〔十〕",
  "〔十一〕", "〔十二〕", "〔十三〕", "〔十四〕", "〔十五〕", "〔十六〕", "〔十七〕", "〔十八〕", "〔十九〕", "〔二十〕",
  "〔二十一〕", "〔二十二〕", "〔二十三〕", "〔二十四〕", "〔二十五〕", "〔二十六〕", "〔二十七〕", "〔二十八〕", "〔二十九〕", "〔三十〕"
];

const getFormalNumeral = (index: number) => NUMERALS_FORMAL[index] || `〔${index + 1}〕`;
const getSimpleNumeral = (index: number) => NUMERALS_SIMPLE[index] || `〔${index + 1}〕`;

export function AssistantPage({
  graph,
  assetUrl,
  initialQuestion = "",
  onGraphFocus,
}: {
  graph: RagGraph;
  assetUrl: (path: string) => string;
  initialQuestion?: string;
  onGraphFocus: (result: AnswerResult) => void;
}) {
  const [question, setQuestion] = useState("");
  const [currentMessage, setCurrentMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const [switchingEdition, setSwitchingEdition] = useState("");
  const [error, setError] = useState("");
  const [inkAnim, setInkAnim] = useState(false);
  const [footnotesExpanded, setFootnotesExpanded] = useState(true);
  const [highlightedFootnoteId, setHighlightedFootnoteId] = useState<string | null>(null);

  const units = useRef<UnitCatalog[] | null>(null);
  const loadUnits = async () => {
    if (units.current) return units.current;
    const response = await fetchWithRetry(assetUrl("data/units.json"));
    if (!response.ok) throw new Error("教材单元目录读取失败");
    const data: unknown = await response.json();
    if (!Array.isArray(data) || !data.length) throw new Error("教材单元目录为空");
    units.current = data as UnitCatalog[];
    return units.current;
  };

  const cache = useRef(new Map<string, Promise<EvidencePayload>>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const loadEvidence = (key: string) => {
    let promise = cache.current.get(key);
    if (!promise) {
      promise = fetchWithRetry(assetUrl(`data/evidence/${key}.json`)).then(async response => {
        if (!response.ok) throw new Error("教材出处读取失败");
        return response.json() as Promise<EvidencePayload>;
      });
      promise.catch(() => { if (cache.current.get(key) === promise) cache.current.delete(key); });
      cache.current.set(key, promise);
    }
    return promise;
  };

  const askModel = async (q: string): Promise<AnswerResult | null> => {
    if (!AI_API_URL) return null;
    try {
      const response = await fetch(`${AI_API_URL.replace(/\/$/, "")}/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: q, edition: EDITION.key }), signal: AbortSignal.timeout(50000) });
      const body = await response.json() as { ok?: boolean } & Partial<AnswerResult>;
      return response.ok && body.ok && typeof body.answer === "string" && Array.isArray(body.evidence) ? body as AnswerResult : null;
    } catch { return null; }
  };

  const submit = async (rawQuestion?: string) => {
    const q = (rawQuestion ?? question).trim();
    if (!q || busy) return;
    const scope = questionEdition(q, EDITION.key);
    setBusy(true);
    setSwitchingEdition(scope.kind === "switch" ? scope.label : "");
    setError("");
    setHighlightedFootnoteId(null);
    let navigating = false;
    try {
      if (scope.kind === "clarify") {
        setQuestion(q);
        setError(scope.message);
        return;
      }
      if (scope.kind === "switch") {
        const response = await fetchWithRetry(`${scope.path}data/graph-books.json`, { signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error("教材版本暂不可用");
        const directory = await response.json() as { dataset?: { books?: unknown[] } } | null;
        if (!directory?.dataset?.books?.length) throw new Error("教材版本目录为空");
        if (alive.current) {
          saveEditionQuestion(scope.key, q);
          window.location.assign(`${scope.path}#/assistant`);
          navigating = true;
        }
        return;
      }
      let result = isUnitWorksQuestion(q) ? unitWorksAnswer(q, await loadUnits(), graph.books)
        : isVolumeWorksQuestion(q) ? volumeWorksAnswer(q, await loadUnits(), graph.books) : null;
      if (!result) {
        const retrieval = await enrichGraph(graph, q, [], loadEvidence);
        const base = graphAnswer(retrieval, q);
        const kind = textbookQuestion(q);
        if (kind === "meter-works" && !base.evidence.length) {
          const { BOOK_MELODIES } = await import("../../lib/lesson/melodies");
          const scores = meterAnswerFromScores(q, await loadUnits(), graph.books, (bookKey, name) => {
            // The general playback lookup can borrow excerpts. Citations must use this exact edition and volume.
            const book = BOOK_MELODIES[EDITION.notation === "staff" ? `wx-${bookKey}` : bookKey];
            return book?.[name] ?? book?.[name.replace(/^《|》$/g, "")] ?? [];
          });
          if (scores) result = { ...base, answer: scores.text, shortAnswer: scores.text, evidence: scores.evidence,
            confidence: "supported", missingKnowledge: [] };
        }
        // The model only rewrites answers built from retrieval. Any failure keeps the local answer.
        result ??= scope.explicit || kind ? base : (await askModel(q)) ?? base;
      }
      if (alive.current) {
        setCurrentMessage({ question: q, result });
        setQuestion("");
        setInkAnim(true);
        setFootnotesExpanded(true);
      }
    } catch {
      if (alive.current) {
        setError(scope.kind === "switch"
          ? `暂时无法打开${scope.label}问答，原问题已保留，请稍后重试。`
          : "教材内容加载失败，请稍后重试。没有教材依据时，不会把回答当作教材原文。");
        setQuestion(q);
      }
    } finally {
      if (alive.current && !navigating) setBusy(false);
    }
  };

  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; });

  const initialSubmitted = useRef(false);
  useEffect(() => {
    if (initialSubmitted.current) return;
    const openingQuestion = initialQuestion || takeEditionQuestion(EDITION.key);
    if (!openingQuestion) return;
    initialSubmitted.current = true;
    void submitRef.current(openingQuestion);
  }, [initialQuestion]);

  const handleReset = () => {
    setCurrentMessage(null);
    setQuestion("");
    setHighlightedFootnoteId(null);
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  // 格式化当前问答的段落与出处元数据
  const paragraphs = currentMessage
    ? currentMessage.result.answer.split(/\n\n+/).map(p => p.trim()).filter(Boolean)
    : [];

  const sourceInfo = currentMessage && currentMessage.result.evidence.length > 0
    ? (() => {
        const first = currentMessage.result.evidence[0];
        const uniqueBooks = Array.from(new Set(currentMessage.result.evidence.map(e => e.bookTitle)));
        if (uniqueBooks.length > 1) {
          return `${first.bookTitle} 等 ${uniqueBooks.length} 册教材`;
        }
        return `${first.bookTitle}${first.unit ? ` ${first.unit}` : ""}`;
      })()
    : "没有找到可引用的教材出处";

  const confidenceText = currentMessage
    ? currentMessage.result.confidence === "supported"
      ? (currentMessage.result.evidence.some(e => e.sourceType === "textbook_explicit") ? "教材明确记载" : "有教材依据")
      : currentMessage.result.confidence === "limited"
      ? "教材出处有限"
      : "教材依据不足"
    : "";

  const placeholderText = currentMessage
    ? `已提问：“${currentMessage.question}” · 输入新问题回车可重查……`
    : `想问教材什么？比如：${SAMPLE_QUESTIONS.student[0]?.q ?? "《歌唱祖国》是谁写的？"}`;

  // 学生题与备课题交错排开，只留两行（六个）气泡，各自漂浮。
  const bubbles = SAMPLE_QUESTIONS.student.flatMap((item, index) => {
    const teacher = SAMPLE_QUESTIONS.teacher[index];
    return [
      { ...item, group: "student" as const },
      ...(teacher ? [{ ...teacher, group: "teacher" as const }] : []),
    ];
  }).slice(0, 6);

  const composer = (variant: "hero" | "folio") => (
    <form
      id="composer-form"
      className={`ask-composer ask-composer--${variant}`}
      onSubmit={e => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="pen-line-wrap">
        <svg className="brush-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
        <textarea
          className="pen-input"
          id="pen-input"
          aria-label="向芽谱提问"
          placeholder={placeholderText}
          value={question}
          onChange={e => setQuestion(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          autoComplete="off"
        />
        <button type="submit" className="inscribe-btn" id="inscribe-btn" disabled={!question.trim() || busy}>
          <span>提问</span>
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M1 8a.5.5 0 0 1 .5-.5h11.793l-3.147-3.146a.5.5 0 0 1 .708-.708l4 4a.5.5 0 0 1 0 .708l-4 4a.5.5 0 0 1-.708-.708L13.293 8.5H1.5A.5.5 0 0 1 1 8z" />
          </svg>
        </button>
      </div>
    </form>
  );

  if (!currentMessage) {
    return (
      <section className="assistant-page is-empty" aria-label="智能问答">
        <main className="ask-hero">
          <header className="ask-hero-head">
            <span className="seal-mark" aria-hidden="true">问</span>
            <h1 className="ask-hero-title">问问教材</h1>
            <p className="ask-hero-lead">根据{PUBLISHED_BOOK_COUNT_LABEL}教材资料作答，并列出可查的教材出处。</p>
          </header>

          {composer("hero")}

          {busy && <p className="assistant-busy ask-hero-status" aria-live="polite">{switchingEdition ? `正在打开${switchingEdition}问答……` : `正在翻查${PUBLISHED_BOOK_COUNT_LABEL}教材……`}</p>}
          {error && <p className="assistant-error" role="alert">{error}</p>}

          <div className="ask-bubbles" role="list" aria-label="示例问题">
            {bubbles.map((item, index) => (
              <div className="ask-bubble-slot" role="listitem" key={item.q} style={{ "--i": index, "--offset": `${[0, 22, 8, 26, 2, 16][index]}px`, "--nudge": `${[8, 0, 2, 30, 4, 16][index]}px`, "--dx": `${[9, -11, 7, -8, 12, -10][index]}px`, "--dy": `${[12, 9, 14, 10, 8, 13][index]}px`, "--period": `${[6.2, 7.4, 5.6, 6.8, 7.9, 5.9][index]}s`, "--delay": `${[-1.1, -4.3, -2.6, -5.8, -.4, -3.5][index]}s` } as CSSProperties}>
                <button
                  type="button"
                  className={`ask-bubble ask-bubble--${item.group} tone-${index % 6}`}
                  onClick={() => void submit(item.q)}
                  disabled={busy}
                  title={item.hint}
                >
                  <span className="ask-bubble-who">{item.group === "student" ? "学生问" : "备课问"}</span>
                  <span className="ask-bubble-q">{item.q}</span>
                </button>
              </div>
            ))}
          </div>
        </main>
      </section>
    );
  }

  return (
    <section className="assistant-page" aria-label="智能问答">
      <main className="stage" id="stage">
        <article className="book-folio" id="folio">
          {/* 书眉 / 鱼尾栏 */}
          <header className="folio-header">
            <div className="folio-header-title">
              <span className="seal-mark">问</span>
              <span className="folio-full-title">{EDITION.label}{PUBLISHED_EDITION_LABEL}音乐教材 · 教材问答</span>
              <span className="folio-short-title">教材问答</span>
            </div>
            <div className="folio-header-actions">
              <button
                className="reset-btn"
                id="btn-reset"
                type="button"
                onClick={handleReset}
                disabled={busy}
              >
                新对话
              </button>
            </div>
          </header>

          {/* 书页主体 */}
          <div className="folio-body">
            {/* 查询中 */}
            {busy && (
              <div className="assistant-busy-box" aria-live="polite">
                <p className="assistant-busy">{switchingEdition ? `正在打开${switchingEdition}问答……` : `正在查找${PUBLISHED_BOOK_COUNT_LABEL}教材内容，研墨题写中…`}</p>
              </div>
            )}

            {/* 错误提示 */}
            {error && <p className="assistant-error" role="alert">{error}</p>}

            {/* 状态二：问答展示态（题词 + 正文 + 注脚） */}
            {currentMessage && (
              <article className="state-qa assistant-turn" id="state-qa">
                {/* 题写提问 */}
                <div className="qa-inscription">
                  <div className="qa-inscription-tag">问题</div>
                  <h2 className="qa-question-text" id="qa-question-text">{currentMessage.question}</h2>
                  <div className="qa-meta">
                    <span>教材出处：<b className="qa-meta-source" id="qa-meta-source">{sourceInfo}</b></span>
                    <span>·</span>
                    <span>教材依据：<span id="qa-meta-count">{currentMessage.result.evidence.length} 处出处</span></span>
                    <span>·</span>
                    <span>可信度：{confidenceText}</span>
                  </div>
                </div>

                {/* 正文排版 */}
                <div
                  className={`qa-answer-block assistant-answer${inkAnim ? " ink-fade-in" : ""}`}
                  id="qa-answer-block"
                  onAnimationEnd={() => setInkAnim(false)}
                >
                  {paragraphs.map((p, pIdx) => (
                    <p className="qa-paragraph" key={pIdx}>
                      <span className="mark-seal">{getFormalNumeral(pIdx)}</span>
                      {p}
                    </p>
                  ))}
                </div>

                {/* 关联知识联系标签 */}
                {currentMessage.result.relatedEntities.length > 0 && (
                  <div className="qa-tags-row" id="qa-tags-row">
                    <span className="qa-tags-row-label">知识联系：</span>
                    <div id="qa-tags-container" style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap" }}>
                      {currentMessage.result.relatedEntities.slice(0, 12).map(entity => (
                        <button
                          key={entity.id}
                          type="button"
                          className="qa-tag-chip"
                          onClick={() => onGraphFocus({
                            ...currentMessage.result,
                            relatedEntities: [entity],
                            relatedRelationships: [],
                            graphFocus: { nodeIds: [entity.id], relationshipIds: [] },
                          })}
                          title="在知识图谱中查看此知识点"
                        >
                          {entity.name}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="assistant-graph-link"
                      onClick={() => onGraphFocus(currentMessage.result)}
                      disabled={!currentMessage.result.graphFocus.nodeIds.length}
                    >
                      查看相关知识 →
                    </button>
                  </div>
                )}

                {/* 追问建议 */}
                {currentMessage.result.suggestedQuestions.length > 0 && (
                  <div className="assistant-followups">
                    <span className="qa-tags-row-label">继续提问：</span>
                    {currentMessage.result.suggestedQuestions.map(q => (
                      <button key={q} type="button" disabled={busy} onClick={() => void submit(q)}>
                        {q}
                      </button>
                    ))}
                  </div>
                )}

                {/* AI 辅助解释（若有） */}
                {currentMessage.result.auxiliaryExplanation && (
                  <div className="qa-auxiliary-box">
                    <h3 className="qa-auxiliary-title">【AI辅助解释】</h3>
                    <p>{currentMessage.result.auxiliaryExplanation}</p>
                  </div>
                )}

                {/* 页脚注：显示实际教材页码及对应依据 */}
                {currentMessage.result.evidence.length > 0 && (
                  <section className="qa-footnotes-panel" id="qa-footnotes-panel">
                    <div className="footnotes-header">
                      <div className="footnotes-title">
                        <span className="seal-text">出处</span>
                        <strong>教材出处与依据</strong>
                        <span id="footnotes-count-badge" style={{ color: "var(--ink-3)", fontSize: "12px" }}>
                          （{currentMessage.result.evidence.length}处）
                        </span>
                      </div>
                      <button
                        className="footnotes-toggle-btn"
                        id="footnotes-toggle-btn"
                        type="button"
                        onClick={() => setFootnotesExpanded(!footnotesExpanded)}
                      >
                        {footnotesExpanded ? "收起出处" : "展开出处"}
                      </button>
                    </div>

                    {footnotesExpanded && (
                      <div className="footnote-slips-list" id="footnote-slips-list">
                        {currentMessage.result.evidence.slice(0, 30).map((ev, index) => {
                          const numeral = getSimpleNumeral(index);
                          const pageStr = citationPageLabel(ev.textbookPage, ev.pdfPage);
                          const isExplicit = ev.sourceType === "textbook_explicit";
                          const isHighlighted = highlightedFootnoteId === `fn-${index}`;
                          return (
                            <div
                              key={ev.id || index}
                              className={`footnote-slip-item${isHighlighted ? " highlighted" : ""}`}
                              id={`fn-${index}`}
                              onClick={() => setHighlightedFootnoteId(`fn-${index}`)}
                            >
                              <div className="fn-header">
                                <div className="fn-head-left">
                                  <span>{numeral}</span>
                                  <span>{ev.bookTitle} · {pageStr}</span>
                                </div>
                                <span className={`fn-tag ${isExplicit ? "explicit" : "induced"}`}>
                                  {isExplicit ? "教材明确记载" : "根据教材内容归纳"}
                                </span>
                              </div>
                              {ev.summary && (
                                <p className="fn-quote">{ev.summary}</p>
                              )}
                              <div className="fn-extra">
                                <span className="fn-score-badge">✦ 教材出处：{ev.bookTitle}{ev.unit ? ` · ${ev.unit}` : ""}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* 审计及无障碍辅助说明：【教材明确内容与知识归纳】 */}
                <div className="sr-only" aria-hidden="true" style={{ display: "none" }}>
                  【教材明确内容与知识归纳】
                </div>

                <PendingKnowledge candidates={currentMessage.result.candidateKnowledge} />
              </article>
            )}
          </div>

          {/* 底部落笔输入区：细墨线 + 楷体提示 */}
          <footer className="composer-bottom">
            {composer("folio")}
            <div className="modest-notice">
              <span>※ 这里的回答只来自{PUBLISHED_BOOK_COUNT_LABEL}教材内容，{AI_API_URL ? "部分回答由 AI 大模型依据教材检索结果整理，并标明出处。" : "尚未接入 AI 大模型。"}所引页码皆可在纸质课本中翻查实证。</span>
              <span className="seal-text">只用教材内容回答</span>
            </div>
          </footer>
        </article>
      </main>
    </section>
  );
}
