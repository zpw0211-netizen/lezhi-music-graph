"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CONDUCTING_PATTERNS,
  CURWEN_SIGNS,
  conductingPathD,
  inferConductingMeter,
  sampleConductingPosition,
  type ConductingMeter,
  type CurwenSign,
} from "../../lib/lesson/conducting";
import { getPianoAudioContext, loadPianoSampler, playPianoSample, type PianoSampler } from "../../lib/lesson/piano-sampler";

const METER_LIST: ConductingMeter[] = ["2/4", "3/4", "4/4", "6/8"];

/** 对照人音版/人教版中小学音乐教材重绘的标准柯尔文手势矢量图（统一 112 × 88 视口，手腕与五指方向一目了然）。 */
function CurwenHandSvg({ id, color }: { id: string; color: string }) {
  const fill = color;
  switch (id) {
    case "do":
    case "do2":
      // 握拳：左侧手腕水平伸入，圆润实拳（四指内卷 + 大拇指收贴拳面）
      return (
        <svg viewBox="0 0 112 88" aria-hidden="true">
          {/* 手腕 */}
          <path d="M8 38 H32 V58 H8" fill={fill} fillOpacity="0.14" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* 拳头主体 */}
          <path
            d="M32 36 C32 25, 44 22, 58 22 C74 22, 86 28, 86 43 C86 58, 76 64, 58 64 C44 64, 34 62, 32 56 Z"
            fill={fill}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* 卷曲四指指节线 */}
          <path d="M68 25 C75 30, 76 42, 71 52 M56 24 C63 30, 64 42, 59 51 M45 26 C51 31, 52 41, 48 49" fill="none" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
          {/* 大拇指收压在下方/前侧 */}
          <path d="M36 47 C46 45, 60 46, 67 52 C68 57, 61 61, 48 60" fill={fill} fillOpacity="0.22" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* 高音 do 上方高音点 */}
          {id === "do2" && <circle cx="59" cy="11" r="4" fill={color} />}
        </svg>
      );
    case "re":
      // 斜掌向上 45°：五指并拢伸直斜指右上方，掌心斜向下
      return (
        <svg viewBox="0 0 112 88" aria-hidden="true">
          {/* 手腕从左下进入 */}
          <path d="M10 66 L32 54 L41 68 L18 80" fill={fill} fillOpacity="0.14" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* 并拢斜掌 */}
          <path
            d="M31 54 L76 22 C82 18, 88 21, 88 25 C88 29, 85 33, 79 37 L42 66 Z"
            fill={fill}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* 并拢手指侧面轮廓线 */}
          <path d="M56 44 L83 25 M62 49 L84 33" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" opacity="0.75" />
          {/* 向上 45° 方向提示箭头 */}
          <path d="M72 13 L92 11 L89 29" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.6" />
        </svg>
      );
    case "mi":
      // 平掌水平向下：手腕与五指完全水平伸平，掌心朝下
      return (
        <svg viewBox="0 0 112 88" aria-hidden="true">
          {/* 水平手腕 */}
          <path d="M8 38 H32 V52 H8" fill={fill} fillOpacity="0.14" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* 水平平掌（掌背在上、掌心朝下） */}
          <path
            d="M32 37 H88 C95 37, 98 40, 98 44 C98 48, 94 51, 86 51 H52 C44 51, 38 53, 32 52 Z"
            fill={fill}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* 手指侧缝与内收拇指 */}
          <path d="M62 44 H94 M38 51 C44 55, 55 55, 62 51" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" opacity="0.8" />
          {/* 水平基准虚线 */}
          <path d="M22 65 H96" fill="none" stroke={color} strokeWidth="1.8" strokeDasharray="4 4" strokeLinecap="round" opacity="0.5" />
        </svg>
      );
    case "fa":
      // 握拳 + 大拇指垂直向下指（表现向 mi 解决的下行倾向）
      return (
        <svg viewBox="0 0 112 88" aria-hidden="true">
          {/* 手腕 */}
          <path d="M8 28 H32 V48 H8" fill={fill} fillOpacity="0.14" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* 上方四指握拳 */}
          <path
            d="M32 25 C34 18, 45 16, 62 16 C75 16, 84 22, 84 34 C84 44, 76 49, 64 49 H32 Z"
            fill={fill}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* 握拳四指指节 */}
          <path d="M62 19 C69 22, 70 30, 66 38 M52 19 C58 22, 59 30, 56 38 M74 22 C79 25, 80 32, 77 39" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
          {/* 前侧大拇指垂直向下伸出 */}
          <path
            d="M44 46 V72 C44 77, 50 79, 54 76 C57 74, 57 69, 57 62 V48"
            fill={fill}
            fillOpacity="0.24"
            stroke={color}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* 向下箭头提示 */}
          <path d="M72 56 V75 M66 69 L72 76 L78 69" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.65" />
        </svg>
      );
    case "sol":
      // 标准 sol：五指并拢「水平侧立」伸出，大拇指在上、小指在下、掌心面向自己
      return (
        <svg viewBox="0 0 112 88" aria-hidden="true">
          {/* 水平手腕 */}
          <path d="M6 39 H28 V61 H6" fill={fill} fillOpacity="0.14" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* 水平侧立手掌（掌心朝向观察者/自己，拇指贴于上方边缘） */}
          <path
            d="M28 38 C34 31, 44 26, 58 25 C64 25, 67 28, 65 32 L54 35 H91 C96 35, 99 38, 99 41 C99 44, 96 46, 93 46 C97 46, 100 49, 100 52 C100 55, 97 57, 92 57 C95 57, 97 60, 97 62 C97 65, 93 67, 86 67 H46 C37 67, 31 65, 28 60 Z"
            fill={fill}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* 水平四指分隔线 + 掌心纹（表明掌心朝内） */}
          <path d="M60 44 H93 M60 52 H93 M60 59 H89" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" opacity="0.82" />
          <path d="M40 42 C46 48, 46 56, 42 61" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" opacity="0.6" />
        </svg>
      );
    case "la":
      // 手腕高拱、五指自然放松向下垂落（经典垂柳/小伞手型）
      return (
        <svg viewBox="0 0 112 88" aria-hidden="true">
          {/* 略抬起的左前臂 */}
          <path d="M8 46 L28 32 L35 45 L14 58" fill={fill} fillOpacity="0.14" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* 拱起手腕 + 自然下垂的掌指 */}
          <path
            d="M27 32 C38 19, 58 18, 70 29 C80 39, 85 55, 83 68 C82 74, 76 76, 73 71 C70 66, 68 56, 64 50 C63 59, 63 68, 60 73 C57 77, 52 75, 51 69 C50 61, 49 52, 46 47 C43 52, 41 60, 38 64 C35 67, 31 64, 31 58 C31 51, 33 46, 35 44 Z"
            fill={fill}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* 下垂柔弧暗示 */}
          <path d="M58 34 C66 43, 70 54, 71 65" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="round" opacity="0.7" />
        </svg>
      );
    default:
      // si：四指握拳、食指斜向右上方伸直指向高音 do'
      return (
        <svg viewBox="0 0 112 88" aria-hidden="true">
          {/* 手腕从左下进入 */}
          <path d="M8 58 L30 50 L36 66 L14 74" fill={fill} fillOpacity="0.14" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* 握拳掌体 + 斜指右上方的食指 */}
          <path
            d="M30 49 C34 42, 44 39, 52 40 L82 14 C86 11, 91 12, 92 16 C93 19, 91 23, 87 26 L65 45 C70 50, 71 58, 65 64 C58 70, 44 71, 36 66 Z"
            fill={fill}
            fillOpacity="0.18"
            stroke={color}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          {/* 握拳中指/无名指/小指与拇指收拢线 */}
          <path d="M46 53 C53 50, 60 51, 63 56 M44 60 C51 58, 57 59, 60 63 M39 49 C45 47, 52 48, 56 52" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
          {/* 向上倾向箭头 */}
          <path d="M90 27 L98 11 L82 12" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
        </svg>
      );
  }
}

function playBeatClick(isStrong: boolean, isSecondary: boolean) {
  try {
    const ctx = getPianoAudioContext();
    void ctx.resume();
    const at = ctx.currentTime + 0.01;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = isStrong ? 1480 : isSecondary ? 1180 : 940;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(isStrong ? 0.22 : isSecondary ? 0.16 : 0.11, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.055);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.07);
  } catch { /* ignore */ }
}

export function ConductingCurwenTab({
  defaultMeter,
  defaultBpm,
}: {
  defaultMeter?: string;
  defaultBpm?: number;
}) {
  const [sub, setSub] = useState<"conduct" | "curwen">("conduct");

  // ---- 动态指挥图式 ----
  const [meter, setMeter] = useState<ConductingMeter>(() => inferConductingMeter(defaultMeter));
  const [bpm, setBpm] = useState<number>(() => Math.max(48, Math.min(148, defaultBpm || 84)));
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [phase, setPhase] = useState(0);
  const soundOnRef = useRef(soundOn);
  useEffect(() => { soundOnRef.current = soundOn; }, [soundOn]);

  useEffect(() => {
    if (!running) return;
    const pattern = CONDUCTING_PATTERNS[meter];
    const beatsPerSec = bpm / 60;
    let rafId = 0;
    let startAt = performance.now();
    let lastBeat = -1;

    const frame = (now: number) => {
      const elapsedSec = (now - startAt) / 1000;
      const nextPhase = (elapsedSec * beatsPerSec) % pattern.beats;
      const beatIdx = Math.floor(nextPhase);
      if (beatIdx !== lastBeat) {
        lastBeat = beatIdx;
        if (soundOnRef.current) {
          const strength = pattern.points[beatIdx]?.strength ?? "弱";
          playBeatClick(strength === "强", strength === "次强");
        }
      }
      setPhase(nextPhase);
      rafId = window.requestAnimationFrame(frame);
    };
    startAt = performance.now();
    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [running, meter, bpm]);

  const pattern = CONDUCTING_PATTERNS[meter];
  const sample = sampleConductingPosition(meter, phase);
  const pathD = conductingPathD(meter);

  // ---- 柯尔文手势 ----
  const [activeSignId, setActiveSignId] = useState<string>("do");
  const [scaleRunning, setScaleRunning] = useState<"up" | "down" | null>(null);
  const samplerRef = useRef<PianoSampler | null>(null);
  const scaleTimerRef = useRef<number>(0);

  const playCurwenSign = useCallback(async (sign: CurwenSign) => {
    setActiveSignId(sign.id);
    try {
      const ctx = getPianoAudioContext();
      await ctx.resume();
      samplerRef.current ??= await loadPianoSampler(ctx).catch(() => null);
      if (samplerRef.current) {
        playPianoSample(ctx, samplerRef.current, sign.midi, ctx.currentTime + 0.01, 0.95, ctx.destination, 0.52);
        return;
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime + 0.01;
      osc.type = "triangle";
      osc.frequency.value = 440 * 2 ** ((sign.midi - 69) / 12);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.85);
    } catch { /* ignore */ }
  }, []);

  const stopScale = useCallback(() => {
    window.clearInterval(scaleTimerRef.current);
    setScaleRunning(null);
  }, []);

  useEffect(() => () => window.clearInterval(scaleTimerRef.current), []);

  const runScale = (dir: "up" | "down") => {
    if (scaleRunning === dir) { stopScale(); return; }
    window.clearInterval(scaleTimerRef.current);
    const seq = dir === "up" ? CURWEN_SIGNS : [...CURWEN_SIGNS].reverse();
    let idx = 0;
    setScaleRunning(dir);
    void playCurwenSign(seq[0]);
    scaleTimerRef.current = window.setInterval(() => {
      idx += 1;
      if (idx >= seq.length) {
        window.clearInterval(scaleTimerRef.current);
        setScaleRunning(null);
        return;
      }
      void playCurwenSign(seq[idx]);
    }, 680);
  };

  const activeSign = CURWEN_SIGNS.find((s) => s.id === activeSignId) ?? CURWEN_SIGNS[0];

  return (
    <div className="present-podium-body podium-conduct-wrap">
      <div className="podium-row">
        <button type="button" className={sub === "conduct" ? "is-active" : ""} onClick={() => { stopScale(); setSub("conduct"); }}>动态指挥图式</button>
        <button type="button" className={sub === "curwen" ? "is-active" : ""} onClick={() => { setRunning(false); setSub("curwen"); }}>柯尔文手势</button>
      </div>

      {sub === "conduct" && (
        <>
          <div className="podium-row">
            {METER_LIST.map((m) => (
              <button key={m} type="button" className={meter === m ? "is-active" : ""} onClick={() => { setMeter(m); setPhase(0); }}>{m}</button>
            ))}
          </div>
          <div className="podium-conduct-stage">
            <svg viewBox="0 0 240 190" className="podium-conduct-svg" role="img" aria-label={`${pattern.title}：${pattern.formula}`}>
              <path d={pathD} fill="none" stroke="#C8D8CE" strokeWidth="3.5" strokeDasharray="6 5" strokeLinecap="round" />
              {pattern.points.map((pt, idx) => {
                const isActive = running && sample.beatIndex === idx;
                const fill = pt.strength === "强" ? "#AF4236" : pt.strength === "次强" ? "#C98B2B" : "#1E7A4A";
                return (
                  <g key={pt.beat}>
                    {isActive && <circle cx={pt.x} cy={pt.y} r="18" fill={fill} opacity="0.2" />}
                    <circle cx={pt.x} cy={pt.y} r={isActive ? 13 : 10} fill={isActive ? fill : "#FFFFFF"} stroke={fill} strokeWidth="2.4" />
                    <text x={pt.x} y={pt.y + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill={isActive ? "#FFFFFF" : fill}>
                      {pt.beat}
                    </text>
                  </g>
                );
              })}
              {/* 指挥棒动态光点 */}
              <circle cx={sample.x} cy={sample.y} r="9" fill="#1E7A4A" opacity="0.26" />
              <circle cx={sample.x} cy={sample.y} r="5.5" fill="#194D35" stroke="#FFFFFF" strokeWidth="1.8" />
            </svg>
            <div className="podium-conduct-meta" aria-live="polite">
              <strong>{running ? `第 ${sample.beat} 拍 · ${sample.strength}拍（${sample.direction}）` : `${pattern.title} · ${pattern.formula}`}</strong>
              <small>{pattern.tip}</small>
            </div>
          </div>
          <label className="podium-slider">
            <span>挥拍速度 <b>♩={bpm}</b></span>
            <input type="range" min={44} max={144} step={2} value={bpm} onChange={(event) => setBpm(Number(event.target.value))} />
          </label>
          <div className="podium-row">
            <button type="button" className={`podium-primary${running ? " is-stop" : ""}`} onClick={() => { if (running) { setRunning(false); setPhase(0); } else { setPhase(0); setRunning(true); } }}>
              {running ? "■ 停止挥拍" : "▶ 开始动态挥拍"}
            </button>
            <button type="button" className={soundOn ? "is-active" : ""} onClick={() => setSoundOn((v) => !v)} title="开启或关闭击拍提示音">
              {soundOn ? "提示音：开" : "提示音：静"}
            </button>
          </div>
        </>
      )}

      {sub === "curwen" && (
        <>
          <div className="podium-curwen-hero" style={{ borderColor: activeSign.color }}>
            <div className="podium-curwen-gauge" aria-hidden="true" title="音高身体位置阶梯（低 → 高）">
              {[...CURWEN_SIGNS].reverse().map((s) => (
                <i
                  key={s.id}
                  className={s.id === activeSign.id ? "is-now" : ""}
                  style={s.id === activeSign.id ? { background: s.color } : undefined}
                />
              ))}
            </div>
            <div className="podium-curwen-illus">
              <CurwenHandSvg id={activeSign.id} color={activeSign.color} />
            </div>
            <div className="podium-curwen-copy">
              <strong style={{ color: activeSign.color }}>
                {activeSign.id === "do2" ? <span className="curwen-hi-do">1</span> : activeSign.degree} {activeSign.solfege}
                <span>{activeSign.heightLabel}</span>
              </strong>
              <p>{activeSign.postureTip}</p>
            </div>
          </div>
          <div className="podium-curwen-ladder" role="group" aria-label="柯尔文手势音阶按钮">
            {CURWEN_SIGNS.map((sign) => (
              <button
                key={sign.id}
                type="button"
                className={activeSign.id === sign.id ? "is-active" : ""}
                style={{ "--curwen-color": sign.color } as React.CSSProperties}
                onClick={() => { stopScale(); void playCurwenSign(sign); }}
                title={`${sign.degree} ${sign.solfege}（${sign.heightLabel}）：${sign.postureTip}`}
              >
                <b>{sign.id === "do2" ? <span className="curwen-hi-do">1</span> : sign.degree}</b>
                <small>{sign.solfege}</small>
              </button>
            ))}
          </div>
          <div className="podium-row">
            <button type="button" className={scaleRunning === "up" ? "podium-primary is-stop" : "is-active"} onClick={() => runScale("up")}>
              {scaleRunning === "up" ? "■ 停止" : "↗ 音阶上行带唱"}
            </button>
            <button type="button" className={scaleRunning === "down" ? "podium-primary is-stop" : ""} onClick={() => runScale("down")}>
              {scaleRunning === "down" ? "■ 停止" : "↘ 音阶下行带唱"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
