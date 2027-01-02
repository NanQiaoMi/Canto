import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PerformanceConfig } from "@/lib/visualization/types";
import { configForTier } from "@/lib/visualization/quality";
import { visualRuntime, type VisualQuality } from "@/runtime/visualRuntime";

/**
 * S6-8c：渲染性能档位的唯一 owner 是 visualRuntime（S5-6：FPS/长任务自适应）。
 * 本 store 从"第二套档位来源"降级为**只读投影**：
 * - config 由 runtime 的 quality tier 派生（projectQuality 是唯一写入口，只被 runtime
 *   档位订阅与持久化水合 seed 调用）；
 * - 保留 FPS/CPU/内存 telemetry（S5-6 明确不回退的部分）。
 * 用户点选预设走 @/lib/visualization/quality 的 applyVisualQualityPreset（写 runtime），
 * 再由订阅回流成投影，保证"质量档事实一个写入方"。
 *
 * 持久化：key 仍是 performance-v8-store，存 { config }，用户亲自选过再加一个 picked。
 * 水合后恢复上次的档位；选过的会一直作数，不随自动降档改变。
 */

type PerformanceStats = Pick<
  PerformanceState,
  "fps" | "cpuUsage" | "memoryUsage" | "drawCalls" | "gpuMemory"
>;

interface PerformanceState {
  config: PerformanceConfig;
  /** 用户亲自选的档位；没选过是 null。config 会跟着自动降档变，这个不会。 */
  picked: VisualQuality | null;
  fps: number;
  cpuUsage: number;
  memoryUsage: number;
  drawCalls: number;
  gpuMemory: number; // 单位: MB
  isWebGLAvailable: boolean;
  lowFpsStartedAt: number | null;
  needsRecovery: boolean;

  /** 只读投影写入口：仅 runtime 档位订阅与水合 seed 调用。 */
  projectQuality: (tier: VisualQuality) => void;
  updateStats: (stats: PerformanceStats) => void;
  setWebGLAvailable: (available: boolean) => void;
  resetRecoveryState: () => void;
}

const LOW_FPS_THRESHOLD = 20;
const LOW_FPS_RECOVERY_MS = 5000;

export const usePerformanceV8Store = create<PerformanceState>()(
  persist(
    (set, get) => ({
      config: configForTier(visualRuntime.getQuality().tier),
      picked: null,
      fps: 60,
      cpuUsage: 0,
      memoryUsage: 0,
      drawCalls: 0,
      gpuMemory: 0,
      isWebGLAvailable: typeof WebGLRenderingContext !== "undefined",
      lowFpsStartedAt: null,
      needsRecovery: false,

      projectQuality: (tier) => {
        if (get().config.level === tier) return;
        set({ config: configForTier(tier) });
      },

      updateStats: (stats) =>
        set((state) => {
          const now = Date.now();
          const isLowFps = stats.fps > 0 && stats.fps < LOW_FPS_THRESHOLD;
          const lowFpsStartedAt = isLowFps ? (state.lowFpsStartedAt ?? now) : null;
          const lowFpsDuration = lowFpsStartedAt === null ? 0 : now - lowFpsStartedAt;

          return {
            ...stats,
            lowFpsStartedAt,
            needsRecovery: isLowFps && lowFpsDuration >= LOW_FPS_RECOVERY_MS,
          };
        }),

      setWebGLAvailable: (available) => set({ isWebGLAvailable: available }),

      resetRecoveryState: () => set({ lowFpsStartedAt: null, needsRecovery: false }),
    }),
    {
      skipHydration: true,
      name: "performance-v8-store",
      partialize: ({ config, picked }) => (picked ? { config, picked } : { config }),
      // 水合后把持久化档位作为 runtime 初始档位（单一 owner 的 seed，不是第二写入方）。
      onRehydrateStorage: () => (state) => {
        // 没有亲自选过：存下的档位可能是卡的时候自动降的，只当起点，不限制往上升
        const level = state?.picked ?? state?.config?.level;
        if (!level) return;
        const tier = level === "ultra" ? "high" : level;
        if (state?.picked) visualRuntime.pickQuality(tier);
        else visualRuntime.setQuality(tier);
        // 历史数据的 ultra 不会触发 runtime 变化；显式对齐一次投影，避免 payload 里留下不可达档位。
        usePerformanceV8Store.getState().projectQuality(tier);
      },
    }
  )
);

// 唯一投影订阅：runtime 档位变化 -> store config（不反向写 runtime）。
visualRuntime.onQualityChange((next) => {
  usePerformanceV8Store.getState().projectQuality(next.tier);
});
visualRuntime.onPick((picked) => usePerformanceV8Store.setState({ picked }));
// 模块加载时对齐一次，避免初始 config 与 runtime 当前档位不一致。
usePerformanceV8Store.getState().projectQuality(visualRuntime.getQuality().tier);
