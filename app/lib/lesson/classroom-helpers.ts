import type { Melody, MelodyNote } from "./jianpu";

const DEGREE_SEMITONES = [0, 0, 2, 4, 5, 7, 9, 11] as const;
const KEY_NAMES = ["C", "♭D", "D", "♭E", "E", "F", "♯F", "G", "♭A", "A", "♭B", "B"] as const;
const SHARP_PCS = new Set([1, 3, 6, 8, 10]);
const MAJOR_SCALE_OFFSETS = new Map<number, string>([
  [0, "1"],
  [2, "2"],
  [4, "3"],
  [5, "4"],
  [7, "5"],
  [9, "6"],
  [11, "7"],
]);

export const VOCAL_RATES = [0.75, 0.85, 1] as const;
export type VocalRate = (typeof VOCAL_RATES)[number];

/** 人声不断流热切档位：原唱 / 轻伴唱 / 纯伴奏。 */
export type VocalMix = "lead" | "soft" | "accomp";
export const VOCAL_MIX_ORDER: readonly VocalMix[] = ["lead", "soft", "accomp"];
export const VOCAL_MIX_LABELS: Record<VocalMix, string> = {
  lead: "原唱",
  soft: "轻伴唱",
  accomp: "纯伴奏",
};

export function nextVocalMix(current: VocalMix): VocalMix {
  const idx = VOCAL_MIX_ORDER.indexOf(current);
  return VOCAL_MIX_ORDER[(idx + 1) % VOCAL_MIX_ORDER.length];
}

/** 计算人声热切各档位对应的 WebAudio 增益、慢速 HTMLAudio 音量与钢琴伴奏增益。 */
export function vocalMixGains(mix: VocalMix, accompanyEnabled: boolean, accBaseGain: number): {
  vocalGain: number;
  slowVocalVolume: number;
  accGain: number;
} {
  if (mix === "accomp") {
    return { vocalGain: 0, slowVocalVolume: 0, accGain: accBaseGain * 1.15 };
  }
  if (mix === "soft") {
    return { vocalGain: 0.36, slowVocalVolume: 0.34, accGain: accBaseGain };
  }
  return { vocalGain: 1, slowVocalVolume: 0.92, accGain: accompanyEnabled ? accBaseGain : 0 };
}

export type PitchCueKey = {
  midi: number;
  noteLabel: string;
  degreeLabel: string | null;
  isBlack: boolean;
  isTonic: boolean;
  isTriad: boolean;
  isFirstNote: boolean;
};

export type PitchCueSpec = {
  tonicMidi: number;
  keyLabel: string;
  triadMidis: [number, number, number];
  firstNoteMidi: number;
  firstNoteLabel: string;
  keys: PitchCueKey[];
};

export function midiPitchLabel(midi: number): string {
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  const octave = Math.floor(Math.round(midi) / 12) - 1;
  return `${KEY_NAMES[pc]}${octave}`;
}

export function jianpuDegreeLabel(note: MelodyNote): string {
  if (note.d < 1 || note.d > 7) return "";
  const acc = note.a === 1 ? "♯" : note.a === -1 ? "♭" : "";
  const oct = note.o ?? 0;
  const suffix = oct > 0 ? "'".repeat(oct) : oct < 0 ? ",".repeat(-oct) : "";
  return `${acc}${note.d}${suffix}`;
}

/** 根据当前曲目与移调量，生成“一键给起音（1-3-5→首音）”及 15 键迷你定音键盘数据。 */
export function pitchCueSpec(melody: Melody, pitchShift = 0): PitchCueSpec {
  const tonicMidi = melody.tonicMidi + pitchShift;
  // 把起音主和弦放在舒适的中音区（C4–B4，MIDI 60–71），方便老师和学生听辨开口。
  let cueTonic = tonicMidi;
  while (cueTonic < 58) cueTonic += 12;
  while (cueTonic > 71) cueTonic -= 12;
  const triadMidis: [number, number, number] = [cueTonic, cueTonic + 4, cueTonic + 7];

  const flat = melody.bars.flat();
  const firstNote = flat.find((n) => n.d >= 1 && n.d <= 7 && !n.inst) ?? flat.find((n) => n.d >= 1 && n.d <= 7);
  const firstNoteMidi = firstNote
    ? melody.tonicMidi + DEGREE_SEMITONES[firstNote.d] + 12 * (firstNote.o ?? 0) + (firstNote.a ?? 0) + pitchShift
    : cueTonic;
  const firstDegree = firstNote ? jianpuDegreeLabel(firstNote) : "1";
  const firstNoteLabel = `${firstDegree}（${midiPitchLabel(firstNoteMidi)}）`;

  // 以主音下方小三度到上方大九度（共 16 个半音）铺开迷你定音键盘，覆盖低音 6、7 到高音 1'、2'。
  const base = Math.max(48, Math.min(60, cueTonic - 3));
  const keys: PitchCueKey[] = [];
  for (let midi = base; midi <= base + 17; midi += 1) {
    const pc = ((midi % 12) + 12) % 12;
    const rel = (((midi - cueTonic) % 12) + 12) % 12;
    const octDiff = Math.floor((midi - cueTonic) / 12);
    const baseDeg = MAJOR_SCALE_OFFSETS.get(rel) ?? null;
    const degreeLabel = baseDeg
      ? `${baseDeg}${octDiff > 0 ? "'".repeat(octDiff) : octDiff < 0 ? ",".repeat(-octDiff) : ""}`
      : null;
    keys.push({
      midi,
      noteLabel: midiPitchLabel(midi),
      degreeLabel,
      isBlack: SHARP_PCS.has(pc),
      isTonic: rel === 0,
      isTriad: rel === 0 || rel === 4 || rel === 7,
      isFirstNote: midi === firstNoteMidi,
    });
  }

  return {
    tonicMidi: cueTonic,
    keyLabel: transposedKeyLabel(melody.key, melody.tonicMidi, pitchShift),
    triadMidis,
    firstNoteMidi,
    firstNoteLabel,
    keys,
  };
}

/** 难点小节四步过关：拍节奏 → 慢唱谱 → 原速跟唱 → 伴奏过关。 */
export type DrillStepId = "rhythm" | "slow" | "follow" | "accomp";

export const DRILL_STEPS: ReadonlyArray<{ id: DrillStepId; index: number; label: string; tip: string }> = [
  { id: "rhythm", index: 1, label: "拍节奏", tip: "只听节拍器与节奏拍点，先稳住切分、附点和休止" },
  { id: "slow", index: 2, label: "慢唱谱", tip: "0.75× 放慢速度并隐藏歌词，专注唱准简谱音高" },
  { id: "follow", index: 3, label: "原速跟唱", tip: "恢复原速与原唱词谱，带全班连贯唱熟" },
  { id: "accomp", index: 4, label: "伴奏过关", tip: "切到纯伴奏并留首字提示，检验独立演唱" },
];

export function drillStepConfig(step: DrillStepId, melodyBpm: number, hasVocal: boolean, hasLyrics: boolean): {
  rhythmOnly: boolean;
  vocalRate: VocalRate;
  tempo: number;
  vocalMix: VocalMix;
  lyricMode: "show" | "hide" | "recite" | "blank";
  countIn: boolean;
} {
  if (step === "rhythm") {
    return {
      rhythmOnly: true,
      vocalRate: 1,
      tempo: Math.max(48, Math.round(melodyBpm * 0.9)),
      vocalMix: "lead",
      lyricMode: hasLyrics ? "show" : "hide",
      countIn: true,
    };
  }
  if (step === "slow") {
    return {
      rhythmOnly: false,
      vocalRate: 0.75,
      tempo: Math.max(44, Math.round(melodyBpm * 0.75)),
      vocalMix: "lead",
      lyricMode: "hide",
      countIn: false,
    };
  }
  if (step === "follow") {
    return {
      rhythmOnly: false,
      vocalRate: 1,
      tempo: melodyBpm,
      vocalMix: "lead",
      lyricMode: "show",
      countIn: false,
    };
  }
  return {
    rhythmOnly: false,
    vocalRate: 1,
    tempo: melodyBpm,
    vocalMix: hasVocal ? "accomp" : "lead",
    lyricMode: hasLyrics ? "recite" : "show",
    countIn: true,
  };
}

/** 上课模式翻页笔映射：翻页模式（常规 PPT 翻页） vs 教唱模式（有乐谱时 PageDown/PageUp 控制教唱）。 */
export type ClickerMode = "slide" | "teach";
export type ClickerAction = "forward" | "back" | "toggle-play" | "follow-next" | "follow-repeat" | "pitch-cue";

export function resolveClickerAction(
  key: "PageDown" | "PageUp",
  mode: ClickerMode,
  ctx: { hasPlayer: boolean; followActive: boolean },
): ClickerAction {
  if (mode !== "teach" || !ctx.hasPlayer) {
    return key === "PageDown" ? "forward" : "back";
  }
  if (ctx.followActive) {
    return key === "PageDown" ? "follow-next" : "follow-repeat";
  }
  return key === "PageDown" ? "toggle-play" : "pitch-cue";
}

/** 移调后的调号显示：原调保留教材写法，移调后给出新调名与半音差。 */
export function transposedKeyLabel(originalKey: string, tonicMidi: number, shift: number): string {
  if (!shift) return originalKey;
  const pc = (((tonicMidi + shift) % 12) + 12) % 12;
  const sign = shift > 0 ? `+${shift}` : `${shift}`;
  return `1=${KEY_NAMES[pc]}（${sign}半音）`;
}

/** 预备拍（1 小节）的拍数与每拍的四分音符时长。 */
export function countInBeatsOf(meter: string): { count: number; beatLen: number } {
  const match = meter.match(/(\d+)\s*\/\s*(\d+)/);
  if (!match) return { count: 4, beatLen: 1 };
  const top = Math.max(1, Math.min(12, Number(match[1])));
  const bottom = Number(match[2]);
  if (bottom === 8) return { count: top, beatLen: 0.5 };
  if (bottom === 2) return { count: top, beatLen: 2 };
  return { count: top, beatLen: 4 / (bottom || 4) };
}

/** 每小节在主旋律中的起止拍（按四分音符计）。 */
export function barBeatSpans(bars: MelodyNote[][]): Array<{ start: number; end: number }> {
  const out: Array<{ start: number; end: number }> = [];
  let beat = 0;
  for (const bar of bars) {
    const start = beat;
    for (const note of bar) beat += note.b;
    out.push({ start, end: beat });
  }
  return out;
}

/** 规范化 A-B 小节循环范围（0-based 闭区间）。 */
export function normalizeLoopRange(startBar: number, endBar: number, barCount: number): { start: number; end: number } | null {
  if (barCount < 1) return null;
  const max = barCount - 1;
  const a = Math.max(0, Math.min(max, Math.round(startBar)));
  const b = Math.max(0, Math.min(max, Math.round(endBar)));
  return a <= b ? { start: a, end: b } : { start: b, end: a };
}

export type MelodySection = {
  label: string;
  startBar: number;
  endBar: number;
  startBeat: number;
  endBeat: number;
  weight: number;
  tone: "a" | "b" | "c" | "intro";
};

function toneForSectionLabel(label: string, index: number): MelodySection["tone"] {
  if (/引子|前奏|间奏|尾声|结束/.test(label)) return "intro";
  if (/^A/i.test(label)) return "a";
  if (/^B/i.test(label)) return "b";
  if (/^C/i.test(label)) return "c";
  return (["a", "b", "c"] as const)[index % 3];
}

/** 仅当教材明确标有曲式段标（marks，如 A / B / A′）时生成曲式结构进度条；无段标返回 null，不强行拼凑乐句导航。 */
export function buildMelodySections(
  bars: MelodyNote[][],
  marks?: Record<number, string>,
): { kind: "form"; items: MelodySection[] } | null {
  if (bars.length < 2) return null;
  const spans = barBeatSpans(bars);

  const markEntries = Object.entries(marks ?? {})
    .map(([k, label]) => ({ bar: Number(k), label: label.trim() }))
    .filter((entry) => Number.isInteger(entry.bar) && entry.bar >= 0 && entry.bar < bars.length && entry.label)
    .sort((a, b) => a.bar - b.bar);

  if (markEntries.length >= 2 || (markEntries.length === 1 && markEntries[0].bar > 0)) {
    const raw: Array<{ label: string; startBar: number; endBar: number }> = [];
    if (markEntries[0].bar > 0) {
      raw.push({ label: "前段", startBar: 0, endBar: markEntries[0].bar - 1 });
    }
    markEntries.forEach((entry, idx) => {
      const nextBar = idx + 1 < markEntries.length ? markEntries[idx + 1].bar : bars.length;
      if (entry.bar < nextBar) {
        raw.push({ label: entry.label, startBar: entry.bar, endBar: nextBar - 1 });
      }
    });
    if (raw.length >= 2) {
      return {
        kind: "form",
        items: raw.map((seg, idx) => {
          const startBeat = spans[seg.startBar]?.start ?? 0;
          const endBeat = spans[seg.endBar]?.end ?? startBeat;
          return {
            ...seg,
            startBeat,
            endBeat,
            weight: Math.max(1, endBeat - startBeat),
            tone: toneForSectionLabel(seg.label, idx),
          };
        }),
      };
    }
  }

  return null;
}

/** 识别教室触控大屏上的水平滑动翻页手势：返回 1（向左滑→下一页）、-1（向右滑→上一页）或 0（忽略）。 */
export function detectHorizontalSwipe(dx: number, dy: number, elapsedMs: number): -1 | 0 | 1 {
  if (elapsedMs > 850 || Math.abs(dx) < 64) return 0;
  if (Math.abs(dy) > Math.abs(dx) * 0.5) return 0;
  return dx < 0 ? 1 : -1;
}

/** 歌词背唱挖空：keepHint=true 保留起词提示；blindAll=true 时连首字一并挖空，标点保留。 */
export function maskLyricForRecite(lyric: string | undefined, keepHint: boolean, blindAll = false): string {
  if (!lyric) return "\u00A0";
  if (keepHint && !blindAll) return lyric;
  return lyric.replace(/[\p{Script=Han}A-Za-z0-9]/gu, "＿");
}

/** 课堂随机点名（不重复抽取）：从 1..total 中避开已抽过的学号，全部抽完后自动开始新一轮。 */
export function pickNextStudent(total: number, alreadyPicked: number[], rand: () => number = Math.random): { picked: number; reset: boolean } {
  const n = Math.max(1, Math.min(120, Math.floor(total)));
  const used = new Set(alreadyPicked.filter((x) => x >= 1 && x <= n));
  const pool: number[] = [];
  for (let i = 1; i <= n; i += 1) {
    if (!used.has(i)) pool.push(i);
  }
  const reset = pool.length === 0;
  const source = reset ? Array.from({ length: n }, (_, i) => i + 1) : pool;
  const idx = Math.min(source.length - 1, Math.max(0, Math.floor(rand() * source.length)));
  return { picked: source[idx] ?? 1, reset };
}
