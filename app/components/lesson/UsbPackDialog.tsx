"use client";
import { useMemo, useState } from "react";
import { EDITION, PUBLISHED_EDITION_LABEL } from "../../lib/app/books";
import { bareWorkName, type BookDirectory, type Entity } from "../../lib/app/types";
import { melodiesFor } from "../../lib/lesson/melodies";
import { loadCustomSongs, parseCustomJianpu } from "../../lib/lesson/custom-songs";
import { readClassRecords } from "../../lib/lesson/teacher-workbench";
import { collectBackup, saveFile } from "../../lib/lesson/plan-export";
import type { LessonPlan } from "../../lib/lesson/plan";
import { buildUsbOfflineHtml, estimateUsbPackKb, type UsbPackedSong } from "../../lib/lesson/usb-offline-pack";
import { WorkbenchIcon } from "../WorkbenchIcon";

const melodyBook = (key: string) => (EDITION.notation === "staff" ? `wx-${key}` : key);

function readSavedPlanSnippet(bookKey: string, workName: string): { planSummary?: string; boardNote?: string; homework?: string } {
  try {
    const raw = window.localStorage.getItem(`yapu-plan:${EDITION.key}:${bookKey}:${workName}`)
      ?? window.localStorage.getItem(`yapu-plan:${bookKey}:${workName}`);
    if (!raw) return {};
    const plan = JSON.parse(raw) as Partial<LessonPlan>;
    const summaryParts = [
      plan.focus?.key ? `重点：${plan.focus.key}` : "",
      plan.focus?.hard ? `难点：${plan.focus.hard}` : "",
    ].filter(Boolean);
    return {
      planSummary: summaryParts.join("；") || undefined,
      boardNote: plan.board?.trim() || undefined,
      homework: plan.homework?.trim() || undefined,
    };
  } catch {
    return {};
  }
}

/** U盘离线便携包打包弹窗：专治断网教室与冰点还原卡。 */
export function UsbPackDialog({
  books,
  defaultBookKey,
  currentWorkName,
  lessonsOf,
  onClose,
}: {
  books: BookDirectory[];
  defaultBookKey: string;
  currentWorkName?: string;
  lessonsOf: (bookKey: string) => Entity[];
  onClose: () => void;
}) {
  const classes = useMemo(() => (typeof window === "undefined" ? [] : readClassRecords(EDITION.key)), []);
  const customSongs = useMemo(() => (typeof window === "undefined" ? [] : loadCustomSongs(EDITION.key)), []);

  const [bookKey, setBookKey] = useState(defaultBookKey);
  const [includeCustom, setIncludeCustom] = useState(true);
  const [includeClasses, setIncludeClasses] = useState(true);
  const [status, setStatus] = useState("");

  // 已选中的教材曲目键：`${bookKey}:::${bareWorkName}`
  const [selectedKeys, setSelectedKeys] = useState<string[]>(() => {
    const init = new Set<string>();
    if (currentWorkName) {
      const clean = bareWorkName(currentWorkName);
      const m = melodiesFor(melodyBook(defaultBookKey), currentWorkName, `《${clean}》`, clean);
      if (m.length) init.add(`${defaultBookKey}:::${clean}`);
    }
    for (const cls of classes) {
      const clean = bareWorkName(cls.workName);
      if (clean && melodiesFor(melodyBook(cls.bookKey), cls.workName, `《${clean}》`, clean).length) {
        init.add(`${cls.bookKey}:::${clean}`);
      }
    }
    // 若当前没有选中任何教材曲目，默认预选本册前 4 首有交互乐谱的歌曲，方便开箱即用
    if (!init.size) {
      const list = lessonsOf(defaultBookKey);
      for (const entity of list) {
        const clean = bareWorkName(entity.name);
        if (melodiesFor(melodyBook(defaultBookKey), entity.name).length) {
          init.add(`${defaultBookKey}:::${clean}`);
          if (init.size >= 4) break;
        }
      }
    }
    return [...init];
  });

  const bookLessonsWithMelody = useMemo(() => {
    return lessonsOf(bookKey)
      .map((entity) => {
        const clean = bareWorkName(entity.name);
        const melodies = melodiesFor(melodyBook(bookKey), entity.name);
        return { key: `${bookKey}:::${clean}`, name: clean, count: melodies.length };
      })
      .filter((item) => item.count > 0);
  }, [bookKey, lessonsOf]);

  const toggleItem = (key: string) => {
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  const selectBookTop = (limit: number) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      bookLessonsWithMelody.slice(0, limit).forEach((item) => next.add(item.key));
      return [...next];
    });
  };

  const packedSongs = useMemo<UsbPackedSong[]>(() => {
    const out: UsbPackedSong[] = [];
    const bookMap = new Map(books.map((b) => [b.key, b.title]));
    for (const key of selectedKeys) {
      const [bk, work] = key.split(":::");
      if (!bk || !work) continue;
      const entity = lessonsOf(bk).find((item) => bareWorkName(item.name) === work);
      const rawName = entity?.name ?? `《${work}》`;
      const list = melodiesFor(melodyBook(bk), rawName, `《${work}》`, work);
      if (!list.length) continue;
      const snippet = readSavedPlanSnippet(bk, work);
      out.push({
        id: `tb-${bk}-${work}`,
        title: rawName.startsWith("《") ? rawName : `《${work}》`,
        bookTitle: bookMap.get(bk) ?? bk,
        sourceTag: "教材",
        melody: list[0],
        ...snippet,
      });
    }
    if (includeCustom) {
      for (const song of customSongs) {
        const parsed = parseCustomJianpu({
          title: song.title,
          key: song.key,
          meter: song.meter,
          bpm: song.bpm,
          notesText: song.notesText,
          lyricsText: song.lyricsText,
        });
        if (!parsed.ok) continue;
        out.push({
          id: song.id,
          title: song.title,
          bookTitle: song.subtitle || "教师自建",
          sourceTag: "自建校歌",
          melody: parsed.melody,
          planSummary: song.note || undefined,
        });
      }
    }
    return out;
  }, [books, customSongs, includeCustom, selectedKeys]);

  const downloadOfflineHtml = () => {
    if (!packedSongs.length) {
      setStatus("请至少勾选 1 首教材曲目或保存 1 首自建校歌再导出。");
      return;
    }
    const nowIso = new Date().toISOString();
    const html = buildUsbOfflineHtml({
      editionTitle: PUBLISHED_EDITION_LABEL,
      generatedAt: nowIso,
      songs: packedSongs,
      classes: includeClasses ? classes : [],
    });
    const kb = estimateUsbPackKb(html);
    const day = nowIso.slice(0, 10).replace(/-/g, "");
    saveFile(new Blob([html], { type: "text/html;charset=utf-8" }), `芽谱AI-U盘离线讲谱包-${day}.html`);
    setStatus(`已生成离线讲谱包（共 ${packedSongs.length} 首曲目，约 ${kb} KB）。直接拷入 U 盘，断网教室双击即可讲谱、播音、画笔批注与挥拍！`);
  };

  const downloadWorkspaceSnapshot = () => {
    const backup = collectBackup();
    if (!backup) {
      setStatus("本机还没有保存教案、课件、班级进度、考核或自建校歌数据。");
      return;
    }
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    saveFile(backup.blob, `芽谱U盘数据快照-${day}.json`);
    setStatus(`已导出还原卡数据快照（含 ${backup.total} 项本机记录）。到装有冰点还原卡的教室电脑打开芽谱，点“导入备课文件”1 秒恢复全部数据。`);
  };

  return (
    <div className="usb-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="usb-dialog-title" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="usb-modal">
        <header className="usb-modal-head">
          <div>
            <h2 id="usb-dialog-title">制作 U 盘离线便携包</h2>
            <small>专治学校机房断网 &amp; 教室白板“冰点还原卡”重启清空数据</small>
          </div>
          <button type="button" aria-label="关闭弹窗" onClick={onClose}><WorkbenchIcon name="close" /></button>
        </header>

        <div className="usb-modal-body">
          <div className="usb-tips">
            <b>还原卡教室三步法：</b>
            <span>① 办公室点下方下载单文件 .html 拷进 U 盘 → ② 进教室插 U 盘双击即开（无需联网、无需安装，自带简谱播音/画笔/指挥/点名）→ ③ 若教室有网且需完整备课数据，再带一份 .json 快照随时恢复。</span>
          </div>

          <div className="usb-pick-head">
            <label>
              选择分册加歌
              <select value={bookKey} onChange={(e) => setBookKey(e.target.value)}>
                {books.map((book) => <option key={book.key} value={book.key}>{book.title}</option>)}
              </select>
            </label>
            <div className="usb-pick-quick">
              <button type="button" className="wb-outline-btn" onClick={() => selectBookTop(8)}>勾选本册前 8 首</button>
              <button type="button" className="wb-outline-btn" onClick={() => selectBookTop(bookLessonsWithMelody.length)}>全选本册</button>
              <button type="button" className="wb-outline-btn" onClick={() => setSelectedKeys([])}>清空教材选曲</button>
            </div>
          </div>

          <div className="wb-work-chips usb-work-grid">
            {bookLessonsWithMelody.map((item) => (
              <button
                key={item.key}
                type="button"
                className={selectedKeys.includes(item.key) ? "is-active" : ""}
                onClick={() => toggleItem(item.key)}
              >
                {selectedKeys.includes(item.key) ? "✓ " : ""}{item.name}
              </button>
            ))}
          </div>

          <div className="usb-toggles">
            <label>
              <input type="checkbox" checked={includeCustom} onChange={(e) => setIncludeCustom(e.target.checked)} />
              自动打包本机「自建校歌」曲库（{customSongs.length} 首）
            </label>
            <label>
              <input type="checkbox" checked={includeClasses} onChange={(e) => setIncludeClasses(e.target.checked)} />
              附带「班级与进度」清单（{classes.length} 个班）
            </label>
          </div>

          <div className="usb-summary">
            当前打包清单：<b>{packedSongs.length} 首可离线讲谱曲目</b>
            {includeClasses && classes.length > 0 ? ` + ${classes.length} 个平行班进度` : ""}
            （已保存的教案重难点与板书会自动附带进对应曲目）
          </div>

          {status && <p className="usb-status" role="status">{status}</p>}
        </div>

        <footer className="usb-modal-foot">
          <button type="button" className="plan-primary" onClick={downloadOfflineHtml}>
            下载 U 盘离线讲谱包（.html 断网双击即用）
          </button>
          <button type="button" className="wb-outline-btn is-accent" onClick={downloadWorkspaceSnapshot}>
            下载还原卡数据快照（.json）
          </button>
        </footer>
      </div>
    </div>
  );
}
