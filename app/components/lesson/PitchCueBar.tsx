"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getPianoAudioContext, loadPianoSampler, playPianoSample, type PianoSampler } from "../../lib/lesson/piano-sampler";
import type { PitchCueSpec } from "../../lib/lesson/classroom-helpers";

/** 播放单个钢琴定音（优先采样钢琴，尚未就绪时用柔和三角波兜底，确保零延迟响应触屏）。 */
async function triggerPianoNote(midi: number, duration = 0.85, delay = 0, level = 0.42) {
  const ctx = getPianoAudioContext();
  await ctx.resume().catch(() => undefined);
  let sampler: PianoSampler | null = null;
  try {
    sampler = await loadPianoSampler(ctx);
  } catch {
    sampler = null;
  }
  const at = ctx.currentTime + delay;
  if (sampler) {
    playPianoSample(ctx, sampler, midi, at, duration, ctx.destination, level);
    return;
  }
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(level * 0.6, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + duration + 0.02);
}

/** 一键给起音：先柔和琶音弹出主三和弦 1-3-5 定调，再清晰给出本曲第一个唱音。 */
export async function playStartingPitchCue(spec: PitchCueSpec) {
  const ctx = getPianoAudioContext();
  await ctx.resume().catch(() => undefined);
  let sampler: PianoSampler | null = null;
  try {
    sampler = await loadPianoSampler(ctx);
  } catch {
    sampler = null;
  }
  const t0 = ctx.currentTime + 0.03;
  const playOne = (midi: number, at: number, dur: number, level: number) => {
    if (sampler) {
      playPianoSample(ctx, sampler, midi, at, dur, ctx.destination, level);
      return;
    }
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level * 0.55, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  };
  spec.triadMidis.forEach((midi, idx) => {
    playOne(midi, t0 + idx * 0.16, 0.72 - idx * 0.08, 0.28);
  });
  playOne(spec.firstNoteMidi, t0 + 0.62, 1.05, 0.46);
}

export function PitchCueBar({
  spec,
  onSelectNote,
}: {
  spec: PitchCueSpec;
  onSelectNote?: (midi: number, label: string) => void;
}) {
  const [activeMidi, setActiveMidi] = useState<number | null>(null);
  const [cueing, setCueing] = useState(false);
  const flashTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
  }, []);

  const flash = useCallback((midi: number, ms = 520) => {
    setActiveMidi(midi);
    if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setActiveMidi(null), ms);
  }, []);

  const handleKeyPress = (midi: number, label: string) => {
    flash(midi);
    onSelectNote?.(midi, label);
    void triggerPianoNote(midi);
  };

  const handleArpeggio = () => {
    setCueing(true);
    onSelectNote?.(spec.firstNoteMidi, spec.firstNoteLabel);
    void playStartingPitchCue(spec).finally(() => {
      window.setTimeout(() => setCueing(false), 900);
    });
    flash(spec.firstNoteMidi, 1100);
  };

  return (
    <div className="pitch-cue-panel" role="group" aria-label="一键给起音与迷你定音键盘">
      <div className="pitch-cue-head">
        <span className="pitch-cue-meta">
          <b>{spec.keyLabel}</b>
          <small>首音 {spec.firstNoteLabel}</small>
        </span>
        <div className="pitch-cue-quick">
          <button
            type="button"
            className={`pitch-cue-action${cueing ? " is-active" : ""}`}
            onClick={handleArpeggio}
            title="先弹主三和弦 1-3-5 定调，再清晰给出本曲首音"
          >
            给起音（1-3-5 → 首音）
          </button>
          <button
            type="button"
            className="pitch-cue-sub"
            onClick={() => handleKeyPress(spec.tonicMidi, `1（${spec.keyLabel}）`)}
            title="只弹本曲主音 do"
          >
            主音 1
          </button>
          <button
            type="button"
            className="pitch-cue-sub"
            onClick={() => handleKeyPress(spec.firstNoteMidi, spec.firstNoteLabel)}
            title="只弹本曲第一个唱音"
          >
            首音
          </button>
        </div>
      </div>
      <div className="pitch-cue-keys" role="group" aria-label="迷你定音键盘">
        {spec.keys.map((key) => {
          const isLit = activeMidi === key.midi;
          return (
            <button
              key={key.midi}
              type="button"
              className={`pitch-cue-key${key.isBlack ? " is-black" : ""}${key.isTonic ? " is-tonic" : ""}${key.isTriad ? " is-triad" : ""}${key.isFirstNote ? " is-first" : ""}${isLit ? " is-lit" : ""}`}
              onPointerDown={(event) => {
                event.preventDefault();
                handleKeyPress(key.midi, key.degreeLabel ? `${key.degreeLabel}（${key.noteLabel}）` : key.noteLabel);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  handleKeyPress(key.midi, key.degreeLabel ? `${key.degreeLabel}（${key.noteLabel}）` : key.noteLabel);
                }
              }}
              aria-label={`${key.noteLabel}${key.degreeLabel ? ` 简谱 ${key.degreeLabel}` : ""}${key.isFirstNote ? " 本曲首音" : ""}`}
            >
              {key.isFirstNote && <i className="pitch-cue-first-dot" aria-hidden="true" />}
              <b>{key.degreeLabel ?? "·"}</b>
              <small>{key.noteLabel}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
