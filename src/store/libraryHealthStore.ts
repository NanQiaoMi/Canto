import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { HealthIssueType } from "@/types/song";
import {
  buildIssueGroups,
  type HealthIssue,
  type HealthIssueGroup,
  type HealthReport,
  type LibraryIssueSeverity,
} from "@/lib/library/healthReport";

export { generateHealthReport } from "@/lib/library/healthReport";
export type * from "@/lib/library/healthReport";

export interface LibraryHealthState {
  lastScan: number | null;
  isScanning: boolean;
  scanProgress: number;

  healthReport: HealthReport | null;
  ignoredIssueIds: string[];
  autoScan: boolean;
  scanInterval: number;

  setLastScan: (timestamp: number) => void;
  setScanning: (scanning: boolean) => void;
  setScanProgress: (progress: number) => void;

  setHealthReport: (report: HealthReport) => void;
  setAutoScan: (auto: boolean) => void;
  setScanInterval: (interval: number) => void;

  addIssue: (issue: HealthIssue) => void;
  removeIssue: (issueId: string) => void;
  ignoreIssue: (issueId: string) => void;
  clearIssues: () => void;

  getIssuesByType: (type: HealthIssueType) => HealthIssue[];
  getIssuesBySeverity: (severity: LibraryIssueSeverity) => HealthIssue[];
  getIssueGroups: () => HealthIssueGroup[];
  exportHealthReport: () => string | null;
}

export const useLibraryHealthStore = create<LibraryHealthState>()(
  persist(
    (set, get) => ({
      lastScan: null,
      isScanning: false,
      scanProgress: 0,

      healthReport: null,
      ignoredIssueIds: [],
      autoScan: true,
      scanInterval: 7,

      setLastScan: (timestamp) => set({ lastScan: timestamp }),

      setScanning: (scanning) => set({ isScanning: scanning }),

      setScanProgress: (progress) => set({ scanProgress: Math.min(100, Math.max(0, progress)) }),

      setHealthReport: (report) => set({ healthReport: report, lastScan: report.generatedAt }),

      setAutoScan: (auto) => set({ autoScan: auto }),

      setScanInterval: (interval) => set({ scanInterval: Math.max(1, interval) }),

      addIssue: (issue) => {
        set((state) => {
          if (!state.healthReport) return state;

          const issues = [...state.healthReport.issues, issue];
          return {
            healthReport: {
              ...state.healthReport,
              issuesCount: issues.length,
              issues,
              issueGroups: buildIssueGroups(issues),
            },
          };
        });
      },

      removeIssue: (issueId) => {
        set((state) => {
          if (!state.healthReport) return state;

          const issues = state.healthReport.issues.filter((issue) => issue.id !== issueId);
          return {
            healthReport: {
              ...state.healthReport,
              issuesCount: issues.length,
              issues,
              issueGroups: buildIssueGroups(issues),
            },
          };
        });
      },

      ignoreIssue: (issueId) => {
        set((state) => ({
          ignoredIssueIds: Array.from(new Set([...state.ignoredIssueIds, issueId])),
        }));
        get().removeIssue(issueId);
      },

      clearIssues: () => {
        set((state) => {
          if (!state.healthReport) return state;

          return {
            healthReport: {
              ...state.healthReport,
              issuesCount: 0,
              issues: [],
              issueGroups: {},
            },
          };
        });
      },

      getIssuesByType: (type) => {
        return get().healthReport?.issues.filter((issue) => issue.type === type) || [];
      },

      getIssuesBySeverity: (severity) => {
        return get().healthReport?.issues.filter((issue) => issue.severity === severity) || [];
      },

      getIssueGroups: () => Object.values(get().healthReport?.issueGroups || {}),

      exportHealthReport: () => {
        const report = get().healthReport;
        return report ? JSON.stringify(report, null, 2) : null;
      },
    }),
    {
      skipHydration: true,
      name: "library-health-store-v5",
      partialize: (state) => ({
        lastScan: state.lastScan,
        autoScan: state.autoScan,
        scanInterval: state.scanInterval,
        ignoredIssueIds: state.ignoredIssueIds,
      }),
    }
  )
);
