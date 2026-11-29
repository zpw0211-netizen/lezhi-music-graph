// 教师工作台纯逻辑模块：平行班教学进度管理 + 期末抽签考场 + 成绩 CSV 导出 + 单元测验卷 HTML 生成。
// 所有函数均为纯函数或安全封装的浏览器本地存储，零服务端依赖。

export type ClassProgressRecord = {
  id: string;
  className: string;
  bookKey: string;
  workName: string;
  transpose: number;
  note: string;
  updatedAt: string;
};

export type ExamGrade = "优秀" | "良好" | "合格" | "待提高";

export type ExamScoreRecord = {
  id: string;
  className: string;
  studentLabel: string;
  bookKey: string;
  workName: string;
  grade: ExamGrade;
  comment: string;
  recordedAt: string;
};

export type ExamPaperQuestion = {
  prompt: string;
  options: string[];
  answer: string;
  workName: string;
};

const CLASSES_KEY_PREFIX = "yapu-classes:";
const EXAM_KEY_PREFIX = "yapu-exam:";

export const classesStorageKey = (editionKey: string) => `${CLASSES_KEY_PREFIX}${editionKey}`;
export const examStorageKey = (editionKey: string) => `${EXAM_KEY_PREFIX}${editionKey}`;

/** 创建单条平行班记录（模块级纯事件工厂，符合 React Compiler 规范）。 */
export function makeClassRecord(input: { className: string; bookKey: string; workName: string }): ClassProgressRecord {
  return {
    id: `cls-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    className: input.className,
    bookKey: input.bookKey,
    workName: input.workName,
    transpose: 0,
    note: "",
    updatedAt: new Date().toISOString(),
  };
}

/** 创建单条期末考核成绩记录（模块级工厂）。 */
export function makeExamScoreRecord(input: Omit<ExamScoreRecord, "id" | "recordedAt">): ExamScoreRecord {
  return {
    ...input,
    id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    recordedAt: new Date().toISOString(),
  };
}

/** 批量生成平行班记录（如 七（1）班 ~ 七（6）班），跳过已存在的重名班级。 */
export function createParallelClasses(input: {
  gradeLabel: string;
  count: number;
  bookKey: string;
  firstWorkName: string;
  existingNames?: string[];
  nowIso?: string;
}): ClassProgressRecord[] {
  const existing = new Set((input.existingNames ?? []).map((n) => n.trim()));
  const total = Math.max(1, Math.min(16, Math.floor(input.count)));
  const now = input.nowIso ?? new Date().toISOString();
  const out: ClassProgressRecord[] = [];
  for (let i = 1; i <= total; i += 1) {
    const className = `${input.gradeLabel.trim()}（${i}）班`;
    if (existing.has(className)) continue;
    out.push({
      id: `cls-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      className,
      bookKey: input.bookKey,
      workName: input.firstWorkName,
      transpose: 0,
      note: "",
      updatedAt: now,
    });
  }
  return out;
}

/** 将某班推进到本册的下一课；若已是本册最后一课则保持不变。 */
export function advanceClassToNextLesson(
  record: ClassProgressRecord,
  orderedWorkNames: string[],
  nowIso?: string,
): ClassProgressRecord {
  if (!orderedWorkNames.length) return record;
  const idx = orderedWorkNames.indexOf(record.workName);
  const nextName = idx < 0
    ? orderedWorkNames[0]
    : idx + 1 < orderedWorkNames.length
      ? orderedWorkNames[idx + 1]
      : record.workName;
  if (nextName === record.workName) return record;
  return { ...record, workName: nextName, updatedAt: nowIso ?? new Date().toISOString() };
}

/** 从候选考曲里随机抽取一首；在候选取 ≥ 2 首时尽量避免连续两次抽到同一首。 */
export function pickRandomExamWork(
  candidates: string[],
  lastPicked?: string | null,
  rand: () => number = Math.random,
): string | null {
  const clean = [...new Set(candidates.map((c) => c.trim()).filter(Boolean))];
  if (!clean.length) return null;
  if (clean.length === 1) return clean[0];
  const pool = lastPicked && clean.includes(lastPicked) ? clean.filter((item) => item !== lastPicked) : clean;
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rand() * pool.length)));
  return pool[idx] ?? clean[0];
}

function csvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, " ");
  return /[",]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** 导出带 UTF-8 BOM 的成绩单 CSV（Excel 直接双击打开不乱码）。 */
export function exportExamScoresCsv(records: ExamScoreRecord[]): string {
  const header = ["班级", "学生/学号", "抽签曲目", "等级", "教师评语", "考核时间"];
  const rows = records.map((r) => [
    r.className || "未填班级",
    r.studentLabel,
    r.workName,
    r.grade,
    r.comment,
    r.recordedAt.slice(0, 16).replace("T", " "),
  ].map(csvCell).join(","));
  return `\uFEFF${header.join(",")}\r\n${rows.join("\r\n")}`;
}

const escHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 生成可打印的 A4 单元/期末音乐测验卷 HTML（含卷面 + 独立分页参考答案）。 */
export function buildExamPaperHtml(input: {
  title: string;
  bookTitle: string;
  listeningWorks: string[];
  questions: ExamPaperQuestion[];
}): string {
  const listenSection = input.listeningWorks.length
    ? `<section><h2>一、听辨曲目（每题播放主题前 4 小节，请写出曲名与感受）</h2><ol>${input.listeningWorks.map((_, idx) =>
      `<li>第 ${idx + 1} 段：曲名 ________________________　拍号 / 情绪 ________________________</li>`,
    ).join("")}</ol></section>`
    : "";
  const quizSection = input.questions.length
    ? `<section><h2>${input.listeningWorks.length ? "二" : "一"}、音乐知识与作品理解（单项选择题）</h2><ol>${input.questions.map((q) =>
      `<li><p>${escHtml(q.prompt)}</p><div class="opts">${q.options.map((opt, k) => `<span>${"ABCD"[k]}. ${escHtml(opt)}</span>`).join("")}</div></li>`,
    ).join("")}</ol></section>`
    : "";
  const answerListen = input.listeningWorks.length
    ? `<p><b>听辨曲目顺序：</b>${input.listeningWorks.map((w, i) => `${i + 1}. ${escHtml(w)}`).join("　")}</p>`
    : "";
  const answerQuiz = input.questions.length
    ? `<p><b>选择题答案：</b>${input.questions.map((q, i) => `${i + 1}. ${escHtml(q.answer)}`).join("　")}</p>`
    : "";

  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escHtml(input.title)}</title><style>
@page { size: A4; margin: 18mm 20mm; }
body { margin: 0; color: #17221C; font: 11pt/1.75 "SimSun", "Songti SC", serif; }
h1 { margin: 0 0 6pt; font: 700 17pt/1.4 "SimHei", "Microsoft YaHei", sans-serif; text-align: center; }
.meta { margin: 0 0 14pt; text-align: center; font-size: 10.5pt; color: #44544B; border-bottom: 1.5pt solid #17221C; padding-bottom: 8pt; }
h2 { margin: 14pt 0 6pt; font: 700 12.5pt/1.5 "SimHei", "Microsoft YaHei", sans-serif; }
ol { margin: 0; padding-left: 20pt; }
li { margin-bottom: 8pt; break-inside: avoid; }
li p { margin: 0 0 3pt; }
.opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2pt 12pt; font-size: 10.5pt; }
.answers { margin-top: 22pt; padding-top: 10pt; border-top: 1pt dashed #666; break-before: page; }
</style></head><body>
<h1>${escHtml(input.title)}</h1>
<p class="meta">${escHtml(input.bookTitle)}　　班级：____________　姓名：____________　学号：______　成绩：______</p>
${listenSection}
${quizSection}
<section class="answers"><h2>参考答案（教师留存）</h2>${answerListen}${answerQuiz}</section>
</body></html>`;
}

export function readClassRecords(editionKey: string): ClassProgressRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(classesStorageKey(editionKey));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as ClassProgressRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeClassRecords(editionKey: string, records: ClassProgressRecord[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(classesStorageKey(editionKey), JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

export function readExamRecords(editionKey: string): ExamScoreRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(examStorageKey(editionKey));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as ExamScoreRecord[]) : [];
  } catch {
    return [];
  }
}

export function writeExamRecords(editionKey: string, records: ExamScoreRecord[]): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(examStorageKey(editionKey), JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}
