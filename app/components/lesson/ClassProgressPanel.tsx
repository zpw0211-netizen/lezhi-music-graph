"use client";
import { useState } from "react";
import { EDITION } from "../../lib/app/books";
import { bareWorkName, type BookDirectory, type Entity } from "../../lib/app/types";
import {
  advanceClassToNextLesson,
  createParallelClasses,
  makeClassRecord,
  readClassRecords,
  writeClassRecords,
  type ClassProgressRecord,
} from "../../lib/lesson/teacher-workbench";

function inferGradeLabel(bookTitle: string): string {
  const m = bookTitle.match(/([一二三四五六七八九])年级/);
  if (m) return m[1];
  if (/高中|必修|选择性必修/.test(bookTitle)) return "高一";
  return "音乐";
}

/** 我的平行班进度本：一师多班场景下记录每班当前曲目、移调习惯与下节提醒，纯本机保存并随备课文件整包带走。 */
export function ClassProgressPanel({
  books,
  defaultBookKey,
  lessonsOf,
  onOpenLesson,
  onJumpToPlan,
}: {
  books: BookDirectory[];
  defaultBookKey: string;
  lessonsOf: (bookKey: string) => Entity[];
  onOpenLesson: (work: string, bookKey: string) => void;
  onJumpToPlan: (work: string, bookKey: string) => void;
}) {
  const editionKey = EDITION.key;
  const [records, setRecords] = useState<ClassProgressRecord[]>(() => readClassRecords(editionKey));
  const [batchBook, setBatchBook] = useState(defaultBookKey);
  const [gradeLabel, setGradeLabel] = useState(() => inferGradeLabel(books.find((b) => b.key === defaultBookKey)?.title ?? ""));
  const [batchCount, setBatchCount] = useState(4);
  const [customName, setCustomName] = useState("");
  const [tip, setTip] = useState("");

  const persist = (next: ClassProgressRecord[]) => {
    setRecords(next);
    writeClassRecords(editionKey, next);
  };

  const firstWorkOf = (key: string) => {
    const first = lessonsOf(key)[0];
    return first ? bareWorkName(first.name) : "";
  };

  const handleBatchCreate = () => {
    const label = gradeLabel.trim() || "音乐";
    const added = createParallelClasses({
      gradeLabel: label,
      count: batchCount,
      bookKey: batchBook,
      firstWorkName: firstWorkOf(batchBook),
      existingNames: records.map((r) => r.className),
    });
    if (!added.length) {
      setTip("这些平行班已经在列表里了。");
      return;
    }
    persist([...records, ...added]);
    setTip(`已添加 ${added.length} 个平行班，换班进教室点「去上课」即可直达该班进度。`);
  };

  const handleAddSingle = () => {
    const name = customName.trim();
    if (!name) return;
    if (records.some((r) => r.className === name)) {
      setTip(`「${name}」已存在。`);
      return;
    }
    const fresh = makeClassRecord({ className: name, bookKey: batchBook, workName: firstWorkOf(batchBook) });
    persist([...records, fresh]);
    setCustomName("");
    setTip(`已添加「${name}」。`);
  };

  const updateOne = (id: string, patch: Partial<ClassProgressRecord>) => {
    const now = new Date().toISOString();
    persist(records.map((item) => (item.id === id ? { ...item, ...patch, updatedAt: now } : item)));
  };

  const advanceOne = (record: ClassProgressRecord) => {
    const names = lessonsOf(record.bookKey).map((e) => bareWorkName(e.name));
    const next = advanceClassToNextLesson(record, names);
    if (next === record) {
      setTip(`「${record.className}」已经是本册最后一课了。`);
      return;
    }
    persist(records.map((item) => (item.id === record.id ? next : item)));
    setTip(`「${record.className}」已推进到《${next.workName}》。`);
  };

  const removeOne = (id: string) => {
    persist(records.filter((item) => item.id !== id));
  };

  return (
    <section className="workbench-panel" aria-label="平行班教学进度本">
      <div className="wb-setup-card">
        <div className="wb-setup-head">
          <h2>批量建立任课班级</h2>
          <p>同一首歌带多个平行班时，分别记住每班进度、移调习惯和下节备忘；数据随上方「导出备课文件」一起带走。</p>
        </div>
        <div className="wb-setup-row">
          <label>
            教材分册
            <select
              value={batchBook}
              onChange={(event) => {
                const nextKey = event.target.value;
                setBatchBook(nextKey);
                setGradeLabel(inferGradeLabel(books.find((b) => b.key === nextKey)?.title ?? ""));
              }}
            >
              {books.map((book) => <option key={book.key} value={book.key}>{book.title}</option>)}
            </select>
          </label>
          <label>
            年级前缀
            <input value={gradeLabel} placeholder="如 七 / 三" onChange={(event) => setGradeLabel(event.target.value)} />
          </label>
          <label>
            平行班数
            <select value={batchCount} onChange={(event) => setBatchCount(Number(event.target.value))}>
              {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n} 个班</option>)}
            </select>
          </label>
          <button type="button" className="plan-primary" onClick={handleBatchCreate}>一键生成平行班</button>
        </div>
        <div className="wb-setup-row is-compact">
          <input
            value={customName}
            placeholder="或单独加一个班 / 社团名（如：校童声合唱团）"
            onChange={(event) => setCustomName(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); handleAddSingle(); } }}
          />
          <button type="button" className="wb-outline-btn" onClick={handleAddSingle}>+ 添加班级</button>
        </div>
        {tip && <p className="plan-message" role="status">{tip}</p>}
      </div>

      {records.length === 0 ? (
        <p className="plan-empty">还没有登记任课班级。先点上方「一键生成平行班」，把这学期带的班建好，每次进教室一眼就能看到上到哪一课。</p>
      ) : (
        <div className="wb-class-grid">
          {records.map((rec) => {
            const bookLessons = lessonsOf(rec.bookKey);
            const names = bookLessons.map((e) => bareWorkName(e.name));
            const curIdx = names.indexOf(rec.workName);
            return (
              <article key={rec.id} className="wb-class-card">
                <header>
                  <div>
                    <h3>{rec.className}</h3>
                    <small>{curIdx >= 0 ? `本册第 ${curIdx + 1} / ${names.length} 课` : "未选当前课"}</small>
                  </div>
                  <button type="button" className="wb-rm" aria-label={`删除 ${rec.className}`} onClick={() => removeOne(rec.id)}>×</button>
                </header>
                <div className="wb-class-fields">
                  <label>
                    分册
                    <select
                      value={rec.bookKey}
                      onChange={(event) => {
                        const nextBook = event.target.value;
                        updateOne(rec.id, { bookKey: nextBook, workName: firstWorkOf(nextBook) });
                      }}
                    >
                      {books.map((book) => <option key={book.key} value={book.key}>{book.title}</option>)}
                    </select>
                  </label>
                  <label>
                    当前曲目
                    <select value={rec.workName} onChange={(event) => updateOne(rec.id, { workName: event.target.value })}>
                      {!names.includes(rec.workName) && rec.workName && <option value={rec.workName}>《{rec.workName}》</option>}
                      {names.map((name) => <option key={name} value={name}>《{name}》</option>)}
                    </select>
                  </label>
                  <label>
                    常用移调
                    <select value={rec.transpose} onChange={(event) => updateOne(rec.id, { transpose: Number(event.target.value) })}>
                      {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((v) => (
                        <option key={v} value={v}>{v === 0 ? "原调" : `${v > 0 ? `+${v}` : v} 半音`}</option>
                      ))}
                    </select>
                  </label>
                  <label className="is-full">
                    下节备忘
                    <input
                      value={rec.note}
                      placeholder="例如：已学完第一段，下节抽查背唱 / 变声期降 2 半音"
                      onChange={(event) => updateOne(rec.id, { note: event.target.value })}
                    />
                  </label>
                </div>
                <footer className="wb-class-actions">
                  <button type="button" className="is-primary" disabled={!rec.workName} onClick={() => onOpenLesson(rec.workName, rec.bookKey)}>去上课</button>
                  <button type="button" disabled={!rec.workName} onClick={() => onJumpToPlan(rec.workName, rec.bookKey)}>去备课</button>
                  <button type="button" onClick={() => advanceOne(rec)}>下一课 →</button>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
