"use client";

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_EQ_PRESETS, useEQStore, type EQPresetId } from "@/store/eqStore";
import { usePanelStore } from "@/store/panelStore";
import { analyserHub } from "@/lib/audio/AnalyserHub";
import { AudioEngine } from "@/lib/audio/AudioEngine";
import {
  EQ_MAX_GAIN,
  fromStoredBands,
  peakBoostDb,
  solveFilterGains,
  toStoredBands,
} from "@/lib/audio/eqResponse";
import { cancelRaf, requestRaf } from "@/lib/perf/rafScheduler";
import { SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { buildGroove, buildLevel } from "./eqGroove";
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

/** 与 module.css 里滑块的大小一致：原生滑块两头各留半个滑块 */
const THUMB = 26;

/** 按数值认预设：只记名字的话，刷新后会把选好的预设认成自己调的 */
const isSame = (a: number[], b: number[]) => a.every((gain, i) => gain === b[i]);
const findPreset = (bands: number[]): EQPresetId | undefined =>
  PRESETS.find(([id]) => isSame(DEFAULT_EQ_PRESETS[id], bands))?.[0];

const signed = (gain: number) => (gain > 0 ? `+${gain}` : String(gain));

function GrooveSliders({
  gains,
  isOff,
  onChange,
}: {
  gains: number[];
  /** 关着或正在听原声：曲线变淡，数还留着 */
  isOff: boolean;
  onChange: (band: number, gain: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const level = useRef<SVGPathElement>(null);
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

  // 正在放的声音画在沟槽后面，直接改 path，不走 React
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    let frame = 0;
    const draw = () => {
      const rate = analyserHub.getAnalyser()?.context?.sampleRate;
      if (rate) {
        const d = buildLevel(analyserHub.getFrequencyData(), rate, size.width, size.height);
        level.current?.setAttribute("d", d);
      }
      frame = requestRaf(draw);
    };
    frame = requestRaf(draw);
    return () => cancelRaf(frame);
  }, [size]);

  const groove = useMemo(() => buildGroove(gains, size.width, size.height), [gains, size]);
  const top = groove.y(EQ_MAX_GAIN) - THUMB / 2;

  return (
    <div ref={ref} className={styles.groove} data-off={isOff || undefined}>
      <svg aria-hidden="true">
        <path ref={level} className={styles.level} />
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
            min={-EQ_MAX_GAIN}
            max={EQ_MAX_GAIN}
            step={1}
            value={gains[band]}
            aria-label={`${name} 增益`}
            aria-valuetext={`${signed(gains[band])} 分贝`}
            onChange={(event) => onChange(band, Number(event.currentTarget.value))}
            style={{ top, height: groove.y(-EQ_MAX_GAIN) + THUMB / 2 - top }}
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

/** 自己调好的存起来；同名的会换成新的这份 */
function OwnPresets({ bands, canSave }: { bands: number[]; canSave: boolean }) {
  const presets = useEQStore((state) => state.eqPresets);
  const savePreset = useEQStore((state) => state.savePreset);
  const loadPreset = useEQStore((state) => state.loadPreset);
  const deletePreset = useEQStore((state) => state.deletePreset);
  const [name, setName] = useState("");
  const current = presets.find((preset) => isSame(preset.bands, bands));
  const trimmed = name.trim();
  const old = presets.find((preset) => preset.name === trimmed);

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!trimmed || !canSave) return;
    if (old) deletePreset(old.id);
    savePreset(trimmed);
    setName("");
  };

  return (
    <section aria-label="我存的" className="shrink-0">
      <h3 className={sheetStyles.group}>我存的</h3>
      {presets.length > 0 && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <TextTabs
            label="我存的预设"
            value={current?.id ?? ""}
            options={presets.map(({ id, name: text }) => [id, text] as const)}
            onChange={loadPreset}
          />
          {current && <Word onClick={() => deletePreset(current.id)}>删掉「{current.name}」</Word>}
        </div>
      )}
      <form onSubmit={save} className="mt-2 flex items-end gap-4">
        <input
          className={sheetStyles.field}
          value={name}
          maxLength={20}
          aria-label="给现在的音色起个名字"
          placeholder={canSave ? "给现在的音色起个名字" : "先拖动圆点调一调，再存下来"}
          onChange={(event) => setName(event.target.value)}
        />
        <Word type="submit" disabled={!trimmed || !canSave}>
          {old ? "换成这份" : "存下来"}
        </Word>
      </form>
    </section>
  );
}

export const AudioEqualizer: React.FC<AudioEqualizerProps> = ({ isOpen, onClose }) => {
  const isEnabled = useEQStore((state) => state.isEQEnabled);
  const setEnabled = useEQStore((state) => state.setEQEnabled);
  const setEQBands = useEQStore((state) => state.setEQBands);
  const bands = useEQStore((state) => state.eqBands);
  const loadEQPreset = useEQStore((state) => state.loadEQPreset);
  const openPanel = usePanelStore((state) => state.openPanel);
  const ownPresets = useEQStore((state) => state.eqPresets);
  const [isComparing, setIsComparing] = useState(false);
  const preset = findPreset(bands);
  const gains = useMemo(() => fromStoredBands(bands), [bands]);
  const lowered = useMemo(
    () => Math.round(peakBoostDb(solveFilterGains(gains, 48000), 48000)),
    [gains]
  );
  const isFlat = preset === "flat";
  const canCompare = isEnabled && !isFlat;
  const isOriginal = isComparing && canCompare;

  // 声音由播放器按存档更新，这里只管「听原声」；关掉面板就回到调过的
  useEffect(() => {
    AudioEngine.getInstance().setEQComparing(isOpen && isOriginal);
    return () => AudioEngine.getInstance().setEQComparing(false);
  }, [isOpen, isOriginal]);

  /** 动了音色就是想听它：关着的打开，正在听原声的切回来 */
  const hear = () => {
    setIsComparing(false);
    if (!isEnabled) setEnabled(true);
  };

  const close = () => {
    setIsComparing(false);
    onClose();
  };

  const note = !isEnabled
    ? "关着，听到的是原来的声音"
    : lowered > 0
      ? `为了不爆音，整体先降了 ${lowered} 分贝`
      : "没有提升，音量不变";

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={close}
      title="均衡器"
      width={780}
      actions={
        <>
          <Word
            aria-pressed={isOriginal}
            disabled={!canCompare}
            title="两边响度一样，只比音色"
            onClick={() => setIsComparing(!isOriginal)}
          >
            听原声
          </Word>
          <Word disabled={isFlat} onClick={() => loadEQPreset("flat")}>
            还原
          </Word>
          <Word
            onClick={() => {
              close();
              openPanel("soundLooks");
            }}
          >
            音效
          </Word>
        </>
      }
      footer={
        <>
          <span className="text-soft">上下拖动圆点，或按方向键微调</span>
          <b>
            {isOriginal
              ? "正在听原声"
              : (PRESETS.find(([id]) => id === preset)?.[1] ??
                ownPresets.find((own) => isSame(own.bands, bands))?.name ??
                "自己调的")}
          </b>
        </>
      }
    >
      <div className="mt-[22px] shrink-0">
        <TextTabs
          label="预设"
          value={preset ?? ""}
          options={PRESETS as [string, string][]}
          onChange={(id) => {
            hear();
            loadEQPreset(id as EQPresetId);
          }}
        />
      </div>
      <div className={`${sheetStyles.body} mt-3`}>
        <SwitchRow
          label="开着均衡器"
          note={note}
          checked={isEnabled}
          onChange={(checked) => {
            setIsComparing(false);
            setEnabled(checked);
          }}
        />
        <GrooveSliders
          gains={gains}
          isOff={!isEnabled || isOriginal}
          onChange={(band, gain) => {
            hear();
            setEQBands(toStoredBands(gains.map((old, i) => (i === band ? gain : old))));
          }}
        />
        <OwnPresets bands={bands} canSave={!preset} />
      </div>
    </SideSheet>
  );
};
