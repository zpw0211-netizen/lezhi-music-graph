"""DiffSinger singing for 芽谱 melodies, ONNX only. Voices: 绮萱 v2.7.0 (child, default) and Ria/狸安 v0.4 (male).

Usage: python scripts/vocal/synth.py <todo.json> <outdir> [--voice qixuan|ria] [key ...]   (todo.json from export.ts)
Writes <key>.wav and <key>.json ({offset, leadBeats, shift, voice}) per melody.

Pipeline: lyrics -> pinyin -> phonemes; duration model places consonants before each
note onset; the pitch curve is centred on the written notes. Natural 绮萱 uses the
voicebank pitch model and punctuation to shape phrases. The variance model adds
breathiness/voicing; acoustic model -> mel; PC-NSF-HiFiGAN -> waveform.
"""
import json
import math
import os
import re
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
import soundfile as sf
from pypinyin import Style, lazy_pinyin, load_phrases_dict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from paths import EN_DICT, RIA, VOCODER, VOCODER_2024, VOICEBANK, ZH_DICT  # noqa: E402

SR, HOP = 44100, 512
FPS = SR / HOP

# Common mis-readings in song lyrics (pypinyin defaults to the speech reading).
load_phrases_dict({
    "一个": [["yí"], ["gè"]], "长江": [["cháng"], ["jiāng"]], "地方": [["dì"], ["fāng"]],
    "悄悄地": [["qiāo"], ["qiāo"], ["de"]], "轻轻地": [["qīng"], ["qīng"], ["de"]],
    "慢慢地": [["màn"], ["màn"], ["de"]], "静静地": [["jìng"], ["jìng"], ["de"]],
    "朝霞": [["zhāo"], ["xiá"]], "朝阳": [["zhāo"], ["yáng"]], "还有": [["hái"], ["yǒu"]],
    "还是": [["hái"], ["shì"]], "还要": [["hái"], ["yào"]], "大地": [["dà"], ["dì"]],
    "什么": [["shén"], ["me"]], "哪里": [["nǎ"], ["lǐ"]], "似的": [["shì"], ["de"]],
    "唱着": [["chàng"], ["zhe"]], "看着": [["kàn"], ["zhe"]], "望着": [["wàng"], ["zhe"]],
    "着急": [["zháo"], ["jí"]], "睡着": [["shuì"], ["zháo"]], "重逢": [["chóng"], ["féng"]],
    "重新": [["chóng"], ["xīn"]], "银行": [["yín"], ["háng"]], "一行": [["yì"], ["háng"]],
    "调皮": [["tiáo"], ["pí"]], "曲调": [["qǔ"], ["diào"]], "歌曲": [["gē"], ["qǔ"]],
    "山歌": [["shān"], ["gē"]], "了解": [["liǎo"], ["jiě"]], "得到": [["dé"], ["dào"]],
    # T171 Sushao corpus: contextual readings in opera, classical verse and local lyrics.
    "行当": [["háng"], ["dāng"]], "县貆": [["xuán"], ["huán"]],
    "奔流长": [["bēn"], ["liú"], ["cháng"]], "朝看": [["zhāo"], ["kàn"]],
    # 2026-11-16 pronunciation audit of every published vocal
    "万里长": [["wàn"], ["lǐ"], ["cháng"]], "蜀道长": [["shǔ"], ["dào"], ["cháng"]], "遄行": [["chuán"], ["xíng"]],
    "长途": [["cháng"], ["tú"]], "长向": [["cháng"], ["xiàng"]], "长蓝": [["cháng"], ["lán"]], "江水长": [["jiāng"], ["shuǐ"], ["cháng"]],
    "细又长": [["xì"], ["yòu"], ["cháng"]], "清又长": [["qīng"], ["yòu"], ["cháng"]], "长又长": [["cháng"], ["yòu"], ["cháng"]],
    "线儿长": [["xiàn"], ["er"], ["cháng"]], "长路": [["cháng"], ["lù"]], "长刀": [["cháng"], ["dāo"]], "绳长": [["shéng"], ["cháng"]],
    "长竹竿": [["cháng"], ["zhú"], ["gān"]], "三尺长": [["sān"], ["chǐ"], ["cháng"]], "长海中": [["cháng"], ["hǎi"], ["zhōng"]],
    "沂水长": [["yí"], ["shuǐ"], ["cháng"]], "绿水长": [["lǜ"], ["shuǐ"], ["cháng"]], "长涧": [["cháng"], ["jiàn"]],
    "辫子长": [["biàn"], ["zi"], ["cháng"]], "辫子长长": [["biàn"], ["zi"], ["cháng"], ["cháng"]],"长梭镖": [["cháng"], ["suō"], ["biāo"]],
    "搏击着": [["bó"], ["jī"], ["zhe"]], "开着": [["kāi"], ["zhe"]], "迎着": [["yíng"], ["zhe"]], "寻找着": [["xún"], ["zhǎo"], ["zhe"]],
    "眨着": [["zhǎ"], ["zhe"]], "托着": [["tuō"], ["zhe"]], "牵着": [["qiān"], ["zhe"]], "拉着": [["lā"], ["zhe"]],
    "上了当": [["shàng"], ["le"], ["dàng"]], "都会": [["dōu"], ["huì"]], "落下": [["luò"], ["xià"]], "画中行": [["huà"], ["zhōng"], ["xíng"]],
    "可曾": [["kě"], ["céng"]], "朝雨": [["zhāo"], ["yǔ"]], "明朝": [["míng"], ["zhāo"]], "上朝霞": [["shàng"], ["zhāo"], ["xiá"]],
    "重享": [["chóng"], ["xiǎng"]], "重见": [["chóng"], ["jiàn"]], "千重": [["qiān"], ["chóng"]], "重重的": [["zhòng"], ["zhòng"], ["de"]],
    "乘凉": [["chéng"], ["liáng"]], "风调雨": [["fēng"], ["tiáo"], ["yǔ"]], "声咽": [["shēng"], ["yè"]],
    "薄于": [["bó"], ["yú"]], "终不还": [["zhōng"], ["bù"], ["huán"]], "报还": [["bào"], ["huán"]], "阿勒泰": [["ā"], ["lè"], ["tài"]],
    "扎成": [["zā"], ["chéng"]], "蔓儿": [["wàn"], ["er"]],
    # 2026-11-17 T119 follow-up
    "藏羚羊": [["zàng"], ["líng"], ["yáng"]], "藏家": [["zàng"], ["jiā"]], "剥开": [["bāo"], ["kāi"]], "听朝": [["tīng"], ["zhāo"]],
    # T127 Huacheng lyrics: phrase-specific readings, without changing the singing style.
    "乐声": [["yuè"], ["shēng"]], "不得了": [["bù"], ["dé"], ["liǎo"]],
    "自在地": [["zì"], ["zài"], ["de"]], "传送着": [["chuán"], ["sòng"], ["zhe"]],
    "嫩绿地刚发芽": [["nèn"], ["lǜ"], ["de"], ["gāng"], ["fā"], ["yá"]],
    "背着重重": [["bēi"], ["zhe"], ["zhòng"], ["zhòng"]], "重来": [["chóng"], ["lái"]],
    "弯又长": [["wān"], ["yòu"], ["cháng"]], "万年长": [["wàn"], ["nián"], ["cháng"]],
    "长万年长": [["cháng"], ["wàn"], ["nián"], ["cháng"]],
    "热烈地": [["rè"], ["liè"], ["de"]], "顽强地": [["wán"], ["qiáng"], ["de"]],
    "呜咽地": [["wū"], ["yè"], ["de"]], "月亮地": [["yuè"], ["liang"], ["de"]],
    "再还妈妈": [["zài"], ["huán"], ["mā"], ["ma"]], "情长": [["qíng"], ["cháng"]],
    "准确地": [["zhǔn"], ["què"], ["de"]], "打鱼的": [["dǎ"], ["yú"], ["de"]],
    "端的": [["duān"], ["dì"]], "万重": [["wàn"], ["chóng"]],
    "手榴弹": [["shǒu"], ["liú"], ["dàn"]],
    "都古": [["dū"], ["gǔ"]],
    "莲花儿落": [["lián"], ["huā"], ["er"], ["lào"]],
    "战还是降": [["zhàn"], ["hái"], ["shì"], ["xiáng"]],
    "洪洞县": [["hóng"], ["tóng"], ["xiàn"]],
    "把卜着": [["bǎ"], ["bǔ"], ["zhe"]],
})
# 地 after an adverb is the particle de (自由地飞翔), unless it starts 地方/地球…
ADVERB_DE = {"自由", "永远", "深深", "快乐", "满满", "多么", "愉快", "忧愁", "一样", "认真", "这样", "好好", "快活", "辛勤", "冰冷",
             "声声", "甜蜜", "尽情", "一步", "不停", "默默", "吞吞", "欢乐", "实实", "真心", "隆隆", "留恋", "如愿", "啦啦", "攒劲"}


def fix_readings(han, readings):
    """Context rules pypinyin's phrase table cannot express."""
    out = list(readings)
    for i, ch in enumerate(han):
        prev2, nxt = han[max(0, i - 2):i], han[i + 1:i + 2]
        if ch == "行" and han[i:i + 2] == "行当":
            out[i] = "hang"
        elif ch == "地" and nxt not in ("方", "球", "区", "图", "带", "域", "盘", "位", "上", "下", "里") and (
                prev2 in ADVERB_DE or (len(prev2) == 2 and prev2[0] == prev2[1])):
            out[i] = "de"
        elif ch == "似" and nxt != "的":
            out[i] = "si"
        elif ch == "弹" and han[max(0, i - 2):i + 1] == "手榴弹":
            out[i] = "dan"
        elif ch == "弹" and han[i - 1:i] not in ("子", "炮", "枪", "导", "炸"):
            out[i] = "tan"
        elif ch == "咳" and nxt != "嗽":
            out[i] = "hai"
        elif ch == "呱" and nxt != "坠":
            out[i] = "gua"
        elif ch == "乘" and han[i - 1:i] not in ("千", "万"):
            out[i] = "cheng"
        elif ch == "咱":
            out[i] = "zan"
    return out
SOLFEGE = {"do": "duo", "re": "lai", "mi": "mi", "fa": "fa", "sol": "suo", "so": "suo", "la": "la", "si": "xi", "ti": "xi"}

def session(path):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = os.cpu_count() or 4
    return ort.InferenceSession(str(path), opts, providers=["CPUExecutionProvider"])


def read_dsdict(path):
    """dsdict.yaml → ({grapheme: [phonemes]}, {symbol: is_vowel}); handles quoted and plain YAML keys."""
    entries, vowels, current, sym = {}, {}, None, None
    key = re.compile(r"^(-?\s*)'?(grapheme|symbol|type)'?:\s*'?([^']*?)'?\s*$")
    item = re.compile(r"^\s+-\s*'?([^']+?)'?\s*$")
    for line in open(path, encoding="utf-8"):
        m = key.match(line)
        if m:
            field, value = m.group(2), m.group(3)
            if field == "grapheme":
                current, sym = value, None
                entries[current] = []
            elif field == "symbol":
                sym, current = value, None
            elif sym:
                vowels[sym] = value == "vowel"
            continue
        m = item.match(line)
        if m and current is not None:
            entries[current].append(m.group(1))
    return entries, vowels


def phoneme_ids(path):
    """phonemes.json ({name: id}) or phonemes.txt (one name per line, id = line number)."""
    if str(path).endswith(".json"):
        return json.load(open(path, encoding="utf-8"))
    return {line.strip(): i for i, line in enumerate(open(path, encoding="utf-8")) if line.strip()}


class Voice:
    """One DiffSinger voicebank: dictionary, phoneme tables and ONNX sessions."""

    def __init__(self, name, root, acoustic, ac_ids, dur_ling, dur, dur_ids, var_ling, var, var_ids, vocoder, zh, english=None, lang=False,
                 mel_factor=1.0):
        root = str(root)
        j = lambda *p: os.path.join(root, *p)  # noqa: E731
        self.name = name
        self.dict, self.vowels = zh
        self.en = english
        self.lang = lang
        self.acoustic, self.ac_ids = session(j(acoustic)), phoneme_ids(j(ac_ids))
        self.dur_ling, self.dur, self.dur_ids = session(j(dur_ling)), session(j(dur)), phoneme_ids(j(dur_ids))
        self.var_ling, self.var, self.var_ids = session(j(var_ling)), session(j(var)), phoneme_ids(j(var_ids))
        self.var_names = [o.name[:-len("_pred")] for o in self.var.get_outputs()]  # breathiness, voicing (, tension)
        self.ac_inputs = {i.name for i in self.acoustic.get_inputs()}
        self.voc = session(vocoder)
        # Acoustic models emit natural-log mel; vocoders whose config names no mel_base (2024.02) expect log10.
        self.mel_factor = mel_factor


def qixuan():
    zh = json.load(open(ZH_DICT, encoding="utf-8"))
    vowels = {}
    for name in ("dsdict-zh.yaml", "dsdict-en.yaml"):
        vowels.update(_symbol_types(VOICEBANK / "dsdur" / name))
    en = json.load(open(EN_DICT, encoding="utf-8"))
    # Readings the dictionary gets wrong for these songs (heteronyms, missing compounds).
    en.update({"wind": ["en/w", "en/ih", "en/n", "en/d"]})
    return Voice("qixuan", VOICEBANK, "0101_qixuan_muon1_acoustic.qixuan.onnx", "0101_qixuan_muon1_acoustic.phonemes.json",
                 "dsdur/0102_qixuan_newdict_dur.qixuan.linguistic.onnx", "dsdur/0102_qixuan_newdict_dur.qixuan.dur.onnx",
                 "dsdur/0102_qixuan_newdict_dur.phonemes.json", "dsvariance/0102_qixuan_muon1_multivar.qixuan.linguistic.onnx",
                 "dsvariance/0102_qixuan_muon1_multivar.qixuan.variance.onnx", "dsvariance/0102_qixuan_muon1_multivar.phonemes.json",
                 VOCODER, (zh, vowels), english=en, lang=True)


def _symbol_types(path):
    """The symbols block at the top of 绮萱's 14–28 MB dictionaries, without parsing the entries."""
    vowels, sym = {}, None
    for line in open(path, encoding="utf-8"):
        if line.startswith("entries:"):
            break
        if line.startswith("- symbol:"):
            sym = line.split(":", 1)[1].strip()
        elif line.strip().startswith("type:") and sym:
            vowels[sym] = line.split(":", 1)[1].strip() == "vowel"
    return vowels


def ria():
    return Voice("ria", RIA, "ria-lynxnet.onnx", "ria-lynxnet.phonemes.txt", "dsdur/dur.linguistic.onnx", "dsdur/dur.dur.onnx",
                 "dsdur/dur.phonemes.txt", "dsvariance/vari.linguistic.onnx", "dsvariance/vari.variance.onnx", "dsvariance/vari.phonemes.txt",
                 VOCODER_2024, read_dsdict(RIA / "dsdur" / "dsdict-zh.yaml"), mel_factor=1 / math.log(10))


VOICES = {"qixuan": qixuan, "ria": ria}
V = None  # the voice in use, set by use()
_loaded = {}


def use(name):
    global V
    if name not in _loaded:
        _loaded[name] = VOICES[name]()
    V = _loaded[name]
    return V


HAN = re.compile(r"[一-鿿]")


def is_vowel(ph):
    return ph in ("SP", "AP") or V.vowels.get(ph, False)


LANG = {"en": 1, "ja": 2, "zh": 3}


def lang_of(ph):
    return LANG.get(ph.split("/", 1)[0], 0) if "/" in ph else 0


def english(notes):
    """English lyrics come one syllable per note ("pave ment"): rejoin fragments into dictionary words,
    then split each word's phonemes back over its notes (one vowel group per written syllable)."""
    frags = [(i, re.sub(r"[^A-Za-z']", "", n["lyric"].replace("ü", "v")).lower()) for i, n in enumerate(notes)
             if n["midi"] is not None and not n["slur"] and not n["tie"] and n["lyric"] and re.search(r"[A-Za-z]", n["lyric"])
             and re.sub(r"[^A-Za-z]", "", n["lyric"].replace("ü", "v")).lower() not in SOLFEGE]
    per_note = {}
    # Vocables written in pinyin (Yi ya lei mei…): when every Latin syllable of the song is pinyin, sing it as Chinese.
    if frags and all(f in V.dict for _, f in frags):
        return {i: [(f, V.dict[f])] for i, f in frags}
    if frags and V.en is None:
        raise ValueError(f"{V.name} has no English dictionary")
    # join fragments into the fewest dictionary words that cover them all ("me ga ther" is me + gather, not mega + ther)
    n = len(frags)
    best = [0] * (n + 1)
    choice = [0] * n
    for k in range(n - 1, -1, -1):
        best[k] = None
        for span in (3, 2, 1):
            if k + span <= n and best[k + span] is not None and "".join(f for _, f in frags[k:k + span]) in V.en:
                if best[k] is None or best[k + span] + 1 < best[k]:
                    best[k], choice[k] = best[k + span] + 1, span
    if n and best[0] is None:
        bad = next(f for k, (_, f) in enumerate(frags) if best[k] is None and (k + 1 == n or best[k + 1] is not None))
        raise ValueError(f"no phonemes for English {bad!r}")
    k = 0
    while k < n:
        span = choice[k]
        word = "".join(f for _, f in frags[k:k + span])
        part = frags[k:k + span]
        phs = V.en[word]
        # syllables: each vowel with the consonants before it; one consonant between vowels starts the
        # next syllable, a cluster leaves its first consonant behind as a coda
        vowels = [j for j, p in enumerate(phs) if V.vowels.get(p)]
        cuts = [0]
        for a, b in zip(vowels, vowels[1:]):
            gap = b - a - 1
            cuts.append(a + 1 if gap <= 1 else a + 2)
        cuts.append(len(phs))
        sylls = [phs[x:y] for x, y in zip(cuts, cuts[1:]) if y > x]
        # how many syllables each written fragment holds (vowel letter groups), adjusted to the real count
        want = [max(1, len(re.findall(r"[aeiouy]+", f.rstrip("e") or f))) for _, f in part]
        while sum(want) > len(sylls):
            want[want.index(max(want))] -= 1
        while sum(want) < len(sylls):
            want[want.index(min(want))] += 1
        pos = 0
        for (i, f), w in zip(part, want):
            group = [x for syl in sylls[pos:pos + w] for x in syl] if w else []
            pos += w
            per_note[i] = [(f, group)] if group else []
        k += span
    return per_note


def syllables(notes):
    """Attach a pinyin (or several, for 一音多字) to each sung note that starts a syllable.

    Readings come from the whole lyric at once so polyphones get their context."""
    chars, owner = [], []
    for i, n in enumerate(notes):
        if n["midi"] is None or n["slur"] or n["tie"] or not n["lyric"]:
            continue
        text = n["lyric"]
        low = re.sub(r"[^A-Za-z]", "", text).lower()
        if low in SOLFEGE:
            chars.append(("S", SOLFEGE[low]))
            owner.append(i)
            continue
        for ch in HAN.findall(text):
            chars.append(("H", ch))
            owner.append(i)
    han = "".join(c for kind, c in chars if kind == "H")
    readings = iter(fix_readings(han, lazy_pinyin(han, style=Style.NORMAL, errors="ignore", v_to_u=False, neutral_tone_with_five=False)))
    per_note = {}
    for (kind, c), i in zip(chars, owner):
        py = next(readings) if kind == "H" else c
        py = py.replace("ü", "v").replace("ue", "ve") if py.startswith(("l", "n")) and "ue" in py else py.replace("ü", "v")
        if py not in V.dict:
            py = {"lo": "luo", "yo": "you", "ng": "en", "n": "en", "m": "mu", "hm": "hen", "hng": "heng"}.get(py, py)
        if py not in V.dict:
            raise ValueError(f"no phonemes for {c!r} ({py})")
        per_note.setdefault(i, []).append((c, V.dict[py]))
    for i, entry in english(notes).items():
        if entry:
            per_note.setdefault(i, []).extend(entry)
    return per_note


def melisma_gaps(notes, per_note):
    """Lyric-less notes the score forgot to slur (飘_扬, 响_亮 in 歌唱祖国): at most two notes and 1.5 beats,
    straight after a sung note and straight before the next syllable. They are sung on the vowel, not left silent."""
    def blank(k):
        n = notes[k]
        return n["midi"] is not None and n["d"] < 8 and not n["slur"] and not n["tie"] and k not in per_note
    out, i = set(), 1
    while i < len(notes):
        p = notes[i - 1]
        if blank(i) and p["midi"] is not None and p["d"] < 8 and (i - 1 in per_note or p["slur"] or p["tie"] or i - 1 in out):
            j = i
            while j < len(notes) and blank(j):
                j += 1
            if j < len(notes) and j in per_note and j - i <= 2 and sum(n["b"] for n in notes[i:j]) <= 1.5 + 1e-6:
                out.update(range(i, j))
            i = j
        else:
            i += 1
    return out


def plan(mel, shift):
    """Notes -> timed phoneme words. Returns tokens, word grouping and per-frame note pitch."""
    beat = 60.0 / mel["bpm"]
    notes = mel["notes"]
    per_note = syllables(notes)
    # Sung events: each syllable (a note may hold several characters) with start/end seconds.
    events = []  # (start, end, midi, phonemes) ; melisma/tie notes extend the previous event
    characters = []  # None for a melisma resumed after a rest
    pitch_notes = []  # (start, end, midi) for the pitch curve, every sounding note
    t = 0.0
    first = None
    voiced = False  # the last pitched note was sung (rests in between don't reset it)
    bridge = melisma_gaps(notes, per_note)
    for i, n in enumerate(notes):
        dur = n["b"] * beat
        sung = n["midi"] is not None and n["d"] < 8
        if sung:
            midi = n["midi"] + shift
            if n["tie"] and pitch_notes and abs(pitch_notes[-1][1] - t) < 1e-6:
                s, _, m = pitch_notes[-1]
                pitch_notes[-1] = (s, t + dur, m)
            else:
                pitch_notes.append((t, t + dur, midi))
            if i in per_note:
                sylls = per_note[i]
                k = len(sylls)
                # 一音多字: split evenly; a trailing 儿 only takes a third.
                weights = [1.0] * k
                if k > 1 and sylls[-1][0] == "儿":
                    weights[-1] = 0.5
                total = sum(weights)
                s = t
                for (c, phs), w in zip(sylls, weights):
                    e = s + dur * w / total
                    events.append([s, e, midi, phs])
                    characters.append(c)
                    s = e
                if first is None:
                    first = t
                voiced = True
            elif (n["slur"] or n["tie"] or i in bridge) and events and abs(events[-1][1] - t) < 1e-6:
                events[-1][1] = t + dur  # melisma / tie; unslurred notes without lyrics are instrumental (intro, interlude)
            elif (n["slur"] or n["tie"]) and voiced and events and t - events[-1][1] <= 2 * beat + 1e-6:
                # a melisma resumed after a breath (slur across a rest): carry on with the syllable's vowel
                phs = events[-1][3]
                events.append([t, t + dur, midi, phs[next((j for j, p in enumerate(phs) if is_vowel(p)), 0):]])
                characters.append(None)
            else:
                voiced = False
        t += dur
    if first is None:
        raise ValueError("nothing to sing")
    return events, characters, pitch_notes, first, beat


def frames(sec):
    return int(round(sec * FPS))



PITCH = None


def punctuation_ends(text, characters):
    """Validate the whole Han sequence before assigning a breath after a syllable."""
    han_events = [i for i, c in enumerate(characters) if c and HAN.fullmatch(c)]
    if not han_events:
        return None
    sung = "".join(characters[i] for i in han_events)
    supplied = "".join(HAN.findall(text))
    if sung != supplied:
        first = next((i for i, (a, b) in enumerate(zip(sung, supplied)) if a != b), min(len(sung), len(supplied)))
        raise ValueError(f"第 {first + 1} 字不匹配（旋律 {sung[first:first+1]!r}，标点稿 {supplied[first:first+1]!r}；"
                         f"旋律 {len(sung)} 字，标点稿 {len(supplied)} 字）")
    ends = {}
    seen = 0
    for ch in text:
        if HAN.fullmatch(ch):
            seen += 1
        elif seen and ch in "，、；：。！？":
            k = han_events[seen - 1]
            while k + 1 < len(characters) and characters[k + 1] is None:
                k += 1
            seconds = 0.4 if ch in "。！？" else 0.28
            ends[k] = max(ends.get(k, 0), seconds)
    return ends


def natural_pitch(pn, toks, langs, pd, tt, t0, base):
    """Infer expressive pitch, then centre each note on its written MIDI pitch."""
    global PITCH
    if PITCH is None:
        j = lambda p: os.path.join(str(VOICEBANK), "dspitch", p)  # noqa: E731
        PITCH = (session(j("0102_qixuan_muon1_pitch.qixuan.linguistic.onnx")), session(j("0102_qixuan_muon1_pitch.qixuan.pitch.onnx")),
                 phoneme_ids(j("0102_qixuan_muon1_pitch.phonemes.json")))
    pl, pp, pids = PITCH
    n_frames = len(tt)
    expressiveness = float(os.environ.get("EXPR", "1.0"))
    penc, _ = pl.run(None, {"tokens": np.array([[pids[p] for p in toks]], np.int64), **langs, "ph_dur": pd})
    nm, nr, nd, cur = [], [], [], 0
    for s, e, m in pn:
        # The exported notes may extend into an instrumental coda past the audio window.
        a = min(n_frames, max(0, frames(s - t0)))
        b = min(n_frames, frames(e - t0))
        if a > cur:
            nm.append(m)
            nr.append(True)
            nd.append(a - cur)
            cur = a
        if b > cur:
            nm.append(m)
            nr.append(False)
            nd.append(b - cur)
            cur = b
    if cur < n_frames:
        nm.append(pn[-1][2])
        nr.append(True)
        nd.append(n_frames - cur)
    assert sum(nd) == n_frames, (sum(nd), n_frames)
    pred = pp.run(None, {"encoder_out": penc, "ph_dur": pd, "note_midi": np.array([nm], np.float32), "note_rest": np.array([nr], bool),
                         "note_dur": np.array([nd], np.int64), "pitch": base[None].astype(np.float32),
                         "expr": np.full((1, n_frames), expressiveness, np.float32), "retake": np.ones((1, n_frames), bool),
                         "steps": np.array(10, np.int64)})[0][0].astype(np.float64)
    # Keep the model's shape (scoops, releases) but hold every note on its written pitch:
    # deviations are measured from the model's own level for that note and clamped, wide only at the attack.
    tune = float(os.environ.get("TUNE", "0.08"))
    f = base.copy()
    for s, e, m in pn:
        a, b = max(0, frames(s - t0)), min(n_frames, frames(e - t0))
        if b - a < 2:
            continue
        seg = pred[a:b]
        core = seg[(b - a) // 4: max((b - a) // 4 + 1, (b - a) - (b - a) // 8)]
        dev = seg - np.median(core)
        lim = np.full(b - a, tune)
        att = max(1, min(frames(0.07), int(0.25 * (b - a))))
        lim[:att] = np.linspace(0.6, tune, att)
        rel = min(frames(0.03), (b - a) // 6)
        if rel:
            lim[-rel:] = np.maximum(lim[-rel:], np.linspace(tune, 0.4, rel))
        f[a:b] = m + np.clip(dev, -lim, lim)
    f = np.convolve(np.pad(f, 1, mode="edge"), np.ones(3) / 3, mode="same")[1:-1]
    # long notes the model left flat get a gentle, slightly irregular vibrato
    for s, e, m in pn:
        if e - s < 0.75:
            continue
        sel = (tt >= s + 0.28) & (tt < e - 0.06)
        if not sel.any() or np.std(f[sel] - m) > 0.15:
            continue
        x = tt[sel] - (s + 0.28)
        rate = 5.3 + 0.4 * np.sin(2 * math.pi * 0.7 * x)
        f[sel] += float(os.environ.get("VIB", "0.24")) * np.minimum(1.0, x / 0.35) * np.sin(2 * math.pi * np.cumsum(rate) / FPS)
    return f


SONORANT = {"y", "w", "m", "n", "l", "r", "ng", "v"}


def keep_voiced(preds, toks, ph_dur):
    """The variance model often lets voicing die out over a vowel's last notes before the next consonant
    (悠~ 着: the ~ went silent). Hold each vowel's voicing near its own steady level up to a short release."""
    if "voicing" not in V.var_names:
        return
    v = preds[V.var_names.index("voicing")][0]
    rel = max(2, frames(0.03))
    spans, a = [], 0
    toks, ph_dur = list(toks), [int(d) for d in ph_dur]
    for i, (p, d) in enumerate(zip(toks, ph_dur)):
        b = a + d
        if p not in ("SP", "AP") and is_vowel(p) and b - a > rel + 4:
            # before a voiced glide/nasal (好~一, 啊~呀) the voice carries straight on: no release, and the glide is held too
            nxt = toks[i + 1].split("/", 1)[-1] if i + 1 < len(toks) else ""
            glide = ph_dur[i + 1] if nxt in SONORANT else 0
            spans.append((a, b, glide))
        a = b
    if not spans:
        return
    # a vowel that starts weak (儿, a low 啊) or dips where a melisma changes note is held up to the song's own level
    song = float(np.median(np.concatenate([v[a:b] for a, b, _ in spans])))
    for a, b, glide in spans:
        ref = max(float(np.median(v[a:a + max(3, (b - a) // 3)])), song - 4.0)
        short = b - a < frames(0.16)
        # a short vowel (爱 in 爱听, 拉 after a leap) held only near its own level comes out as an unpitched breath
        floor = max(ref, song) - 2.0 if short else ref - 6.0
        end = b if glide else b - (max(1, rel // 2) if short else rel)
        v[a:end] = np.maximum(v[a:end], floor)
        if glide:
            v[b:b + glide] = np.maximum(v[b:b + glide], ref - 10.0)


def phrase_gain(preds, events, breaths, first, beat, meter, tt, t0):
    """Shape the variance model's breathiness and the waveform's gain."""
    starts = [first] + [events[k + 1][0] for k, _ in breaths]
    ends = [b for _, b in breaths] + [events[-1][1]]
    gain = np.ones(len(tt))
    breathiness = float(os.environ.get("BREATH", "10" if V.name == "qixuan" else "3"))
    accent = float(os.environ.get("ACCENT", "0.18" if V.name == "qixuan" else "0.08"))
    bi = V.var_names.index("breathiness") if "breathiness" in V.var_names else None
    for s, e in zip(starts, ends):
        a, b = max(0, frames(s - t0)), min(len(tt), frames(e - t0))
        if b - a < 4:
            continue
        x = np.linspace(0, 1, b - a)
        if bi is not None:
            preds[bi][0, a:b] += breathiness * np.clip((x - 0.55) / 0.45, 0, 1) ** 1.5
        gain[a:b] = 0.8 + 0.25 * np.sin(np.pi * np.clip(x * 1.15, 0, 1)) - 0.15 * np.clip((x - 0.8) / 0.2, 0, 1)
    mm = re.match(r"(\d+)/(\d+)", str(meter))
    bar = (int(mm[1]) * 4 / int(mm[2]) if mm else 4) * beat
    for i in range(int((events[-1][1] - first) / bar) + 1):
        start = first + i * bar
        sel = (tt >= start) & (tt < start + 0.25)
        gain[sel] *= 1 + accent * np.exp(-(tt[sel] - start) / 0.09)
    return gain


def build(mel, shift, punctuation=None, borrowed=None, pitch_only=False):
    natural = os.environ.get("VOCAL_STYLE") != "plain"
    events, characters, pitch_notes, first, beat = plan(mel, shift)
    mismatch = False
    allowed = None
    if natural and punctuation is not None:
        try:
            allowed = punctuation_ends(punctuation, characters)
        except ValueError as exc:
            mismatch = True
            print("WARN punctuation", mel["key"], str(exc), "— using unpunctuated breaths", flush=True)
    if allowed is not None:
        for k, limit in allowed.items():
            s, e, _, _ = events[k]
            if k + 1 < len(events) and events[k + 1][0] - e < 0.15:
                # Borrow the breath from the syllable's last written note only, never more than a third of it:
                # cutting by the whole syllable's length swallowed short melisma tails (e.g. the falling step at
                # the end of a phrase), so the tune lost a note and sounded off.
                last = next((ps for ps, pe, _ in reversed(pitch_notes) if abs(pe - e) < 1e-6 and ps < e), s)
                cut = min(limit, 0.35 * (e - s), 0.35 * (e - max(s, last)))
                if cut >= 0.06:
                    events[k][1] -= cut
    breaths = []
    lead = 0.5  # seconds kept before the first sung note (silence, then a breath)
    t0 = first - lead
    end = events[-1][1] + 0.5
    # Phoneme sequence. Each event: consonants (before onset) + vowel(s) (from onset).
    # Gaps between events become SP, or AP (breath) just before an onset after a pause.
    ph, ph_midi, onset_idx = [], [], []  # onset_idx: index of the vowel that starts at each event
    bounds = []  # (phoneme index range of word, word start sec, word end sec)
    cursor = t0
    words = []  # list of (phonemes, midis, start, end) where start is the vowel onset
    # leading silence word
    words.append((["SP"], [events[0][2]], t0, events[0][0] - 0.3))
    words.append((["AP"], [events[0][2]], events[0][0] - 0.3, events[0][0]))
    for k, (s, e, midi, phs) in enumerate(events):
        # onset consonants go before the note; the vowel and any coda (English) are sung from the onset
        # a syllable with no vowel (嗯 = syllabic n in Ria's dictionary) is sung whole from the onset
        lead_n = next((j for j, p in enumerate(phs) if is_vowel(p)), 0)
        cons = phs[:lead_n]
        vows = phs[lead_n:]
        if cons:
            # consonants live at the end of the previous word
            pw = words[-1]
            words[-1] = (pw[0] + cons, pw[1] + [midi] * len(cons), pw[2], pw[3])
        nxt = events[k + 1][0] if k + 1 < len(events) else end
        words.append((vows, [midi] * len(vows), s, e))
        gap = nxt - e
        if gap > 0.02:
            breath = gap > 0.25 if allowed is None else k in allowed and gap > 0.15
            if k + 1 < len(events) and breath:
                sp = gap - (min(0.5, gap * 0.85) if allowed is not None else min(0.4, gap * 0.5))
                breaths.append((k, e))
                words.append((["SP"], [midi], e, e + sp))
                words.append((["AP"], [midi], e + sp, nxt))
            else:
                words.append((["SP"], [midi], e, nxt))
        else:
            # snap tiny gaps
            words[-1] = (words[-1][0], words[-1][1], s, nxt)
    # frame boundaries for words
    toks, mids, word_div, word_dur = [], [], [], []
    edges = [frames(w[2] - t0) for w in words] + [frames(end - t0)]
    for w, a, b in zip(words, edges[:-1], edges[1:]):
        toks += w[0]
        mids += w[1]
        word_div.append(len(w[0]))
        word_dur.append(max(1, b - a))
    n_frames = sum(word_dur)
    # duration model
    ids = np.array([[V.dur_ids[p] for p in toks]], dtype=np.int64)
    langs = {"languages": np.array([[lang_of(p) for p in toks]], dtype=np.int64)} if V.lang else {}
    enc, mask = V.dur_ling.run(None, {"tokens": ids, **langs, "word_div": np.array([word_div], np.int64), "word_dur": np.array([word_dur], np.int64)})
    pred = V.dur.run(None, {"encoder_out": enc, "x_masks": mask, "ph_midi": np.array([mids], np.int64)})[0][0]
    # fit predicted phoneme durations into each word: vowel(s) first, consonants at the tail
    ph_dur = []
    p = 0
    for wi, (k, wd) in enumerate(zip(word_div, word_dur)):
        seg = list(pred[p:p + k])
        names = toks[p:p + k]
        # the word's nucleus: its vowels, or its first phoneme when the syllable has none (嗯)
        vidx = [j for j, x in enumerate(names) if is_vowel(x)] or [0]
        cons_idx = [j for j in range(k) if j not in vidx]
        out = [0] * k
        if cons_idx:
            want = [max(1.0, seg[j]) for j in cons_idx]
            # the next syllable's consonants sit in the last note of this word: at most 45% of the word and half of
            # that note, so a short melisma note at the end (悠~ 着) is still sung, not eaten by the 着's zh
            w_start, w_end = words[wi][2], words[wi + 1][2] if wi + 1 < len(words) else end
            last = max([w_start] + [pn[0] for pn in pitch_notes if w_start < pn[0] < w_end])
            # a short last note (up to ~0.3 s, e.g. 哈~ 呀, 有~ 一) keeps more of itself: the y/t ate half of it and it read as off-key
            tail = w_end - last
            cap = max(len(cons_idx), min(int(wd * 0.45), int(frames(tail) * (0.3 if tail < 0.32 else 0.5))))
            scale = min(1.0, cap / sum(want))
            for j, w in zip(cons_idx, want):
                out[j] = max(1, int(round(w * scale)))
        rest = wd - sum(out)
        if rest < len(vidx):  # word too short: shrink consonants
            for j in cons_idx:
                while rest < len(vidx) and out[j] > 1:
                    out[j] -= 1
                    rest += 1
        vw = [max(0.5, seg[j]) for j in vidx]
        acc = 0
        for n, (j, w) in enumerate(zip(vidx, vw)):
            share = rest - acc if n == len(vidx) - 1 else max(1, int(round(rest * w / sum(vw))))
            out[j] = share
            acc += share
        ph_dur += out
        p += k
    assert sum(ph_dur) == n_frames, (sum(ph_dur), n_frames)
    # pitch curve (midi per frame)
    f = np.zeros(n_frames, dtype=np.float64)
    tt = t0 + np.arange(n_frames) / FPS
    idx = 0
    pn = pitch_notes
    for i in range(n_frames):
        while idx + 1 < len(pn) and tt[i] >= pn[idx + 1][0]:
            idx += 1
        f[i] = pn[idx][2] if tt[i] >= pn[0][0] else pn[0][2]
    # glides: smoothstep around each change of pitch, 30 ms before to 50 ms after the onset
    base = f.copy()
    for a, b in zip(pn[:-1], pn[1:]):
        if a[2] == b[2]:
            continue
        ga, gb = b[0] - 0.035, b[0] + 0.05
        sel = (tt >= ga) & (tt < gb)
        x = (tt[sel] - ga) / (gb - ga)
        f[sel] = a[2] + (b[2] - a[2]) * (x * x * (3 - 2 * x))
    # vibrato on notes longer than 0.6 s
    for s, e, m in pn:
        if e - s < 0.6:
            continue
        sel = (tt >= s + 0.3) & (tt < e - 0.05)
        x = tt[sel] - (s + 0.3)
        fade = np.minimum(1.0, x / 0.4)
        f[sel] += 0.22 * fade * np.sin(2 * math.pi * 5.4 * x)
    pd = np.array([ph_dur], dtype=np.int64)
    if natural and V.name == "qixuan":
        f = natural_pitch(pn, toks, langs, pd, tt, t0, base)
        if pitch_only:
            return tt, f
    elif natural and borrowed is not None:
        # Ria has no pitch model: borrow 绮萱's expressive deviations (sung an octave up), shifted onto the written notes
        bt, bf = borrowed
        f = np.interp(tt, bt, bf)
    f0 = 440.0 * 2 ** ((f - 69) / 12)
    # variance (breathiness, voicing, and tension where the voice has it)
    vids = np.array([[V.var_ids[p] for p in toks]], dtype=np.int64)
    venc, _ = V.var_ling.run(None, {"tokens": vids, **langs, "ph_dur": pd})
    zeros = np.zeros((1, n_frames), np.float32)
    preds = V.var.run(None, {"encoder_out": venc, "ph_dur": pd, "pitch": f[None].astype(np.float32), **{n: zeros for n in V.var_names},
                             "retake": np.ones((1, n_frames, len(V.var_names)), bool), "steps": np.array(10, np.int64)})
    keep_voiced(preds, toks, ph_dur)
    gain = phrase_gain(preds, events, breaths, first, beat, mel.get("meter", "4/4"), tt, t0) if natural else None
    aids = np.array([[V.ac_ids[p] for p in toks]], dtype=np.int64)
    feed = {"tokens": aids, **langs, "durations": pd, "f0": f0[None].astype(np.float32),
            **{n: p.astype(np.float32) for n, p in zip(V.var_names, preds)},
            "gender": zeros, "velocity": np.ones((1, n_frames), np.float32),
            "depth": np.array(0.6, np.float32), "steps": np.array(20, np.int64)}
    mel_ = V.acoustic.run(None, {k: v for k, v in feed.items() if k in V.ac_inputs})[0]
    wav = V.voc.run(None, {"mel": (mel_ * V.mel_factor).astype(np.float32), "f0": f0[None].astype(np.float32)})[0][0]
    if gain is not None:
        wav = wav * np.interp(np.arange(len(wav)) / SR * FPS, np.arange(n_frames), gain)
    if f0_out := os.environ.get("F0_OUT"):
        np.save(f0_out, np.stack([tt, f, base]))
    lead_beats = round(first / beat, 6)  # beats before the first syllable; instrumental intros are not sung
    # Label resumed melismas with the syllable that began them, not "~".
    labels = []
    for ch in characters:
        labels.append(ch if ch is not None else labels[-1])
    breath_log = [(labels[k], round(e - t0, 3)) for k, e in breaths]
    return wav, lead, lead_beats, breath_log, mismatch


def main():
    args = sys.argv[1:]
    voice = "qixuan"
    if "--voice" in args:
        i = args.index("--voice")
        voice = args[i + 1]
        del args[i:i + 2]
    todo = json.load(open(args[0], encoding="utf-8"))
    out = args[1]
    only = set(args[2:])
    os.makedirs(out, exist_ok=True)
    punctuation, override, by_words = None, None, {}
    mismatches = []
    for mel in todo:
        if only and mel["key"] not in only:
            continue
        sung = [n["midi"] for n in mel["notes"] if n["midi"] is not None and n["d"] < 8]
        if not sung:
            print("skip (no sung notes)", mel["key"], mel["name"], flush=True)
            continue
        med = float(np.median(sung))
        singer = mel.get("voice") or voice  # export.ts parts sets it per choral part
        use(singer)
        # Written pitch (unison with the piano), except men's-range tunes the child voice cannot reach
        # (median below F#3, e.g. 渔阳鼙鼓动地来, 丑末寅初): 绮萱 sings those an octave up, same notes.
        # Ria (male, A2–G#4) sings parts written in the treble range an octave down, as men double a children's
        # lower part, so women's and men's voices are told apart.
        # Parts marked 男 are written at men's pitch already: they only drop an octave if they go above Ria's range.
        # A quarter of the notes below G3 also goes up: 绮萱 barely sounds there (童年's E3 and C#3 came out silent).
        if singer == "qixuan":
            shift = 12 if med < 54 or np.mean(np.array(sung) < 55) > 0.25 else 0
        elif "男" in mel.get("label", ""):
            shift = -12 if max(sung) > 69 else 0
        else:
            shift = -12 if med > 64 else 0
        try:
            text = None
            if os.environ.get("VOCAL_STYLE") != "plain":
                if punctuation is None:
                    override_file = os.environ.get("PUNCT")
                    override = Path(override_file).read_text(encoding="utf-8-sig") if override_file else None
                    punctuation_file = Path(__file__).with_name("punct.json")
                    punctuation = json.loads(punctuation_file.read_text(encoding="utf-8")) if punctuation_file.exists() else {}
                    # a part that sings the same words as another entry (e.g. a low part borrowing the tune's lyrics)
                    # reuses that entry's punctuation
                    by_words = {"".join(HAN.findall(v)): v for v in punctuation.values()}
                words = "".join(HAN.findall("".join(n.get("lyric") or "" for n in mel["notes"])))
                text = override if override is not None else punctuation.get(mel["key"]) or by_words.get(words)
            borrowed = None
            if singer == "ria" and os.environ.get("VOCAL_STYLE") != "plain":
                use("qixuan")
                bt, bf = build(mel, shift + 12, text, pitch_only=True)
                use("ria")
                borrowed = (bt, bf - 12)
            wav, offset, lead_beats, breaths, mismatch = build(mel, shift, text, borrowed)
        except Exception as exc:  # noqa: BLE001
            print("FAIL", mel["key"], mel["book"], mel["name"], repr(exc), flush=True)
            continue
        if mismatch:
            mismatches.append(mel["key"])
        print("breaths after:", " ".join(f"{ch}@{sec:.3f}s" for ch, sec in breaths) or "—", flush=True)
        peak = float(np.max(np.abs(wav))) or 1.0
        wav = wav / peak * 0.89
        sf.write(os.path.join(out, mel["key"] + ".wav"), wav, SR)
        json.dump({"offset": round(offset, 4), "leadBeats": lead_beats, "shift": shift, "voice": singer}, open(os.path.join(out, mel["key"] + ".json"), "w"))
        print("ok", mel["key"], mel["book"], mel["name"], mel.get("label", ""), singer, f"{len(wav)/SR:.1f}s", "shift", shift, flush=True)

    print("punctuation mismatches:", ", ".join(mismatches) or "—", flush=True)


if __name__ == "__main__":
    main()
