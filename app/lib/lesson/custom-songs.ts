// 自建校歌 / 社团合唱简谱纯逻辑模块：友好简谱解析 + 智能中文歌词逐字对齐 + 本机存取 + JSON 分享。
// 零运行时相对导入，便于 scripts/test-lib.mjs 独立单测。
import type { Melody, MelodyNote } from "./jianpu";

export type CustomSongRecord = {
  id: string;
  title: string;
  subtitle: string;
  key: string;
  meter: string;
  bpm: number;
  notesText: string;
  lyricsText: string;
  note: string;
  updatedAt: string;
};

export const CUSTOM_SONG_KEYS = ["1=C", "1=D", "1=♭E", "1=E", "1=F", "1=G", "1=♭A", "1=A", "1=♭B", "1=B"] as const;
export const CUSTOM_SONG_METERS = ["2/4", "3/4", "4/4", "6/8"] as const;

const TONIC_MIDI_MAP: Record<string, number> = {
  "1=C": 60,
  "1=D": 62,
  "1=♭E": 63,
  "1=E": 64,
  "1=F": 65,
  "1=G": 67,
  "1=♭A": 56,
  "1=A": 57,
  "1=♭B": 58,
  "1=B": 59,
};

const CUSTOM_SONGS_PREFIX = "yapu-custom-songs:";
export const customSongsStorageKey = (editionKey: string) => `${CUSTOM_SONGS_PREFIX}${editionKey}`;

/** 3 个开箱即用的示例模板，方便老师照着改或一键体验极简讲谱。 */
export const CUSTOM_SONG_TEMPLATES: Array<Omit<CustomSongRecord, "id" | "updatedAt">> = [
  {
    title: "校园晨光（校歌示范）",
    subtitle: "校歌 · 齐唱",
    key: "1=C",
    meter: "4/4",
    bpm: 96,
    notesText: "1 2 3 5 | 6 5 3 - | 2 3 5 3 | 2 - - 0 |\n3 5 6 1' | 6 5 3 2 | 1 2 3 2 | 1 - - 0",
    lyricsText: "朝霞洒满校园草坪\n歌声伴着梦想起航\n勤学善思携手同行\n青春闪耀光芒",
    note: "校歌示范：可直接替换为本校校歌简谱与歌词，支持一键全屏讲谱。",
  },
  {
    title: "小星星（2/4 视唱练习）",
    subtitle: "视唱 · 课堂热身",
    key: "1=C",
    meter: "2/4",
    bpm: 92,
    notesText: "1/ 1/ 5/ 5/ | 6/ 6/ 5 | 4/ 4/ 3/ 3/ | 2/ 2/ 1 |\n5/ 5/ 4/ 4/ | 3/ 3/ 2 | 5/ 5/ 4/ 4/ | 3/ 3/ 2",
    lyricsText: "一闪一闪亮晶晶满天都是小星星挂在天空放光明好像许多小眼睛",
    note: "适合低年级八分音符与四分音符对比练习。",
  },
  {
    title: "友谊微风（3/4 合唱示范）",
    subtitle: "社团 · 抒情圆舞曲",
    key: "1=F",
    meter: "3/4",
    bpm: 104,
    notesText: "3 5 6 | 5 - 3 | 2 3 5 | 3 - - |\n6 5 3 | 2 1 2 | 3 2 6, | 1 - -",
    lyricsText: "微风轻轻吹过操场\n笑声回荡在心房",
    note: "三拍子抒情连贯呼吸练习，注意强弱弱律动。",
  },
];

export function makeCustomSongRecord(
  input: Partial<Omit<CustomSongRecord, "id" | "updatedAt">> & { title: string },
): CustomSongRecord {
  return {
    id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim() || "未命名曲目",
    subtitle: input.subtitle?.trim() ?? "自建简谱",
    key: input.key || "1=C",
    meter: input.meter || "4/4",
    bpm: Math.max(40, Math.min(180, Number(input.bpm) || 96)),
    notesText: input.notesText ?? "1 2 3 5 | 6 5 3 -",
    lyricsText: input.lyricsText ?? "",
    note: input.note ?? "",
    updatedAt: new Date().toISOString(),
  };
}

/** 将老师粘贴的歌词智能切分为逐音符字词：中文自动逐字切分（忽略标点），英文词整体保留，支持 ~（一字多音连音）与 _（过门）。 */
export function tokenizeCustomLyrics(raw: string): string[] {
  const cleaned = raw
    .replace(/[，。、！？；：“”‘’（）()《》【】\[\],.!?;:"'|｜]/g, " ")
    .replace(/\r?\n/g, " ")
    .trim();
  if (!cleaned) return [];
  const out: string[] = [];
  const matches = cleaned.match(/[\u4E00-\u9FFF]|[~_]|[A-Za-z0-9'’-]+/g);
  if (!matches) return out;
  for (const token of matches) {
    out.push(token);
  }
  return out;
}

function expectedBeatsPerBar(meter: string): number | null {
  const m = meter.trim().match(/^(\d+)\/(\d+)$/);
  if (!m) return null;
  const top = Number(m[1]);
  const bottom = Number(m[2]);
  if (!top || !bottom) return null;
  return top * (4 / bottom);
}

/** 宽松、友好地把老师输入的简谱文本解析为标准 Melody 结构，可直接交给 MelodyPlayer 与离线讲谱包使用。 */
export function parseCustomJianpu(input: {
  title: string;
  key: string;
  meter: string;
  bpm: number;
  notesText: string;
  lyricsText?: string;
}): { ok: true; melody: Melody; warnings: string[] } | { ok: false; error: string } {
  const normalized = input.notesText
    .replace(/[｜丨]/g, "|")
    .replace(/[—–－]/g, "-")
    .replace(/[’′]/g, "'")
    .replace(/[，]/g, ",")
    .replace(/\r?\n/g, " ")
    .trim();

  if (!normalized) {
    return { ok: false, error: "请输入至少一个小节的简谱音符，例如：1 2 3 5 | 6 5 3 -" };
  }

  const barStrings = normalized.split("|").map((part) => part.trim()).filter(Boolean);
  if (!barStrings.length) {
    return { ok: false, error: "没有识别到有效小节，请检查小节线「|」之间是否有音符。" };
  }

  const words = tokenizeCustomLyrics(input.lyricsText ?? "");
  let wordIdx = 0;
  let previous: MelodyNote | undefined;
  const bars: MelodyNote[][] = [];

  for (let bIdx = 0; bIdx < barStrings.length; bIdx += 1) {
    const tokens = barStrings[bIdx].split(/\s+/).filter(Boolean);
    const notes: MelodyNote[] = [];
    for (const token of tokens) {
      if (token === "-") {
        if (!notes.length) {
          return { ok: false, error: `第 ${bIdx + 1} 小节开头不能直接写增时线「-」，前面需要先有一个音符。` };
        }
        notes[notes.length - 1].b += 1;
        continue;
      }
      const m = token.match(/^(~?)([#b♯♭♮]?)([0-79])('{0,3}|,{0,3})(\.{0,2})(\/{0,4})(\.{0,2})(t(?:[3-9])?)?$/);
      if (!m) {
        return { ok: false, error: `第 ${bIdx + 1} 小节里的「${token}」无法识别。常用写法：1–7 音符、0 休止、/ 八分、// 十六分、. 附点、- 延长一拍、' 高音、, 低音。` };
      }
      const [, tie, acc, digit, octave, dotBefore, slashes, dotAfter, tupletMark] = m;
      const dots = Math.min(2, dotBefore.length + dotAfter.length);
      const tuplet = tupletMark ? Number(tupletMark.slice(1)) || 3 : undefined;
      const b = 2 ** -slashes.length * (dots === 2 ? 1.75 : dots === 1 ? 1.5 : 1) * (tuplet ? (tuplet - 1) / tuplet : 1);
      const note: MelodyNote = {
        d: Number(digit),
        b,
        o: octave.startsWith("'") ? octave.length : -octave.length,
      };
      if (dots) note.dots = dots as 1 | 2;
      if (tuplet) {
        note.tuplet = tuplet;
        if (tuplet === 3) note.tri = true;
      }
      if (acc) note.a = acc === "#" || acc === "♯" ? 1 : acc === "b" || acc === "♭" ? -1 : 0;

      const samePitch = previous && previous.d === note.d && (previous.o ?? 0) === (note.o ?? 0) && (previous.a ?? 0) === (note.a ?? 0);
      if (tie && samePitch) {
        note.tie = true;
      } else if (tie && note.d) {
        note.slur = true;
      } else if (note.d) {
        const word = words[wordIdx++];
        if (word === "_") note.inst = true;
        else if (word && word !== "~") note.lyric = word;
      }
      if (note.d) previous = note;
      notes.push(note);
    }
    if (notes.length) bars.push(notes);
  }

  if (!bars.length) {
    return { ok: false, error: "没有解析到任何音符。" };
  }

  const key = input.key in TONIC_MIDI_MAP ? input.key : "1=C";
  const tonicMidi = TONIC_MIDI_MAP[key] ?? 60;
  const tonic = key.replace(/^1=/, "");
  const meter = input.meter.trim() || "4/4";
  const bpm = Math.max(40, Math.min(180, Math.round(Number(input.bpm) || 96)));
  const warnings: string[] = [];

  const expected = expectedBeatsPerBar(meter);
  if (expected !== null && bars.length > 0) {
    const mismatchBars: number[] = [];
    bars.forEach((bar, idx) => {
      // 允许首尾小节作为弱起/不完全小节
      if (bars.length > 2 && (idx === 0 || idx === bars.length - 1)) return;
      const total = bar.reduce((sum, n) => sum + n.b, 0);
      if (Math.abs(total - expected) > 1e-3) mismatchBars.push(idx + 1);
    });
    if (mismatchBars.length > 0) {
      warnings.push(`第 ${mismatchBars.slice(0, 6).join("、")} 小节时值与 ${meter} 拍不完全一致（仍可正常播放）。`);
    }
  }

  const melody: Melody = {
    title: input.title.trim() || "自建曲目",
    key,
    tonic,
    tonicMidi,
    meter,
    bpm,
    source: "教师自建简谱",
    bars,
  };

  return { ok: true, melody, warnings };
}

export function loadCustomSongs(editionKey: string): CustomSongRecord[] {
  try {
    const raw = window.localStorage.getItem(customSongsStorageKey(editionKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as CustomSongRecord[] : [];
  } catch {
    return [];
  }
}

export function saveCustomSongs(editionKey: string, list: CustomSongRecord[]): boolean {
  try {
    window.localStorage.setItem(customSongsStorageKey(editionKey), JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

const SONG_EXPORT_MARK = "yapu-custom-song";

export function serializeCustomSong(song: CustomSongRecord): string {
  return JSON.stringify({
    app: SONG_EXPORT_MARK,
    version: 1,
    exportedAt: new Date().toISOString(),
    song,
  }, null, 2);
}

export function parseCustomSongJson(text: string): CustomSongRecord | { error: string } {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { error: "文件格式损坏，无法读取。" }; }
  const obj = parsed as { app?: string; song?: Partial<CustomSongRecord> } | null;
  if (!obj || obj.app !== SONG_EXPORT_MARK || !obj.song || typeof obj.song.notesText !== "string") {
    return { error: "这不是芽谱导出的自建校歌/简谱文件。" };
  }
  return makeCustomSongRecord({
    title: typeof obj.song.title === "string" ? obj.song.title : "导入曲目",
    subtitle: typeof obj.song.subtitle === "string" ? obj.song.subtitle : "自建简谱",
    key: typeof obj.song.key === "string" ? obj.song.key : "1=C",
    meter: typeof obj.song.meter === "string" ? obj.song.meter : "4/4",
    bpm: typeof obj.song.bpm === "number" ? obj.song.bpm : 96,
    notesText: obj.song.notesText,
    lyricsText: typeof obj.song.lyricsText === "string" ? obj.song.lyricsText : "",
    note: typeof obj.song.note === "string" ? obj.song.note : "",
  });
}
