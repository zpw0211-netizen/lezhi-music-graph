// Lesson melodies, hand-transcribed from the textbook scores. A work may have
// several excerpts (themes printed separately), each possibly with extra voices.
import { KEY_MELODIES } from "./melodies-key";
import G1S1 from "./melodies-g1s1";
import G1S2 from "./melodies-g1s2";
import G2S1 from "./melodies-g2s1";
import G2S2 from "./melodies-g2s2";
import G3S1 from "./melodies-g3s1";
import G3S2 from "./melodies-g3s2";
import G4S1 from "./melodies-g4s1";
import G5S1 from "./melodies-g5s1";
import G6S1 from "./melodies-g6s1";
import G7S1 from "./melodies-g7s1";
import G7S2 from "./melodies-g7s2";
import G8S1 from "./melodies-g8s1";
import G8S2 from "./melodies-g8s2";
import G9S1 from "./melodies-g9s1";
import G9S2 from "./melodies-g9s2";
import PEP_G1S1 from "./melodies-pep-g1s1";
import PEP_G1S2 from "./melodies-pep-g1s2";
import PEP_G2S1 from "./melodies-pep-g2s1";
import PEP_G2S2 from "./melodies-pep-g2s2";
import PEP_G3S1 from "./melodies-pep-g3s1";
import PEP_G3S2 from "./melodies-pep-g3s2";
import PEP_G4S1 from "./melodies-pep-g4s1";
import PEP_G5S1 from "./melodies-pep-g5s1";
import PEP_G6S1 from "./melodies-pep-g6s1";
import PEP_G7S1 from "./melodies-pep-g7s1";
import PEP_G7S2 from "./melodies-pep-g7s2";
import PEP_G8S1 from "./melodies-pep-g8s1";
import PEP_G8S2 from "./melodies-pep-g8s2";
import PEP_G9S1 from "./melodies-pep-g9s1";
import WX_G1S1 from "./melodies-wx-g1s1";
import WX_G1S2 from "./melodies-wx-g1s2";
import WX_G2S1 from "./melodies-wx-g2s1";
import WX_G2S2 from "./melodies-wx-g2s2";
import WX_G3S1 from "./melodies-wx-g3s1";
import WX_G3S2 from "./melodies-wx-g3s2";
import WX_G4S1 from "./melodies-wx-g4s1";
import WX_G5S1 from "./melodies-wx-g5s1";
import WX_G6S1 from "./melodies-wx-g6s1";
import WX_G7S1 from "./melodies-wx-g7s1";
import WX_G7S2 from "./melodies-wx-g7s2";
import WX_G8S1 from "./melodies-wx-g8s1";
import WX_G8S2 from "./melodies-wx-g8s2";
import WX_G9S1 from "./melodies-wx-g9s1";
import WX_G9S2 from "./melodies-wx-g9s2";
import WX_PEP_G1S1 from "./melodies-wx-pep-g1s1";
import WX_PEP_G1S2 from "./melodies-wx-pep-g1s2";
import WX_PEP_G2S1 from "./melodies-wx-pep-g2s1";
import WX_PEP_G2S2 from "./melodies-wx-pep-g2s2";
import WX_PEP_G3S1 from "./melodies-wx-pep-g3s1";
import WX_PEP_G3S2 from "./melodies-wx-pep-g3s2";
import WX_PEP_G4S1 from "./melodies-wx-pep-g4s1";
import WX_PEP_G5S1 from "./melodies-wx-pep-g5s1";
import WX_PEP_G6S1 from "./melodies-wx-pep-g6s1";
import WX_PEP_G7S1 from "./melodies-wx-pep-g7s1";
import WX_PEP_G7S2 from "./melodies-wx-pep-g7s2";
import WX_PEP_G8S1 from "./melodies-wx-pep-g8s1";
import WX_PEP_G8S2 from "./melodies-wx-pep-g8s2";
import WX_PEP_G9S1 from "./melodies-wx-pep-g9s1";
import XY_G1S1 from "./melodies-xy-g1s1";
import XY_G1S2 from "./melodies-xy-g1s2";
import XY_G2S1 from "./melodies-xy-g2s1";
import XY_G2S2 from "./melodies-xy-g2s2";
import XY_G3S1 from "./melodies-xy-g3s1";
import XY_G3S2 from "./melodies-xy-g3s2";
import XY_G4S1 from "./melodies-xy-g4s1";
import XY_G5S1 from "./melodies-xy-g5s1";
import XY_G6S1 from "./melodies-xy-g6s1";
import XY_G7S1 from "./melodies-xy-g7s1";
import XY_G7S2 from "./melodies-xy-g7s2";
import XY_G8S1 from "./melodies-xy-g8s1";
import XY_G8S2 from "./melodies-xy-g8s2";
import XY_G9S1 from "./melodies-xy-g9s1";
import HS_M1 from "./melodies-hs-m1";
import HS_M4 from "./melodies-hs-m4";
import HC_G1S1 from "./melodies-hc-g1s1";
import HC_G1S2 from "./melodies-hc-g1s2";
import HC_G2S1 from "./melodies-hc-g2s1";
import HC_G2S2 from "./melodies-hc-g2s2";
import HC_G3S1 from "./melodies-hc-g3s1";
import HC_G3S2 from "./melodies-hc-g3s2";
import HC_G4S1 from "./melodies-hc-g4s1";
import HC_G5S1 from "./melodies-hc-g5s1";
import HC_G6S1 from "./melodies-hc-g6s1";
import HC_G7S1 from "./melodies-hc-g7s1";
import HC_G7S2 from "./melodies-hc-g7s2";
import HC_G8S1 from "./melodies-hc-g8s1";
import HC_G8S2 from "./melodies-hc-g8s2";
import HC_G9S1 from "./melodies-hc-g9s1";
import SS_G1S1 from "./melodies-ss-g1s1";
import SS_G1S2 from "./melodies-ss-g1s2";
import SS_G2S1 from "./melodies-ss-g2s1";
import SS_G2S2 from "./melodies-ss-g2s2";
import SS_G3S1 from "./melodies-ss-g3s1";
import SS_G3S2 from "./melodies-ss-g3s2";
import SS_G4S1 from "./melodies-ss-g4s1";
import SS_G5S1 from "./melodies-ss-g5s1";
import SS_G6S1 from "./melodies-ss-g6s1";
import SS_G7S1 from "./melodies-ss-g7s1";
import SS_G7S2 from "./melodies-ss-g7s2";
import SS_G8S1 from "./melodies-ss-g8s1";
import SS_G8S2 from "./melodies-ss-g8s2";
import SS_G9S1 from "./melodies-ss-g9s1";
import { DRAFT_MELODIES } from "./melodies-draft";
import { STAFF_KEYS } from "./staff-key-data";
import { STAFF_PLACEMENT } from "./staff-placement-data";
import type { Melody } from "./jianpu";

export type { Melody, MelodyNote, TupletGroup } from "./jianpu";
export { checkMelody, displayMeter, jianpu, midiOf, notation, tupletGroupsOf } from "./jianpu";

const BOOKS: Array<[string, Record<string, Melody[]>]> = [
  ["g1s1", G1S1], ["g1s2", G1S2], ["g2s1", G2S1], ["g2s2", G2S2], ["g3s1", G3S1], ["g3s2", G3S2],
  ["g4s1", G4S1], ["g5s1", G5S1], ["g6s1", G6S1],
  ["g7s1", G7S1], ["g7s2", G7S2], ["g8s1", G8S1], ["g8s2", G8S2], ["g9s1", G9S1], ["g9s2", G9S2],
];
const WX_BOOKS: Array<[string, Record<string, Melody[]>]> = [
  ["wx-g1s1", WX_G1S1], ["wx-g1s2", WX_G1S2], ["wx-g2s1", WX_G2S1], ["wx-g2s2", WX_G2S2], ["wx-g3s1", WX_G3S1], ["wx-g3s2", WX_G3S2],
  ["wx-g4s1", WX_G4S1], ["wx-g5s1", WX_G5S1], ["wx-g6s1", WX_G6S1],
  ["wx-g7s1", WX_G7S1], ["wx-g7s2", WX_G7S2], ["wx-g8s1", WX_G8S1], ["wx-g8s2", WX_G8S2], ["wx-g9s1", WX_G9S1], ["wx-g9s2", WX_G9S2],
];
// People’s Education Press recordings stay keyed by edition so same-titled
// works cannot fall through to the People’s Music Publishing transcription.
// Keys drop the 《》 so they match the work names in the 人教版 textbook sources.
const pepKeys = (book: Record<string, Melody[]>) => Object.fromEntries(Object.entries(book).map(([name, melodies]) => [name.replace(/^《|》$/g, ""), melodies]));
/** 人教版 books whose transcriptions have been checked bar by bar against the pages; only these play on the site. */
const REVIEWED_PEP_BOOK_KEYS = ["pep-g1s1", "pep-g1s2", "pep-g2s1", "pep-g2s2", "pep-g3s1", "pep-g3s2", "pep-g4s1", "pep-g5s1", "pep-g6s1", "pep-g7s1", "pep-g7s2", "pep-g8s1", "pep-g8s2", "pep-g9s1"];
export const PEP_REVIEWED_BOOKS = new Set<string>([...REVIEWED_PEP_BOOK_KEYS, ...REVIEWED_PEP_BOOK_KEYS.map((key) => `wx-${key}`)]);
const PEP_BOOKS: Array<[string, Record<string, Melody[]>]> = ([["pep-g1s1", PEP_G1S1], ["pep-g1s2", PEP_G1S2], ["pep-g2s1", PEP_G2S1], ["pep-g2s2", PEP_G2S2], ["pep-g3s1", PEP_G3S1], ["pep-g3s2", PEP_G3S2], ["pep-g4s1", PEP_G4S1], ["pep-g5s1", PEP_G5S1], ["pep-g6s1", PEP_G6S1], ["pep-g7s1", PEP_G7S1], ["pep-g7s2", PEP_G7S2], ["pep-g8s1", PEP_G8S1], ["pep-g8s2", PEP_G8S2], ["pep-g9s1", PEP_G9S1]] as Array<[string, Record<string, Melody[]>]>).map(([key, book]) => [key, pepKeys(book)]);
const WX_PEP_BOOKS: Array<[string, Record<string, Melody[]>]> = ([
  ["wx-pep-g1s1", WX_PEP_G1S1], ["wx-pep-g1s2", WX_PEP_G1S2], ["wx-pep-g2s1", WX_PEP_G2S1], ["wx-pep-g2s2", WX_PEP_G2S2], ["wx-pep-g3s1", WX_PEP_G3S1], ["wx-pep-g3s2", WX_PEP_G3S2],
  ["wx-pep-g4s1", WX_PEP_G4S1], ["wx-pep-g5s1", WX_PEP_G5S1], ["wx-pep-g6s1", WX_PEP_G6S1], ["wx-pep-g7s1", WX_PEP_G7S1], ["wx-pep-g7s2", WX_PEP_G7S2],
  ["wx-pep-g8s1", WX_PEP_G8S1], ["wx-pep-g8s2", WX_PEP_G8S2], ["wx-pep-g9s1", WX_PEP_G9S1],
] as Array<[string, Record<string, Melody[]>]>).map(([key, book]) => [key, pepKeys(book)]);
// 湘艺版各册自己的转写，同样按版本分开存放，键去掉《》。
const XY_BOOKS: Array<[string, Record<string, Melody[]>]> = ([["xy-g1s1", XY_G1S1], ["xy-g1s2", XY_G1S2], ["xy-g2s1", XY_G2S1], ["xy-g2s2", XY_G2S2], ["xy-g3s1", XY_G3S1], ["xy-g3s2", XY_G3S2], ["xy-g4s1", XY_G4S1], ["xy-g5s1", XY_G5S1], ["xy-g6s1", XY_G6S1], ["xy-g7s1", XY_G7S1], ["xy-g7s2", XY_G7S2], ["xy-g8s1", XY_G8S1], ["xy-g8s2", XY_G8S2], ["xy-g9s1", XY_G9S1]] as Array<[string, Record<string, Melody[]>]>).map(([key, book]) => [key, pepKeys(book)]);
// 高中各册自己的转写，同样按册分开存放，键去掉《》。
const HS_BOOKS: Array<[string, Record<string, Melody[]>]> = ([["hs-m1", HS_M1], ["hs-m4", HS_M4]] as Array<[string, Record<string, Melody[]>]>).map(([key, book]) => [key, pepKeys(book)]);
// 花城版各册自己的转写，同样按册分开存放，键去掉《》。
const HC_BOOKS: Array<[string, Record<string, Melody[]>]> = ([["hc-g1s1", HC_G1S1], ["hc-g1s2", HC_G1S2], ["hc-g2s1", HC_G2S1], ["hc-g2s2", HC_G2S2], ["hc-g3s1", HC_G3S1], ["hc-g3s2", HC_G3S2], ["hc-g4s1", HC_G4S1], ["hc-g5s1", HC_G5S1], ["hc-g6s1", HC_G6S1], ["hc-g7s1", HC_G7S1], ["hc-g7s2", HC_G7S2], ["hc-g8s1", HC_G8S1], ["hc-g8s2", HC_G8S2], ["hc-g9s1", HC_G9S1]] as Array<[string, Record<string, Melody[]>]>).map(([key, book]) => [key, pepKeys(book)]);
// 苏少版各册自己的转写，同样按册分开存放，键去掉《》。
const SS_BOOKS: Array<[string, Record<string, Melody[]>]> = ([["ss-g1s1", SS_G1S1], ["ss-g1s2", SS_G1S2], ["ss-g2s1", SS_G2S1], ["ss-g2s2", SS_G2S2], ["ss-g3s1", SS_G3S1], ["ss-g3s2", SS_G3S2], ["ss-g4s1", SS_G4S1], ["ss-g5s1", SS_G5S1], ["ss-g6s1", SS_G6S1], ["ss-g7s1", SS_G7S1], ["ss-g7s2", SS_G7S2], ["ss-g8s1", SS_G8S1], ["ss-g8s2", SS_G8S2], ["ss-g9s1", SS_G9S1]] as Array<[string, Record<string, Melody[]>]>).map(([key, book]) => [key, pepKeys(book)]);
const SS_MELODY_ALIASES: Record<string, Record<string, string | string[]>> = {
  "ss-g1s1": {
    "祖国，祖国我们爱你": "祖国，我们爱你",
    "《惊愕交响曲》第二乐章（片段）": "惊愕交响曲",
  },
  "ss-g1s2": {
    "包子、剪子、锤": "包子、剪子、锤·歌声呼应",
  },
  "ss-g2s2": {
    "歌中歌": "歌中歌·红太阳照山河",
  },
  "ss-g3s1": {
    "Do Re Mi": "Do-Re-Mi",
    "竖笛练习（一）": ["竖笛练习（一）·指法7吹奏", "竖笛练习（一）·指法7接龙"],
    "竖笛练习（二）": "竖笛练习（二）·接龙吹奏",
    "竖笛练习（三）": "竖笛练习（三）·接龙吹奏",
    "竖笛练习（四）": "竖笛练习（四）·第一条",
    "竖笛练习（五）": ["小快板", "竖笛练习（五）·第二条"],
    "竖笛练习（六）": ["竖笛练习（六）·第一条", "竖笛练习（六）·第二条"],
  },
  "ss-g3s2": {
    "赶花会": ["赶花会·主题一", "赶花会·主题二"],
    "竖笛练习（一）": "拍豆角",
    "竖笛练习（二）": ["四川民歌·太阳", "竖笛练习（二）·第一条", "竖笛练习（二）·长音与节奏"],
    "竖笛练习（三）": "啄木鸟",
    "竖笛练习（四）": "竖笛练习（四）·二声部轮奏",
    "竖笛练习（五）": "竖笛练习（五）·二声部",
    "竖笛练习（六）": "布谷鸟",
  },
};
const GRADE_LABELS: Record<string, string> = { "1": "一年级", "2": "二年级", "3": "三年级", "4": "四年级", "5": "五年级", "6": "六年级", "7": "七年级", "8": "八年级", "9": "九年级" };
export const PEP_MELODY_BOOKS = PEP_BOOKS.map(([key]) => {
  const match = key.match(/^pep-g(\d+)s([12])$/);
  if (!match) throw new Error(`Invalid PEP melody book key: ${key}`);
  const [, grade, semester] = match;
  const term = semester === "1" ? "上册" : "下册";
  return { key, grade: Number(grade), semester: term, title: `${GRADE_LABELS[grade]}${term}` };
});
/** Each book's own transcriptions. A work printed in several books (国歌, 草原上…) keeps each book's version apart. */
export const BOOK_MELODIES: Record<string, Record<string, Melody[]>> = Object.fromEntries([...BOOKS, ...PEP_BOOKS, ...WX_BOOKS, ...WX_PEP_BOOKS, ...XY_BOOKS, ...HS_BOOKS, ...HC_BOOKS, ...SS_BOOKS]);
/** Book-agnostic lookup (律坊, fallbacks): the key melody plus the first book that prints the work. */
export const MELODIES: Record<string, Melody[]> = Object.fromEntries(Object.entries(KEY_MELODIES).map(([name, melody]) => [name, [melody]]));
const fromBook = new Set<string>();
for (const [, book] of BOOKS)
  for (const [name, segments] of Object.entries(book)) {
    if (fromBook.has(name)) continue;
    fromBook.add(name);
    MELODIES[name] = [...(MELODIES[name] ?? []), ...segments];
  }
for (const [name, segments] of Object.entries(DRAFT_MELODIES))
  if (!MELODIES[name]?.length) MELODIES[name] = segments;

/** 人教版里谱例印出来却无法配成旋律示范的课：说明原因，页面不再写“还在整理中”。键为册，再为作品名（不带《》）。 */
const NO_MELODY_REASONS: Record<string, Record<string, string>> = {
  "ss-g3s2": {
    "大鸟笼": "教材第22页（PDF 26）以两条蓝色曲线示意鸟鸣，供听赏时画图谱。原图没有可以转写的音级、拍号、拍值或节奏谱。",
  },
  "ss-g1s2": {
    "老虎磨牙": "教材第34–35页（PDF 38–39）以拟声字、虎爪和大小红点提示散步、磨牙、潜行及扑击的声音。原页没有拍格、可确定的拍值或可转写的打击乐谱。",
    "快乐的啰嗦": "教材第52页（PDF 56）只用鞋子图和“左、右、踢”表示舞步次序，没有印弹拨合奏的音高、时值或节奏谱。",
  },
  "pep-g7s2": {
    "大海": "教材谱例是管弦乐总谱的开头，只有震音和固定音型，没有可以单独记出的主旋律，所以不提供旋律示范。请对照下方谱例，边听边找各声部的层次。",
    "四首海的间奏曲之四": "教材谱例是管弦乐总谱的开头，只有节奏型和织体，没有可以单独记出的主旋律，所以不提供旋律示范。请对照下方谱例，边听边找各声部的层次。",
  },
  "pep-g8s2": {
    "霓裳羽衣曲": "教材谱例是钢琴改编谱，以和弦块为主，没有可以单独记出的单线旋律，所以不提供旋律示范。请对照下方谱例，边听边感受音乐的速度变化。",
    "宛转蛾眉马前死": "教材这一页只印了歌词和背景介绍，没有印谱，所以不提供旋律示范。可以对照歌词，边听录音边感受歌曲表现的情绪。",
  },
  "pep-g3s1": {
    "滚核桃": "教材这一页印的是五种节奏型的学习图表，没有印这首打击乐合奏的谱，所以不提供旋律示范。可以边听边找图表里的节奏型。",
  },
  "ss-g8s1": {
    "深情": "教材这一页印的是印度音乐与西方钢琴的单音和旋律运动对比图例，没有印简谱音高与拍号，所以不提供旋律示范。可以结合下方图例，边听边感受西塔尔琴与小提琴的音色交流。",
  },
};
/** 没有旋律示范的原因（仅人教版的个别课）；其余课返回 undefined，沿用“还在整理中”的通用说明。 */
export function noMelodyReason(bookKey: string | undefined, name: string): string | undefined {
  const key = bookKey?.replace(/^wx-/, "");
  return key ? NO_MELODY_REASONS[key]?.[name.replace(/^《|》$/g, "")] : undefined;
}

/** The melodies for a work as printed in one book; falls back to the book-agnostic table. Tries each name in turn.
 *  Staff editions (wx-*) also get the textbook's clef and octave for voices that differ from the default placement. */
export function melodiesFor(bookKey: string | undefined, ...names: string[]): Melody[] {
  const found = findMelodies(bookKey, names);
  if (!bookKey?.startsWith("wx-") || !found.name) return found.melodies;
  const prefix = `${bookKey.slice(3)}|${found.name.replace(/^《|》$/g, "")}|`;
  return found.melodies.flatMap((melody, index) => {
    if (STAFF_OMIT.has(prefix + index)) return [];
    const key = STAFF_KEYS[prefix + index];
    const placed = STAFF_PLACEMENT[prefix + index];
    // The staff textbook prints this excerpt in another key (same jianpu, other pitches), or spells it with another signature.
    const keyed = !key ? melody : "key" in key ? { ...melody, key: key.key, tonic: key.key.replace(/^1=/, ""), tonicMidi: key.tonicMidi } : { ...melody, staffSignature: key.signature };
    return [placed ? { ...keyed, staff: placed } : keyed];
  });
}

/** Excerpts only the jianpu textbook prints (book|work|melody index): the staff edition leaves them out. */
const STAFF_OMIT = new Set(["g8s2|水调歌头·明月几时有|1"]);

function findMelodies(bookKey: string | undefined, names: string[]): { melodies: Melody[]; name?: string } {
  // 湘艺版、高中、花城版、苏少版各册只用本册自己录的旋律：同名歌在别的版本里印的谱不一定一样，不借用。
  if (bookKey?.startsWith("xy-") || bookKey?.startsWith("wx-xy-") || bookKey?.startsWith("hs-") || bookKey?.startsWith("hc-") || bookKey?.startsWith("ss-")) {
    const book = BOOK_MELODIES[bookKey] ?? {};
    for (const name of names) {
      // 名字本身以书名号开头的作品（《卡门》序曲），键去掉外层《》后正好是这个名字。
      if (book[name]?.length) return { melodies: book[name], name };
      const bare = name.replace(/^《|》$/g, "");
      if (book[bare]?.length) return { melodies: book[bare], name };
      if (bookKey.startsWith("ss-")) {
        const mapped = SS_MELODY_ALIASES[bookKey]?.[name] ?? SS_MELODY_ALIASES[bookKey]?.[bare];
        if (mapped) {
          const keys = Array.isArray(mapped) ? mapped : [mapped];
          const combined = keys.flatMap((k) => book[k] ?? []);
          if (combined.length) return { melodies: combined, name: keys[0] };
        }
        const stripped = bare.replace(/（(?:选段|片段|一)）$/, "");
        if (stripped !== bare && book[stripped]?.length) return { melodies: book[stripped], name: stripped };
      }
      // The graph's shared name can omit a comma printed in this book.
      const alias = Object.keys(book).find((title) => title.replace(/[,，]/g, "") === bare.replace(/[,，]/g, ""));
      if (alias) return { melodies: book[alias], name: alias };
    }
    return { melodies: [] };
  }
  if (bookKey?.startsWith("pep-") || bookKey?.startsWith("wx-pep-")) {
    const fallbackKey = bookKey.startsWith("wx-pep-") ? bookKey.slice(3) : bookKey;
    if (!PEP_REVIEWED_BOOKS.has(bookKey) && !PEP_REVIEWED_BOOKS.has(fallbackKey)) return { melodies: [] };
    // 人教版的键不带《》；曲库等处传进来的可能是带《》的作品名，两种都要能查到。
    for (const name of names) {
      const own = BOOK_MELODIES[bookKey]?.[name.replace(/^《|》$/g, "")];
      if (own?.length) return { melodies: own, name };
      const fallback = BOOK_MELODIES[fallbackKey]?.[name.replace(/^《|》$/g, "")];
      if (fallback?.length) return { melodies: fallback, name };
    }
    // 键名偶尔带《》或用全角括号（《c小调第五（命运）交响曲》），图谱里写的是半角 (命运)：去掉书名号、空格，括号不分全角半角再比一次。
    const loose = (title: string) => title.replace(/^《|》$/g, "").replace(/\s+/g, "").replace(/（/g, "(").replace(/）/g, ")");
    for (const name of names) {
      for (const key of [bookKey, fallbackKey]) {
        const book = BOOK_MELODIES[key] ?? {};
        const hit = Object.keys(book).find((title) => loose(title) === loose(name));
        if (hit && book[hit].length) return { melodies: book[hit], name: hit };
      }
    }
    // 组名下收录的作品（如《草原上的歌》里的《快乐的牧羊人》）按段落标题找；
    // 键名带括注（《伏尔塔瓦河（片段）》）或课名多出调名前缀（《c小调第五（命运）交响曲》）的也算同一首。
    for (const name of names) {
      const bare = name.replace(/^《|》$/g, "").replace(/\s+/g, "");
      for (const key of [bookKey, fallbackKey]) {
        const book = BOOK_MELODIES[key] ?? {};
        const parts = Object.values(book).flat().filter((melody) => melody.title?.replace(/（[^）]*）$/, "") === bare);
        if (parts.length) return { melodies: parts };
        const near = Object.keys(book).find((title) => title.replace(/（[^）]*）$/, "") === bare || (title.length >= 4 && bare.endsWith(title)));
        if (near) return { melodies: book[near], name: near };
      }
    }
    // 课上欣赏的作品印在别的册（一下《致春天》听三下的《春天来了》、二下的《春江花月夜》）：到其他已核对的人教册里找同名作品。
    const staff = bookKey.startsWith("wx-");
    for (const name of names) {
      const bare = name.replace(/^《|》$/g, "");
      // the staff edition prefers its own transcriptions, then the jianpu ones
      for (const key of [...PEP_REVIEWED_BOOKS].sort((a, b) => Number(b.startsWith("wx-") === staff) - Number(a.startsWith("wx-") === staff))) {
        const other = BOOK_MELODIES[key]?.[bare];
        if (other?.length) return { melodies: other, name };
      }
    }
    return { melodies: [] };
  }
  const fallbackKey = bookKey?.startsWith("wx-") ? bookKey.slice(3) : bookKey;
  for (const name of names) {
    const own = bookKey ? BOOK_MELODIES[bookKey]?.[name] : undefined;
    const fallback = fallbackKey ? BOOK_MELODIES[fallbackKey]?.[name] : undefined;
    const bookMelodies = own?.length ? own : fallback ?? [];
    const keyMelody = KEY_MELODIES[name];
    if (keyMelody && keyMelody.bookKey === fallbackKey) return { melodies: [keyMelody, ...bookMelodies], name };
    if (bookMelodies.length) return { melodies: bookMelodies, name };
  }
  for (const name of names) if (MELODIES[name]?.length) return { melodies: MELODIES[name] };
  return { melodies: [] };
}
