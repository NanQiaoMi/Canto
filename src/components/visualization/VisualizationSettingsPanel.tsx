"use client";

import { useState } from "react";
import { BarSlider, SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { DEFAULT_EFFECT_SETTINGS } from "@/lib/visualization/effectDefaults";
import {
  EFFECT_CONTROLS,
  effectName,
  type EffectControl,
  type VisualizationPreset,
} from "@/lib/visualization/effects";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { useToastStore } from "@/store/toastStore";
import { useVisualizationStore } from "@/store/visualizationStore";
import styles from "./VisualizationSettingsPanel.module.css";

const UNDO_MS = 6000;

interface VisualizationSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

function Control({
  control,
  value,
  onChange,
}: {
  control: EffectControl;
  value: number;
  onChange: (value: number) => void;
}) {
  if ("choices" in control) {
    return (
      <div role="group" aria-label={control.label} className={styles.choice}>
        <span>{control.label}</span>
        <div className={sheetStyles.acts}>
          {control.choices.map((name, index) => (
            <Word
              key={name}
              aria-pressed={Math.round(value) === index}
              onClick={() => onChange(index)}
            >
              {name}
            </Word>
          ))}
        </div>
      </div>
    );
  }
  const { label, min, max, step, unit } = control;
  const shown = Math.max(min, Math.min(max, value));
  return (
    <BarSlider
      label={label}
      min={min}
      max={max}
      step={step}
      value={shown}
      display={unit ? `${shown} ${unit}` : `${Math.round(((shown - min) / (max - min)) * 100)}%`}
      onChange={onChange}
    />
  );
}

/** 调这种画面的几项，和存下来的样子。拖的时候纸变透明，看得见画面 */
export function VisualizationSettingsPanel({ isOpen, onClose }: VisualizationSettingsPanelProps) {
  const effect = useVisualizationStore((state) => state.currentEffect);
  const settings = useVisualizationStore((state) => state.effectSettings[state.currentEffect]);
  const updateEffectSettings = useVisualizationStore((state) => state.updateEffectSettings);
  const savePreset = useVisualizationStore((state) => state.savePreset);
  const presets = useVisualizationStore((state) => state.presets);
  const loadPreset = useVisualizationStore((state) => state.loadPreset);
  const deletePreset = useVisualizationStore((state) => state.deletePreset);
  const restorePreset = useVisualizationStore((state) => state.restorePreset);
  const currentPresetId = useVisualizationStore((state) => state.currentPresetId);
  const reportUsage = useStatsAchievementsStore((state) => state.reportProToolsUsage);
  const showToast = useToastStore((state) => state.showToast);
  const [presetName, setPresetName] = useState("");
  /** 正在拖哪一项 */
  const [tuning, setTuning] = useState<string | null>(null);

  const mine = presets.filter((preset) => preset.effect === effect);
  const defaults = DEFAULT_EFFECT_SETTINGS[effect];
  const isDefault = Object.entries(defaults).every(([key, value]) => settings[key] === value);

  const save = () => {
    const name = presetName.trim();
    if (!name) return;
    savePreset(name);
    reportUsage("save_preset");
    setPresetName("");
  };
  const remove = (preset: VisualizationPreset) => {
    const index = presets.indexOf(preset);
    deletePreset(preset.id);
    showToast(`删掉了「${preset.name}」`, "info", UNDO_MS, {
      action: { label: "撤销", run: () => restorePreset(preset, index) },
    });
  };
  const reset = () => {
    const before = settings;
    updateEffectSettings(effect, defaults);
    showToast(`「${effectName(effect)}」恢复成原来的样子`, "info", UNDO_MS, {
      action: { label: "撤销", run: () => updateEffectSettings(effect, before) },
    });
  };

  return (
    <div className={styles.tuner} data-tuning={tuning ? "" : undefined}>
      <SideSheet
        isOpen={isOpen}
        onClose={onClose}
        title="调画面"
        width={500}
        actions={
          <Word disabled={isDefault} onClick={reset}>
            恢复原样
          </Word>
        }
      >
        <p className={sheetStyles.sub}>{effectName(effect)}</p>
        <div className={`${sheetStyles.body} mt-4 pb-6`}>
          {EFFECT_CONTROLS[effect].map((control) => (
            <div
              key={control.key}
              data-tuned={tuning === control.key || undefined}
              onPointerDown={(event) => {
                if (event.target instanceof HTMLInputElement) setTuning(control.key);
              }}
              onPointerUp={() => setTuning(null)}
              onPointerCancel={() => setTuning(null)}
            >
              <Control
                control={control}
                value={settings[control.key] ?? defaults[control.key] ?? 0}
                onChange={(value) => {
                  updateEffectSettings(effect, { [control.key]: value });
                  reportUsage("visualizer_config");
                }}
              />
            </div>
          ))}

          <h3 className={sheetStyles.group}>存下来的样子</h3>
          {mine.map((preset) => (
            <div key={preset.id} className={`${sheetStyles.row} ${sheetStyles.still}`}>
              <button
                type="button"
                aria-pressed={preset.id === currentPresetId}
                onClick={() => loadPreset(preset.id)}
                className={styles.preset}
              >
                {preset.name}
              </button>
              {preset.id === currentPresetId && <span className={sheetStyles.meta}>正在用</span>}
              <Word aria-label={`删掉「${preset.name}」`} onClick={() => remove(preset)}>
                删掉
              </Word>
            </div>
          ))}
          <form
            className={styles.save}
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <input
              value={presetName}
              onChange={(event) => setPresetName(event.target.value)}
              placeholder="给现在的样子起个名"
              aria-label="名字"
              maxLength={20}
              className={sheetStyles.field}
            />
            <button type="submit" disabled={!presetName.trim()} className={sheetStyles.solid}>
              存下来
            </button>
          </form>
        </div>
      </SideSheet>
    </div>
  );
}
