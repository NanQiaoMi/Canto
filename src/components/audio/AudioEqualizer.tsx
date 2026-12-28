"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_EQ_PRESETS, useEQStore, type EQPresetId } from "@/store/eqStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { AudioEngine } from "@/lib/audio/AudioEngine";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { buildGroove } from "./eqGroove";
import styles from "./AudioEqualizer.module.css";

const PRESETS: [EQPresetId, string][] = [
  ["flat", "平坦"],
  ["pop", "流行"],
  ["rock", "摇滚"],
  ["classical", "古典"],
  ["jazz", "爵士"],
  ["vocal", "人声"],
  ["light", "轻音乐"],
  ["bass", "重低音"],
  ["treble", "高音增强"],
];

/** 标在图上的短写，和读屏念的全称 */
const BANDS = [
  ["32", "32 Hz"],
  ["64", "64 Hz"],
  ["125", "125 Hz"],
  ["250", "250 Hz"],
  ["500", "500 Hz"],
  ["1k", "1 kHz"],
  ["2k", "2 kHz"],
  ["4k", "4 kHz"],
  ["8k", "8 kHz"],
  ["16k", "16 kHz"],
] as const;

const MAX_GAIN = 12;
/** 与 module.css 里滑块的大小一致：原生滑块两头各留半个滑块 */
const THUMB = 26;
const DEFAULT_EQ_BANDS_30: number[] = Array(30).fill(0);

/** 按数值认预设：只记名字的话，刷新后会把选好的预设认成自己调的 */
const findPreset = (bands: number[]): EQPresetId | undefined =>
  PRESETS.find(([id]) => DEFAULT_EQ_PRESETS[id].every((gain, i) => gain === bands[i]))?.[0];

const signed = (gain: number) => (gain > 0 ? `+${gain}` : String(gain));

function GrooveSliders({
  gains,
  onChange,
}: {
  gains: number[];
  onChange: (band: number, gain: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 690, height: 560 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width > 0 && height > 0) setSize({ width, height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const groove = useMemo(() => buildGroove(gains, size.width, size.height), [gains, size]);
  const top = groove.y(MAX_GAIN) - THUMB / 2;

  return (
    <div ref={ref} className={styles.groove}>
      <svg aria-hidden="true">
        {groove.lines.map((line, i) => (
          <path
            key={i}
            d={line.d}
            className={styles.line}
            strokeWidth={line.width}
            opacity={line.opacity}
          />
        ))}
        <path d={groove.curve} className={styles.halo} />
        <path d={groove.curve} className={styles.curve} />
      </svg>
      {BANDS.map(([short, name], band) => (
        <div key={name} className={styles.band} style={{ left: groove.x(band) }}>
          <span className={styles.gain}>{signed(gains[band])}</span>
          <span className={styles.dot} style={{ top: groove.y(gains[band]) }} />
          <input
            type="range"
            min={-MAX_GAIN}
            max={MAX_GAIN}
            step={1}
            value={gains[band]}
            aria-label={`${name} 增益`}
            aria-valuetext={`${signed(gains[band])} 分贝`}
            onChange={(event) => onChange(band, Number(event.currentTarget.value))}
            style={{ top, height: groove.y(-MAX_GAIN) + THUMB / 2 - top }}
          />
          <span className={styles.hertz}>{short}</span>
        </div>
      ))}
    </div>
  );
}

interface AudioEqualizerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AudioEqualizer: React.FC<AudioEqualizerProps> = ({ isOpen, onClose }) => {
  const { audioElement } = useAudioPlayer();
  const setEQBands = useEQStore((state) => state.setEQBands);
  const eqBands = useEQStore((state) => state.eqBands);
  const loadEQPreset = useEQStore((state) => state.loadEQPreset);
  const bands = eqBands.length === 30 ? eqBands : DEFAULT_EQ_BANDS_30;
  const preset = findPreset(bands);
  const gains = useMemo(() => bands.slice(0, BANDS.length), [bands]);

  const applyEQToAudio = useCallback(
    (gainValues: number[]) => {
      AudioEngine.getInstance().updateEQ(gainValues);
      setEQBands(gainValues);
    },
    [setEQBands]
  );

  useEffect(() => {
    if (audioElement && isOpen) applyEQToAudio(bands);
  }, [applyEQToAudio, bands, audioElement, isOpen]);

  const handleBandChange = (band: number, gain: number) => {
    const next = [...bands];
    next[band] = gain;
    applyEQToAudio(next);
  };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="均衡器"
      width={780}
      actions={
        <Word disabled={preset === "flat"} onClick={() => loadEQPreset("flat")}>
          还原
        </Word>
      }
      footer={
        <>
          <span className="text-soft">上下拖动圆点，或按方向键微调</span>
          <b>{PRESETS.find(([id]) => id === preset)?.[1] ?? "自己调的"}</b>
        </>
      }
    >
      <div className="mt-[22px] shrink-0">
        <TextTabs
          label="预设"
          value={preset ?? ""}
          options={PRESETS as [string, string][]}
          onChange={(id) => loadEQPreset(id as EQPresetId)}
        />
      </div>
      <div className={sheetStyles.body}>
        <GrooveSliders gains={gains} onChange={handleBandChange} />
      </div>
    </SideSheet>
  );
};
