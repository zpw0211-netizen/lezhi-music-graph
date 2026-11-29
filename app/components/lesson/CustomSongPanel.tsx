"use client";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { EDITION } from "../../lib/app/books";
import {
  CUSTOM_SONG_KEYS,
  CUSTOM_SONG_METERS,
  CUSTOM_SONG_TEMPLATES,
  loadCustomSongs,
  makeCustomSongRecord,
  parseCustomJianpu,
  parseCustomSongJson,
  saveCustomSongs,
  serializeCustomSong,
  type CustomSongRecord,
} from "../../lib/lesson/custom-songs";
import { saveFile } from "../../lib/lesson/plan-export";
import { MelodyPlayer } from "./MelodyPlayer";
import { AnnotationLayer, AnnotationToolbar, BlackoutCurtain, PodiumToolkit, type PenKind, type Stroke } from "./ClassroomExtras";

const QUICK_SYMBOLS: Array<{ token: string; label: string; tip: string }> = [
  { token: " | ", label: "| 小节线", tip: "分隔一个小节" },
  { token: " -", label: "- 增时线", tip: "前一个音延长一拍" },
  { token: "/", label: "/ 八分", tip: "紧跟在数字后表示半拍（如 5/）" },
  { token: "//", label: "// 十六分", tip: "紧跟在数字后表示 1/4 拍（如 5//）" },
  { token: ".", label: ". 附点", tip: "紧跟在数字后增加一半时值（如 5.）" },
  { token: "'", label: "' 高音", tip: "紧跟在数字后表示高八度（如 1'）" },
  { token: ",", label: ", 低音", tip: "紧跟在数字后表示低八度（如 5,）" },
  { token: " 0", label: "0 休止", tip: "休止一拍" },
  { token: " ~", label: "~ 连音", tip: "加在音符前表示延音线或圆滑线（如 ~5）" },
];

/** 教师自建简谱曲库（校歌 / 班歌 / 合唱社团曲 / 公开课曲目），支持一键极简讲谱大屏与 JSON 共享。 */
export function CustomSongPanel() {
  const [songs, setSongs] = useState<CustomSongRecord[]>(() => (typeof window === "undefined" ? [] : loadCustomSongs(EDITION.key)));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [title, setTitle] = useState(CUSTOM_SONG_TEMPLATES[0].title);
  const [subtitle, setSubtitle] = useState(CUSTOM_SONG_TEMPLATES[0].subtitle);
  const [keySig, setKeySig] = useState(CUSTOM_SONG_TEMPLATES[0].key);
  const [meter, setMeter] = useState(CUSTOM_SONG_TEMPLATES[0].meter);
  const [bpm, setBpm] = useState(CUSTOM_SONG_TEMPLATES[0].bpm);
  const [notesText, setNotesText] = useState(CUSTOM_SONG_TEMPLATES[0].notesText);
  const [lyricsText, setLyricsText] = useState(CUSTOM_SONG_TEMPLATES[0].lyricsText);
  const [note, setNote] = useState(CUSTOM_SONG_TEMPLATES[0].note);
  const [notice, setNotice] = useState("");

  // 全屏「极简讲谱」大屏状态
  const [presentOpen, setPresentOpen] = useState(false);
  const [annotating, setAnnotating] = useState(false);
  const [pen, setPen] = useState<PenKind>("red");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [podiumOpen, setPodiumOpen] = useState(false);
  const [blackout, setBlackout] = useState(false);
  const [groupScores, setGroupScores] = useState<number[]>([0, 0, 0, 0]);

  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(() => parseCustomJianpu({
    title,
    key: keySig,
    meter,
    bpm,
    notesText,
    lyricsText,
  }), [title, keySig, meter, bpm, notesText, lyricsText]);

  const persistSongs = (next: CustomSongRecord[]) => {
    setSongs(next);
    saveCustomSongs(EDITION.key, next);
  };

  const loadSongIntoEditor = (song: CustomSongRecord) => {
    setActiveId(song.id);
    setTitle(song.title);
    setSubtitle(song.subtitle);
    setKeySig(song.key);
    setMeter(song.meter);
    setBpm(song.bpm);
    setNotesText(song.notesText);
    setLyricsText(song.lyricsText);
    setNote(song.note);
    setNotice(`已载入「${song.title}」。`);
  };

  const applyTemplate = (tpl: (typeof CUSTOM_SONG_TEMPLATES)[number]) => {
    setActiveId(null);
    setTitle(tpl.title);
    setSubtitle(tpl.subtitle);
    setKeySig(tpl.key);
    setMeter(tpl.meter);
    setBpm(tpl.bpm);
    setNotesText(tpl.notesText);
    setLyricsText(tpl.lyricsText);
    setNote(tpl.note);
    setNotice(`已载入模板「${tpl.title}」，可直接改成贵校校歌后点“保存到本机曲库”。`);
  };

  const startNewBlank = () => {
    setActiveId(null);
    setTitle("我的校歌 / 自选曲");
    setSubtitle("校歌 · 齐唱");
    setKeySig("1=C");
    setMeter("4/4");
    setBpm(96);
    setNotesText("1 2 3 5 | 6 5 3 - | 2 3 5 3 | 1 - - 0");
    setLyricsText("阳光照耀我们的校园");
    setNote("");
    setNotice("已新建空白简谱，编辑完成后点“保存到本机曲库”。");
  };

  const insertToken = (token: string) => {
    const el = notesRef.current;
    if (!el) {
      setNotesText((prev) => prev + token);
      return;
    }
    const start = el.selectionStart ?? notesText.length;
    const end = el.selectionEnd ?? notesText.length;
    const next = notesText.slice(0, start) + token + notesText.slice(end);
    setNotesText(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const saveCurrent = () => {
    if (!parsed.ok) {
      setNotice(`请先修正简谱再保存：${parsed.error}`);
      return;
    }
    const cleanTitle = title.trim() || "未命名曲目";
    if (activeId && songs.some((item) => item.id === activeId)) {
      const updated = songs.map((item) => item.id === activeId ? {
        ...item,
        title: cleanTitle,
        subtitle: subtitle.trim() || "自建简谱",
        key: keySig,
        meter,
        bpm,
        notesText,
        lyricsText,
        note,
        updatedAt: new Date().toISOString(),
      } : item);
      persistSongs(updated);
      setNotice(`已更新「${cleanTitle}」（导出 U 盘离线包或备课快照时会自动带上）。`);
    } else {
      const created = makeCustomSongRecord({
        title: cleanTitle,
        subtitle: subtitle.trim() || "自建简谱",
        key: keySig,
        meter,
        bpm,
        notesText,
        lyricsText,
        note,
      });
      persistSongs([created, ...songs]);
      setActiveId(created.id);
      setNotice(`已保存「${cleanTitle}」到本机曲库（导出 U 盘离线包时会自动带上）。`);
    }
  };

  const removeSong = (id: string) => {
    const target = songs.find((item) => item.id === id);
    if (!target || !window.confirm(`确定删除自建曲目「${target.title}」吗？`)) return;
    const next = songs.filter((item) => item.id !== id);
    persistSongs(next);
    if (activeId === id) setActiveId(null);
    setNotice(`已删除「${target.title}」。`);
  };

  const exportSongJson = () => {
    const record = makeCustomSongRecord({
      title: title.trim() || "自建曲目",
      subtitle,
      key: keySig,
      meter,
      bpm,
      notesText,
      lyricsText,
      note,
    });
    const safeName = record.title.replace(/[\\/:*?"<>|]/g, "_");
    saveFile(new Blob([serializeCustomSong(record)], { type: "application/json;charset=utf-8" }), `${safeName}.yapu-song.json`);
    setNotice(`已导出「${record.title}」的简谱文件，可发给同组老师一键导入。`);
  };

  const importSongJson = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const res = parseCustomSongJson(await file.text());
    if ("error" in res) { setNotice(res.error); return; }
    persistSongs([res, ...songs]);
    loadSongIntoEditor(res);
    setNotice(`已导入自建曲目「${res.title}」并保存到本机曲库。`);
  };

  // 全屏大屏快捷键：Esc 退出，B 键黑屏纯听
  useEffect(() => {
    if (!presentOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (blackout) setBlackout(false);
        else setPresentOpen(false);
      } else if ((event.key === "b" || event.key === "B") && !event.ctrlKey && !event.metaKey) {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          event.preventDefault();
          setBlackout((v) => !v);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presentOpen, blackout]);

  return (
    <div className="workbench-panel">
      <section className="wb-setup-card">
        <div className="wb-setup-head">
          <div>
            <h2>自建校歌与社团简谱库</h2>
            <p>录入本校校歌、班歌、合唱社团曲或公开课自选曲，立刻拥有点小节播放、移调、视唱/背唱三态、一键全屏讲谱，并可一键打进 U 盘离线包。</p>
          </div>
          <div className="wb-setup-actions">
            <button type="button" className="wb-outline-btn" onClick={startNewBlank}>+ 新建空白</button>
            <button type="button" className="wb-outline-btn" onClick={() => importRef.current?.click()}>导入 .json 曲谱</button>
            <input ref={importRef} type="file" accept=".json,application/json" hidden onChange={importSongJson} />
          </div>
        </div>

        <div className="wb-song-strip" aria-label="已保存曲目与快捷模板">
          <div className="wb-song-strip-group">
            <span>本机已存（{songs.length}）</span>
            {songs.length > 0 ? songs.map((item) => (
              <span key={item.id} className={`wb-song-chip${activeId === item.id ? " is-active" : ""}`}>
                <button type="button" onClick={() => loadSongIntoEditor(item)}>{item.title}</button>
                <button type="button" className="is-rm" aria-label={`删除 ${item.title}`} onClick={() => removeSong(item.id)}>×</button>
              </span>
            )) : <small>还没有保存过曲目，可先改下面模板后点“保存到本机曲库”。</small>}
          </div>
          <div className="wb-song-strip-group">
            <span>示例模板</span>
            {CUSTOM_SONG_TEMPLATES.map((tpl) => (
              <button key={tpl.title} type="button" className="wb-tpl-btn" onClick={() => applyTemplate(tpl)}>{tpl.title}</button>
            ))}
          </div>
        </div>
      </section>

      <section className="wb-setup-card wb-song-editor">
        <div className="wb-song-meta-grid">
          <label>
            曲名
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="如：实验小学校歌" />
          </label>
          <label>
            场合 / 标签
            <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="如：校歌 · 齐唱 / 合唱社团" />
          </label>
          <label>
            调号
            <select value={keySig} onChange={(e) => setKeySig(e.target.value)}>
              {CUSTOM_SONG_KEYS.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          <label>
            拍号
            <select value={meter} onChange={(e) => setMeter(e.target.value)}>
              {CUSTOM_SONG_METERS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label>
            速度（BPM）
            <input type="number" min={40} max={180} value={bpm} onChange={(e) => setBpm(Math.max(40, Math.min(180, Number(e.target.value) || 96)))} />
          </label>
        </div>

        <div className="wb-song-boxes">
          <label>
            <div className="wb-song-label-row">
              <span>简谱音符（空格分隔音符，| 分隔小节）</span>
              <small>例：1/ 2/ 3 5 | 6 5 3 -</small>
            </div>
            <div className="wb-symbol-bar" role="toolbar" aria-label="快捷简谱符号">
              {QUICK_SYMBOLS.map((sym) => (
                <button key={sym.label} type="button" title={sym.tip} onClick={() => insertToken(sym.token)}>{sym.label}</button>
              ))}
            </div>
            <textarea
              ref={notesRef}
              rows={4}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder="输入简谱，例如：1 2 3 5 | 6 5 3 - | 2 3 5 3 | 1 - - 0"
            />
          </label>

          <label>
            <div className="wb-song-label-row">
              <span>歌词（直接粘贴中文即可，自动逐字对齐音符）</span>
              <small>一字多音用 ~ 占位，过门用 _ 占位</small>
            </div>
            <textarea
              rows={4}
              value={lyricsText}
              onChange={(e) => setLyricsText(e.target.value)}
              placeholder="直接粘贴中文歌词即可，无需手动加空格；标点会自动忽略。"
            />
          </label>
        </div>

        <label className="wb-song-note-input">
          教学备注（选填）
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="如：升旗仪式前合唱练习，注意高音 1' 轻声高位置" />
        </label>

        <div className="wb-song-actions">
          <button type="button" className="plan-primary" disabled={!parsed.ok} onClick={() => { setStrokes([]); setAnnotating(false); setPodiumOpen(false); setBlackout(false); setPresentOpen(true); }}>
            极简讲谱大屏
          </button>
          <button type="button" className="wb-outline-btn is-accent" disabled={!parsed.ok} onClick={saveCurrent}>
            {activeId ? "保存修改到本机曲库" : "保存到本机曲库"}
          </button>
          <button type="button" className="wb-outline-btn" disabled={!parsed.ok} onClick={exportSongJson}>导出 .json 发给同事</button>
          {notice && <span className="wb-song-notice" role="status">{notice}</span>}
        </div>

        {!parsed.ok ? (
          <p className="wb-song-error" role="alert">{parsed.error}</p>
        ) : (
          <div className="wb-song-preview">
            {parsed.warnings.length > 0 && (
              <p className="wb-song-warn">{parsed.warnings.join(" ")}</p>
            )}
            {!presentOpen && (
              <MelodyPlayer
                key={`preview:${activeId ?? "new"}:${parsed.melody.key}:${parsed.melody.meter}:${parsed.melody.bpm}:${notesText}`}
                melody={parsed.melody}
              />
            )}
          </div>
        )}
      </section>

      {presentOpen && parsed.ok && (
        <div className={`present reflect is-score-only${annotating ? " is-annotating" : ""}`} data-stage="construct" role="dialog" aria-modal="true" aria-label={`${title} 极简讲谱大屏`}>
          <div className="present-stage-wrap">
            <main className="present-stage">
              <div className="present-fit">
                <div className="reflect-wide is-practice reflect-score-mode">
                  <div className="reflect-score-header">
                    <div>
                      <h2>{title.trim() || "自建曲目"}</h2>
                      <small>{[subtitle, `${parsed.melody.key} · ${parsed.melody.meter} · ♩=${parsed.melody.bpm}`, note].filter(Boolean).join(" · ")}</small>
                    </div>
                  </div>
                  <MelodyPlayer
                    key={`present:${activeId ?? "new"}:${parsed.melody.key}:${parsed.melody.meter}:${parsed.melody.bpm}:${notesText}`}
                    melody={parsed.melody}
                    large
                  />
                </div>
              </div>
              <AnnotationLayer active={annotating} pen={pen} strokes={strokes} onStrokesChange={setStrokes} />
            </main>
          </div>
          {annotating && (
            <AnnotationToolbar
              pen={pen}
              hasStrokes={strokes.length > 0}
              onPenChange={setPen}
              onUndo={() => setStrokes((prev) => prev.slice(0, -1))}
              onClear={() => setStrokes([])}
              onClose={() => setAnnotating(false)}
            />
          )}
          {podiumOpen && (
            <PodiumToolkit
              defaultMeter={parsed.melody.meter}
              defaultBpm={parsed.melody.bpm}
              groupScores={groupScores}
              onGroupScoresChange={setGroupScores}
              onClose={() => setPodiumOpen(false)}
            />
          )}
          {blackout && <BlackoutCurtain workName={title.trim() || "自建曲目"} onDismiss={() => setBlackout(false)} />}
          <footer className="present-bar">
            <span>{title.trim() || "自建曲目"} · 自建简谱</span>
            <div className="present-nav">
              <button type="button" aria-pressed={annotating} onClick={() => setAnnotating((v) => !v)}>画笔</button>
              <button type="button" aria-pressed={podiumOpen} onClick={() => setPodiumOpen((v) => !v)}>讲台</button>
              <button type="button" aria-pressed={blackout} onClick={() => setBlackout((v) => !v)}>黑屏</button>
              <button type="button" onClick={() => setPresentOpen(false)}>退出讲谱</button>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}
