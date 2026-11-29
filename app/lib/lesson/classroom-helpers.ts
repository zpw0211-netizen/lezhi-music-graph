import type { MelodyNote } from "./jianpu";

const KEY_NAMES = ["C", "♭D", "D", "♭E", "E", "F", "♯F", "G", "♭A", "A", "♭B", "B"] as const;

export const VOCAL_RATES = [0.75, 0.85, 1] as const;
export type VocalRate = (typeof VOCAL_RATES)[number];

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

/** 歌词背唱挖空：每小节保留第一个汉字作为起词提示，其余汉字替换为下划线，标点保留。 */
export function maskLyricForRecite(lyric: string | undefined, keepHint: boolean): string {
  if (!lyric) return "\u00A0";
  if (keepHint) return lyric;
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
