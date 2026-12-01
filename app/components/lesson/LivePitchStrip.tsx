"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPianoAudioContext } from "../../lib/lesson/piano-sampler";
import { IN_TUNE_CENTS, centsOff, detectPitch, hzToMidi, noteName } from "../../lib/lesson/pitch";

type MicStatus = "off" | "asking" | "on" | "denied" | "unavailable";

export function LivePitchStrip({
  targetMidi,
  targetLabel,
  onClose,
}: {
  /** 当前应唱的目标 MIDI 音高（播放时自动跟随乐谱，停播时跟随最近给起音/首音）。 */
  targetMidi: number | null;
  targetLabel: string;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<MicStatus>("asking");
  const [live, setLive] = useState<{ sungMidi: number | null; cents: number | null }>({ sungMidi: null, cents: null });
  const [stats, setStats] = useState<{ total: number; ok: number }>({ total: 0, ok: 0 });
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const targetRef = useRef<number | null>(targetMidi);
  const smoothCentsRef = useRef<number | null>(null);

  useEffect(() => {
    targetRef.current = targetMidi;
  }, [targetMidi]);

  const stopMic = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    analyserRef.current?.disconnect();
    analyserRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) setStatus("unavailable");
        return;
      }
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
        });
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        const ctx = getPianoAudioContext();
        await ctx.resume().catch(() => undefined);
        const node = ctx.createAnalyser();
        node.fftSize = 2048;
        ctx.createMediaStreamSource(media).connect(node);
        streamRef.current = media;
        analyserRef.current = node;
        setStatus("on");
      } catch (error) {
        if (!cancelled) {
          setStatus((error as DOMException)?.name === "NotAllowedError" ? "denied" : "unavailable");
        }
      }
    };
    void start();
    const onHidden = () => {
      if (document.hidden) {
        stopMic();
        setStatus("off");
      }
    };
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onHidden);
      stopMic();
    };
  }, [stopMic]);

  useEffect(() => {
    if (status !== "on") return;
    const ctx = getPianoAudioContext();
    const buffer = new Float32Array(2048);
    let sampleCount = 0;
    let okCount = 0;
    const timer = window.setInterval(() => {
      const node = analyserRef.current;
      if (!node) return;
      node.getFloatTimeDomainData(buffer);
      const reading = detectPitch(buffer, ctx.sampleRate);
      if (!reading) {
        smoothCentsRef.current = null;
        setLive((prev) => (prev.sungMidi == null ? prev : { sungMidi: null, cents: null }));
        return;
      }
      const sungMidi = hzToMidi(reading.hz);
      const tgt = targetRef.current;
      if (tgt == null) {
        setLive({ sungMidi, cents: null });
        return;
      }
      const rawCents = centsOff(sungMidi, tgt);
      const smoothed = smoothCentsRef.current == null ? rawCents : smoothCentsRef.current * 0.65 + rawCents * 0.35;
      smoothCentsRef.current = smoothed;
      sampleCount += 1;
      if (Math.abs(smoothed) <= IN_TUNE_CENTS) okCount += 1;
      setLive({ sungMidi, cents: smoothed });
      if (sampleCount % 4 === 0) {
        setStats({ total: sampleCount, ok: okCount });
      }
    }, 55);
    return () => window.clearInterval(timer);
  }, [status]);

  const clamped = live.cents == null ? 0 : Math.max(-60, Math.min(60, live.cents));
  const needlePct = 50 + (clamped / 60) * 44;
  const inTune = live.cents != null && Math.abs(live.cents) <= IN_TUNE_CENTS;
  const verdict = live.cents == null ? "等待开口" : inTune ? "音准 ✓" : live.cents > 0 ? "略偏高 ↓" : "略偏低 ↑";
  const pct = stats.total >= 6 ? Math.round((stats.ok / stats.total) * 100) : null;

  return (
    <div className={`live-pitch-strip${inTune ? " is-ok" : live.cents != null ? " is-off" : ""}`} role="region" aria-label="实时音准反馈">
      <div className="live-pitch-target">
        <span>目标音</span>
        <b>{targetLabel || (targetMidi != null ? noteName(targetMidi) : "—")}</b>
      </div>
      {status === "on" ? (
        <div className="live-pitch-gauge-wrap">
          <div className="live-pitch-gauge" aria-hidden="true">
            <span className="live-pitch-zone" />
            <i className="live-pitch-center" />
            {live.cents != null && <b className="live-pitch-needle" style={{ left: `${needlePct.toFixed(1)}%` }} />}
          </div>
          <div className="live-pitch-scale">
            <span>偏低</span>
            <strong>{verdict}</strong>
            <span>偏高</span>
          </div>
        </div>
      ) : (
        <p className="live-pitch-msg">
          {status === "asking"
            ? "正在请求麦克风权限（仅本机分析，不录音、不上传）…"
            : status === "denied"
              ? "浏览器未允许麦克风，请在地址栏左侧开启权限后重试。"
              : status === "off"
                ? "切回前台后重新点击「音准」即可继续检测。"
                : "当前设备未检测到可用麦克风。"}
        </p>
      )}
      <div className="live-pitch-readout">
        <span>唱到 <b>{live.sungMidi != null ? noteName(live.sungMidi) : "—"}</b></span>
        {pct != null && <em className="live-pitch-acc">稳准 {pct}%</em>}
        <button type="button" className="live-pitch-close" onClick={onClose} aria-label="关闭实时音准">关闭</button>
      </div>
    </div>
  );
}
