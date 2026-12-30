"use client";

import React, { useEffect, useState } from "react";
import { SelectRow } from "@/components/audio/AudioTool";
import { BarSlider, SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { listGestureCameras } from "@/lib/gesture/camera";
import { useGestureStore } from "@/store/gestureStore";
import { useGestureSettingsStore } from "@/store/gestureSettingsStore";
import {
  GESTURE_ACTION_DEFINITIONS,
  GESTURE_COMMAND_DEFINITIONS,
  findGestureCommandDefinition,
  type GestureActionId,
  type GestureCameraDevice,
  type GestureCommandDefinition,
  type GestureMode,
  type GesturePosture,
  type GestureStatus,
} from "@/lib/gesture/types";
import styles from "./GestureSettings.module.css";
import { GestureFigure, Hand } from "./HandDrawing";

interface GestureSettingsProps {
  isOpen: boolean;
  onClose: () => void;
}

const STATUS_LABELS: Record<GestureStatus, string> = {
  idle: "未启动",
  loading_assets: "加载模型",
  requesting_camera: "请求摄像头",
  starting: "启动中",
  running: "运行中",
  paused: "已暂停",
  error: "运行异常",
};

const POSTURE_LABELS: Record<GesturePosture, string> = {
  none: "未识别",
  unknown: "看不清是什么姿势",
  point: "食指指向",
  open_palm: "张开手掌",
  fist: "握拳",
};

const MODE_LABELS: Record<GestureMode, string> = {
  idle: "待机",
  pointer: "指针",
  pinch: "捏合",
  drag: "拖拽",
  palm: "手掌",
  fist: "握拳",
  cooldown: "冷却中",
};

/** 认出一个动作后，那一行亮多久 */
const LIT_MS = 1600;

/** 刚认出的动作。面板打开以前的不算 */
function useJustSeen() {
  const event = useGestureStore((state) => state.lastEvent);
  const [cleared, setCleared] = useState(event?.seq ?? 0);
  useEffect(() => {
    if (!event) return;
    const timer = setTimeout(() => setCleared(event.seq), LIT_MS);
    return () => clearTimeout(timer);
  }, [event]);
  return event && event.seq > cleared ? event : null;
}

/** 顶上那幅图：打开后照着认出来的姿势换 */
function SeenHand({ enabled }: { enabled: boolean }) {
  const status = useGestureStore((state) => state.status);
  const handPresent = useGestureStore((state) => state.handPresent);
  const posture = useGestureStore((state) => state.posture);
  const seen = useJustSeen();
  const isRunning = enabled && status === "running";
  const pose = isRunning && (posture === "fist" || posture === "point") ? posture : "open_palm";

  let title = "还没打开";
  let note = "打开后把手举到摄像头前，认出什么姿势，这里就画什么";
  if (seen) {
    title = seen.label;
    note = findGestureCommandDefinition(seen.command ?? "fist_hold").label;
  } else if (isRunning && !handPresent) {
    title = "没看到手";
    note = "把手举到摄像头前，离开半米左右";
  } else if (isRunning) {
    title = POSTURE_LABELS[posture];
    note = "照着下面的图挥一下，对应的那行会亮";
  } else if (enabled) {
    title = STATUS_LABELS[status];
    note = "摄像头和模型准备好以后就能用";
  }
  return (
    <div className={`${sheetStyles.scene} ${styles.seen}`}>
      <svg
        viewBox="10 0 92 130"
        aria-hidden="true"
        data-pose={pose}
        data-idle={!isRunning || !handPresent || undefined}
        className={styles.seenHand}
      >
        <Hand pose={pose} />
      </svg>
      <div role="status">
        <b className={sheetStyles.big}>{title}</b>
        <p>{note}</p>
      </div>
    </div>
  );
}

/** 一个手势一行：小图、说明、要做的事。认出来时整行亮 */
function GestureRow({ command }: { command: GestureCommandDefinition }) {
  const action = useGestureSettingsStore((state) => state.bindings[command.id]);
  const setBinding = useGestureSettingsStore((state) => state.setBinding);
  const seen = useJustSeen();
  const isReady = useGestureStore(
    (state) => state.handPresent && state.posture === command.posture
  );
  const progress = useGestureStore((state) =>
    state.dwell?.command === command.id ? state.dwell.progress : undefined
  );
  return (
    <div
      data-play
      data-gesture={command.id}
      data-lit={seen?.command === command.id || undefined}
      data-ready={isReady || undefined}
      className={styles.gesture}
    >
      <div className={styles.figure}>
        <GestureFigure command={command.id} progress={progress} />
      </div>
      <div>
        <b className={sheetStyles.name}>{command.label}</b>
        <span className={sheetStyles.note}>{command.description}</span>
      </div>
      <select
        aria-label={command.label}
        value={action}
        onChange={(event) => setBinding(command.id, event.target.value as GestureActionId)}
        className={sheetStyles.box}
      >
        {GESTURE_ACTION_DEFINITIONS.map(({ id, label }) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * 隔空手势设置面板。
 *
 * 所有交互都即时写入 gestureSettingsStore（persist），不维护面板内的草稿状态；
 * 摄像头枚举失败只降级为可见中文提示，不抛错、不写 console。
 */
export const GestureSettings: React.FC<GestureSettingsProps> = ({ isOpen, onClose }) => {
  const enabled = useGestureSettingsStore((state) => state.enabled);
  const showHud = useGestureSettingsStore((state) => state.showHud);
  const showPreview = useGestureSettingsStore((state) => state.showPreview);
  const showSkeleton = useGestureSettingsStore((state) => state.showSkeleton);
  const showCursor = useGestureSettingsStore((state) => state.showCursor);
  const showDebugStats = useGestureSettingsStore((state) => state.showDebugStats);
  const sensitivity = useGestureSettingsStore((state) => state.sensitivity);
  const pointerSmoothing = useGestureSettingsStore((state) => state.pointerSmoothing);
  const volumeStep = useGestureSettingsStore((state) => state.volumeStep);
  const cameraDeviceId = useGestureSettingsStore((state) => state.cameraDeviceId);
  const setEnabled = useGestureSettingsStore((state) => state.setEnabled);
  const update = useGestureSettingsStore((state) => state.update);
  const resetSettings = useGestureSettingsStore((state) => state.resetSettings);

  const status = useGestureStore((state) => state.status);
  const error = useGestureStore((state) => state.error);
  const cameraActive = useGestureStore((state) => state.cameraActive);
  const modelReady = useGestureStore((state) => state.modelReady);
  const backend = useGestureStore((state) => state.backend);
  const handPresent = useGestureStore((state) => state.handPresent);
  const posture = useGestureStore((state) => state.posture);
  const mode = useGestureStore((state) => state.mode);
  const fps = useGestureStore((state) => state.fps);

  const [cameras, setCameras] = useState<GestureCameraDevice[]>([]);
  const [cameraLoading, setCameraLoading] = useState(true);
  const [cameraUnavailable, setCameraUnavailable] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    listGestureCameras()
      .then((devices) => {
        if (cancelled) return;
        setCameras(devices);
        setCameraUnavailable(devices.length === 0);
        setCameraLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setCameraUnavailable(true);
        setCameraLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const cameraOptions = [
    ["", "自动"],
    ...cameras.map(
      (camera, index) =>
        [camera.deviceId, camera.label || "摄像头 " + String(index + 1)] as [string, string]
    ),
  ] as [string, string][];
  const facts = [
    ["识别状态", STATUS_LABELS[status]],
    ["手", handPresent ? "已识别" : "未识别"],
    ["姿势", POSTURE_LABELS[posture]],
    ["动作", MODE_LABELS[mode]],
    ["摄像头", cameraActive ? "已开启" : "未开启"],
    [
      "识别模型",
      modelReady ? (backend === "cdn" ? "已就绪，从网上加载" : "已就绪，在本机") : "未加载",
    ],
    ["速度", `每秒 ${fps} 帧`],
  ];

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="隔空手势"
      width={640}
      actions={<Word onClick={resetSettings}>恢复默认</Word>}
    >
      <SeenHand enabled={enabled} />
      <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        <SwitchRow
          label="打开隔空手势"
          note="对着摄像头挥手切歌、调音量。按 Esc 或 G 随时关掉"
          checked={enabled}
          onChange={setEnabled}
        />
        <p className="pb-3 text-soft">
          画面只在这台电脑上识别，不会录制、保存或上传。第一次打开可能要从网上下载识别模型。
        </p>
        {error && (
          <p role="alert" className={`${sheetStyles.notice} text-danger`}>
            {error.message}
            {error.hint}
          </p>
        )}

        <h3 className={sheetStyles.group}>每个手势做什么</h3>
        {GESTURE_COMMAND_DEFINITIONS.map((command) => (
          <GestureRow key={command.id} command={command} />
        ))}

        <h3 className={sheetStyles.group}>手感</h3>
        <BarSlider
          label="灵敏度"
          value={sensitivity}
          min={0.5}
          max={2}
          step={0.05}
          display={"x" + sensitivity.toFixed(2)}
          onChange={(value) => update({ sensitivity: value })}
        />
        <BarSlider
          label="光标平稳"
          value={pointerSmoothing}
          max={1}
          step={0.01}
          display={String(Math.round(pointerSmoothing * 100)) + "%"}
          onChange={(value) => update({ pointerSmoothing: value })}
        />
        <BarSlider
          label="每次调音量"
          value={volumeStep}
          min={0.01}
          max={0.2}
          step={0.01}
          display={String(Math.round(volumeStep * 100)) + "%"}
          onChange={(value) => update({ volumeStep: value })}
        />

        <h3 className={sheetStyles.group}>摄像头</h3>
        <SelectRow
          label="用哪个摄像头"
          note={
            cameraLoading
              ? "正在找摄像头"
              : cameraUnavailable
                ? "没找到摄像头，检查一下系统的摄像头权限，再重新打开这里"
                : "换了之后，下次打开手势时生效"
          }
          value={cameraDeviceId ?? ""}
          options={cameraOptions}
          onChange={(value) => update({ cameraDeviceId: value === "" ? null : value })}
          disabled={cameraLoading || cameraUnavailable}
        />

        <h3 className={sheetStyles.group}>屏幕上显示什么</h3>
        <SwitchRow
          label="手势小窗"
          note="右上角的小窗，显示识别状态"
          checked={showHud}
          onChange={(checked) => update({ showHud: checked })}
        />
        <SwitchRow
          label="摄像头画面"
          note="在小窗里看到自己，左右是镜像的"
          checked={showPreview}
          onChange={(checked) => update({ showPreview: checked })}
        />
        <SwitchRow
          label="手的骨架"
          note="在画面上画出识别到的手指"
          checked={showSkeleton}
          onChange={(checked) => update({ showSkeleton: checked })}
        />
        <SwitchRow
          label="手指光标"
          note="食指指向屏幕时跟着走的光标"
          checked={showCursor}
          onChange={(checked) => update({ showCursor: checked })}
        />
        <SwitchRow
          label="识别详情"
          note="在小窗里显示速度、姿势和模型，识别不准时用来找原因"
          checked={showDebugStats}
          onChange={(checked) => update({ showDebugStats: checked })}
        />

        <h3 className={sheetStyles.group}>现在的情况</h3>
        <dl>
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 border-t border-line py-2">
              <dt className="text-soft">{label}</dt>
              <dd className="tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </SideSheet>
  );
};
