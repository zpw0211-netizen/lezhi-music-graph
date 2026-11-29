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

/** 简洁清晰的柯尔文手势矢量图（统一 80 × 64 视口，后排学生可一眼辨认手型方向）。 */
function CurwenHandSvg({ id, color }: { id: string; color: string }) {
  switch (id) {
    case "do":
    case "do2":
      // 握拳：圆润实拳 + 四指折线
      return (
        <svg viewBox="0 0 80 64" aria-hidden="true">
          <rect x="20" y="18" width="38" height="28" rx="12" fill={color} opacity="0.16" stroke={color} strokeWidth="2.6" />
          <path d="M24 30h30M31 20v12M40 20v12M49 20v12" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M22 36c6 6 24 6 32 0" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
          {id === "do2" && <circle cx="40" cy="9" r="3.2" fill={color} />}
        </svg>
      );
    case "re":
      // 斜掌向上 45°
      return (
        <svg viewBox="0 0 80 64" aria-hidden="true">
          <path d="M16 46 L54 18 L62 27 L24 54 Z" fill={color} opacity="0.16" stroke={color} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M40 28 L54 18 M20 50 L36 38" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M52 10 l8 1 -2 8" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "mi":
      // 平掌水平向下
      return (
        <svg viewBox="0 0 80 64" aria-hidden="true">
          <rect x="14" y="26" width="52" height="13" rx="6.5" fill={color} opacity="0.16" stroke={color} strokeWidth="2.6" />
          <path d="M20 32.5h40" stroke={color} strokeWidth="2" strokeLinecap="round" opacity="0.7" />
          <path d="M18 46h44" stroke={color} strokeWidth="1.8" strokeDasharray="3 4" strokeLinecap="round" opacity="0.55" />
        </svg>
      );
    case "fa":
      // 握拳 + 大拇指向下
      return (
        <svg viewBox="0 0 80 64" aria-hidden="true">
          <rect x="24" y="14" width="34" height="24" rx="10" fill={color} opacity="0.16" stroke={color} strokeWidth="2.6" />
          <path d="M32 38 v14 c0 3.5 5 4 6 0 v-14" fill={color} opacity="0.22" stroke={color} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M35 58 l-5-5 M35 58 l5-5" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "sol":
      // 立掌（掌心面向自己）
      return (
        <svg viewBox="0 0 80 64" aria-hidden="true">
          <rect x="24" y="12" width="32" height="40" rx="11" fill={color} opacity="0.16" stroke={color} strokeWidth="2.6" />
          <path d="M33 14v18M40 12v20M47 14v18" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M24 38c6 3 26 3 32 0" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "la":
      // 手腕弓起、指尖自然下垂
      return (
        <svg viewBox="0 0 80 64" aria-hidden="true">
          <path d="M16 32 C22 14, 46 14, 54 32 L59 50 L48 52 L44 36 C40 28, 30 28, 26 38 L22 50 L14 48 Z" fill={color} opacity="0.16" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M35 28v22M43 30v21" stroke={color} strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </svg>
      );
    default:
      // ti：食指斜向上指
      return (
        <svg viewBox="0 0 80 64" aria-hidden="true">
          <rect x="20" y="30" width="28" height="22" rx="9" fill={color} opacity="0.16" stroke={color} strokeWidth="2.6" />
          <path d="M40 31 L56 12" stroke={color} strokeWidth="6" strokeLinecap="round" opacity="0.22" />
          <path d="M40 31 L56 12" stroke={color} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M49 11 L57 11 L57 19" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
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
            <div className="podium-curwen-illus">
              <CurwenHandSvg id={activeSign.id} color={activeSign.color} />
            </div>
            <div className="podium-curwen-copy">
              <strong style={{ color: activeSign.color }}>
                {activeSign.degree} {activeSign.solfege}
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
                <b>{sign.degree}</b>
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
