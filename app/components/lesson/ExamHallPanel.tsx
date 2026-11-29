"use client";
import { useMemo, useState } from "react";
import { EDITION } from "../../lib/app/books";
import { bareWorkName, type BookDirectory, type CanonicalGraph, type Entity } from "../../lib/app/types";
import { melodiesFor } from "../../lib/lesson/melodies";
import { saveFile } from "../../lib/lesson/plan-export";
import { matchesBookScope } from "../../lib/app/unit-data";
import {
  buildExamPaperHtml,
  exportExamScoresCsv,
  makeExamScoreRecord,
  pickRandomExamWork,
  readClassRecords,
  readExamRecords,
  writeExamRecords,
  type ExamGrade,
  type ExamPaperQuestion,
  type ExamScoreRecord,
} from "../../lib/lesson/teacher-workbench";
import { MelodySet } from "./MelodyPlayer";

type Relation = {
  id: string;
  subject: string;
  predicate: string;
  objectId?: string | null;
  literal?: string | null;
  provenance?: boolean;
  extended?: boolean;
  bookKeys?: string[];
};

const GRADES: ExamGrade[] = ["优秀", "良好", "合格", "待提高"];
const QUIZ_SPECS: Array<{ test: RegExp; family: RegExp; ask: (name: string) => string }> = [
  { test: /^(作曲|词曲作者)$/, family: /^(作曲|词曲作者)$/, ask: (n) => `${n}的作曲者（或词曲作者）是哪一位？` },
  { test: /^拍号$/, family: /^拍号$/, ask: (n) => `${n}使用的是哪种拍号？` },
  { test: /^演唱形式$/, family: /^演唱形式$/, ask: (n) => `${n}在教材里的演唱形式是？` },
  { test: /^速度$/, family: /^速度$/, ask: (n) => `${n}的演唱/演奏速度提示是？` },
  { test: /^所属民族$/, family: /^所属民族$/, ask: (n) => `${n}属于哪个民族的音乐？` },
];

const melodyBookOf = (key: string) => (EDITION.notation === "staff" ? `wx-${key}` : key);

/** 期末抽签考场 + 听辨/乐理测验卷一键生成。 */
export function ExamHallPanel({
  graph,
  books,
  defaultBookKey,
  lessonsOf,
}: {
  graph: CanonicalGraph;
  books: BookDirectory[];
  defaultBookKey: string;
  lessonsOf: (bookKey: string) => Entity[];
}) {
  const editionKey = EDITION.key;
  const [bookKey, setBookKey] = useState(defaultBookKey);
  const lessons = useMemo(() => lessonsOf(bookKey), [bookKey, lessonsOf]);
  const playableLessons = useMemo(
    () => lessons.filter((entity) => melodiesFor(melodyBookOf(bookKey), entity.name).length > 0),
    [bookKey, lessons],
  );
  const [selectedWorks, setSelectedWorks] = useState<string[]>(() =>
    playableLessons.slice(0, 6).map((e) => bareWorkName(e.name)),
  );
  const savedClasses = useMemo(() => readClassRecords(editionKey), [editionKey]);
  const [className, setClassName] = useState(() => savedClasses[0]?.className ?? "");
  const [studentNo, setStudentNo] = useState(1);
  const [studentName, setStudentName] = useState("");
  const [drawnWork, setDrawnWork] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [records, setRecords] = useState<ExamScoreRecord[]>(() => readExamRecords(editionKey));
  const [notice, setNotice] = useState("");

  const handleBookChange = (nextBook: string) => {
    setBookKey(nextBook);
    const nextPlayable = lessonsOf(nextBook).filter((e) => melodiesFor(melodyBookOf(nextBook), e.name).length > 0);
    setSelectedWorks(nextPlayable.slice(0, 6).map((e) => bareWorkName(e.name)));
    setDrawnWork(null);
  };

  const toggleWork = (bare: string) => {
    setSelectedWorks((prev) => (prev.includes(bare) ? prev.filter((item) => item !== bare) : [...prev, bare]));
  };

  const doDraw = () => {
    const picked = pickRandomExamWork(selectedWorks, drawnWork);
    if (!picked) {
      setNotice("请先勾选至少 1 首考核曲目。");
      return;
    }
    setDrawnWork(picked);
    setNotice("");
  };

  const drawnMelodies = useMemo(() => {
    if (!drawnWork) return [];
    const rawName = playableLessons.find((entity) => bareWorkName(entity.name) === drawnWork)?.name;
    return melodiesFor(melodyBookOf(bookKey), ...(rawName ? [rawName] : []), `《${drawnWork}》`, drawnWork);
  }, [bookKey, drawnWork, playableLessons]);

  const recordGrade = (grade: ExamGrade) => {
    if (!drawnWork) {
      setNotice("请先为当前学生抽取一首曲目。");
      return;
    }
    const label = studentName.trim() ? `${studentNo}号 ${studentName.trim()}` : `${studentNo}号`;
    const entry = makeExamScoreRecord({
      className: className.trim() || "未填班级",
      studentLabel: label,
      bookKey,
      workName: `《${drawnWork}》`,
      grade,
      comment: comment.trim(),
    });
    const next = [entry, ...records];
    setRecords(next);
    writeExamRecords(editionKey, next);
    setStudentNo((n) => n + 1);
    setStudentName("");
    setComment("");
    setNotice(`已登记 ${entry.studentLabel} · ${entry.workName} · ${grade}，学号已自动跳到下一位。`);
  };

  const removeRecord = (id: string) => {
    const next = records.filter((r) => r.id !== id);
    setRecords(next);
    writeExamRecords(editionKey, next);
  };

  const handleExportCsv = () => {
    if (!records.length) {
      setNotice("还没有考核成绩记录。");
      return;
    }
    const csv = exportExamScoresCsv(records);
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    saveFile(new Blob([csv], { type: "text/csv;charset=utf-8" }), `音乐期末考核成绩-${day}.csv`);
    setNotice(`已导出 ${records.length} 条成绩（CSV 格式，Excel 可直接打开）。`);
  };

  // 从本册已勾选曲目自动组建 A4 听辨与乐理测验卷
  const paperQuestions = useMemo<ExamPaperQuestion[]>(() => {
    const relations = graph.relationships as unknown as Relation[];
    const entityMap = new Map(graph.entities.map((e) => [e.id, e]));
    const valOf = (r: Relation) => r.literal ?? entityMap.get(r.objectId ?? "")?.name ?? "";
    const out: ExamPaperQuestion[] = [];
    for (const bare of selectedWorks) {
      const entity = lessons.find((e) => bareWorkName(e.name) === bare);
      if (!entity) continue;
      const own = relations.filter((r) => r.subject === entity.id && !r.provenance && !r.extended && matchesBookScope(bookKey, r.bookKeys));
      for (const spec of QUIZ_SPECS) {
        const fact = own.find((r) => spec.test.test(r.predicate));
        if (!fact) continue;
        const answer = valOf(fact);
        if (!answer || answer.length > 16) continue;
        const pool = [...new Set(
          relations
            .filter((r) => spec.family.test(r.predicate) && r.subject !== entity.id && entityMap.get(r.subject)?.name.startsWith("《"))
            .map(valOf),
        )].filter((v) => v && v !== answer && v.length <= 16 && !/[、，]/.test(v));
        if (pool.length < 3) continue;
        const opts = [answer, ...pool.slice(0, 3)].sort((a, b) => a.localeCompare(b, "zh-CN"));
        out.push({ prompt: spec.ask(entity.name), options: opts, answer, workName: entity.name });
        break;
      }
      if (out.length >= 8) break;
    }
    return out;
  }, [bookKey, graph.entities, graph.relationships, lessons, selectedWorks]);

  const handlePrintPaper = () => {
    if (!selectedWorks.length) {
      setNotice("请先勾选至少 1 首曲目再生成测验卷。");
      return;
    }
    const bookTitle = books.find((b) => b.key === bookKey)?.title ?? bookKey;
    const html = buildExamPaperHtml({
      title: `${bookTitle} · 音乐学业听辨与知识测验卷`,
      bookTitle,
      listeningWorks: selectedWorks.slice(0, 5).map((w) => `《${w}》`),
      questions: paperQuestions,
    });
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    frame.srcdoc = html;
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      window.setTimeout(() => frame.remove(), 60_000);
    };
    document.body.appendChild(frame);
    setNotice("已生成 A4 测验卷（附独立参考答案页），请在弹出的打印窗口打印或另存 PDF。");
  };

  const gradeSummary = useMemo(() => {
    const map: Record<ExamGrade, number> = { 优秀: 0, 良好: 0, 合格: 0, 待提高: 0 };
    records.forEach((r) => { map[r.grade] += 1; });
    return map;
  }, [records]);

  return (
    <section className="workbench-panel" aria-label="期末考核与抽签考场">
      <div className="wb-setup-card">
        <div className="wb-setup-head">
          <h2>一、勾选本学期必考曲目</h2>
          <div className="wb-setup-actions">
            <select value={bookKey} onChange={(event) => handleBookChange(event.target.value)} aria-label="考核教材分册">
              {books.map((book) => <option key={book.key} value={book.key}>{book.title}</option>)}
            </select>
            <button type="button" className="wb-outline-btn" onClick={() => setSelectedWorks(playableLessons.slice(0, 8).map((e) => bareWorkName(e.name)))}>选前 8 首有谱曲</button>
            <button type="button" className="wb-outline-btn" onClick={() => setSelectedWorks([])}>清空</button>
            <button type="button" className="wb-outline-btn is-accent" onClick={handlePrintPaper}>打印 A4 听辨与乐理测验卷</button>
          </div>
        </div>
        <div className="wb-work-chips">
          {playableLessons.map((entity) => {
            const bare = bareWorkName(entity.name);
            const active = selectedWorks.includes(bare);
            return (
              <button
                key={entity.id}
                type="button"
                aria-pressed={active}
                className={active ? "is-active" : ""}
                onClick={() => toggleWork(bare)}
              >
                {entity.name}
              </button>
            );
          })}
        </div>
        {notice && <p className="plan-message" role="status">{notice}</p>}
      </div>

      <div className="wb-exam-stage">
        <div className="wb-exam-head">
          <h2>二、期末抽签演唱考场</h2>
          <div className="wb-exam-inputs">
            <label>
              班级
              <input
                list="wb-class-options"
                value={className}
                placeholder="如 七（1）班"
                onChange={(event) => setClassName(event.target.value)}
              />
              <datalist id="wb-class-options">
                {savedClasses.map((c) => <option key={c.id} value={c.className} />)}
              </datalist>
            </label>
            <label>
              学号
              <input type="number" min={1} max={120} value={studentNo} onChange={(event) => setStudentNo(Math.max(1, Number(event.target.value) || 1))} />
            </label>
            <label>
              姓名（可选）
              <input value={studentName} placeholder="可留空仅记学号" onChange={(event) => setStudentName(event.target.value)} />
            </label>
            <button type="button" className="plan-primary" onClick={doDraw}>随机抽签（共 {selectedWorks.length} 首）</button>
          </div>
        </div>

        {drawnWork ? (
          <div className="wb-exam-drawn">
            <div className="wb-exam-banner">
              <span>当前抽中曲目</span>
              <strong>《{drawnWork}》</strong>
              <small>已自动切换为「背唱」挖空模式，可点下方「词谱 / 视唱 / 背唱」或「音色 / 移调」辅助考核</small>
            </div>
            {drawnMelodies.length > 0 && (
              <div className="wb-exam-player">
                <MelodySet key={`${bookKey}:${drawnWork}`} melodies={drawnMelodies} notationStyle={EDITION.notation ?? "jianpu"} defaultLyricMode="recite" />
              </div>
            )}
            <div className="wb-exam-grade-bar">
              <input
                value={comment}
                placeholder="一句话评语（可选，如：音准稳定、弱起准确 / 略抢拍）"
                onChange={(event) => setComment(event.target.value)}
              />
              <div className="wb-grade-btns">
                {GRADES.map((g) => (
                  <button key={g} type="button" className={`wb-grade-btn is-${g}`} onClick={() => recordGrade(g)}>
                    评定：{g}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p className="wb-exam-empty">选好上方必考曲目后，点击「随机抽签」为 {studentNo} 号同学抽取演唱曲目。</p>
        )}
      </div>

      <div className="wb-setup-card">
        <div className="wb-setup-head">
          <h2>三、考核成绩单（已录 {records.length} 人）</h2>
          <div className="wb-setup-actions">
            <span className="wb-stat">优秀 {gradeSummary.优秀} · 良好 {gradeSummary.良好} · 合格 {gradeSummary.合格} · 待提高 {gradeSummary.待提高}</span>
            <button type="button" className="wb-outline-btn is-accent" onClick={handleExportCsv}>导出成绩 CSV（Excel）</button>
          </div>
        </div>
        {records.length === 0 ? (
          <p className="wb-exam-empty">还没有登记成绩。抽签演唱后点「评定：优秀/良好/合格/待提高」，成绩会实时保存在本机。</p>
        ) : (
          <div className="wb-score-table-wrap">
            <table className="wb-score-table">
              <thead>
                <tr><th>班级</th><th>学生</th><th>抽中曲目</th><th>等级</th><th>评语</th><th>操作</th></tr>
              </thead>
              <tbody>
                {records.slice(0, 60).map((rec) => (
                  <tr key={rec.id}>
                    <td>{rec.className}</td>
                    <td>{rec.studentLabel}</td>
                    <td>{rec.workName}</td>
                    <td><span className={`wb-grade-pill is-${rec.grade}`}>{rec.grade}</span></td>
                    <td>{rec.comment || "—"}</td>
                    <td><button type="button" className="wb-rm" aria-label="删除成绩" onClick={() => removeRecord(rec.id)}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
