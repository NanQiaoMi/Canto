import { create } from "zustand";
import { persist, createJSONStorage, StateStorage } from "zustand/middleware";
import {
  getIsoDate,
  rollupDay,
  type JournalDay,
  type JournalPlayEvent,
} from "@/lib/journal/listeningJournal";

/** 放了哪些歌留多久，和每天听了多久的统计一样长 */
const KEEP_DAYS = 90;

interface ListeningJournalState {
  days: Record<string, JournalDay>;
  eventsByDate: Record<string, JournalPlayEvent[]>;
  selectedDate: string;
  recordPlay: (event: JournalPlayEvent) => void;
  upsertDay: (day: JournalDay) => void;
  appendNote: (date: string, note: string) => void;
  setSelectedDate: (date: string) => void;
  getWeek: (anchorDate?: string) => JournalDay[];
  trimToLast90Days: () => void;
  clear: () => void;
}

/** 清掉太早的日志 */
function recentOnly<T>(byDate: Record<string, T>): Record<string, T> {
  const cutoff = getIsoDate(-KEEP_DAYS);
  return Object.fromEntries(Object.entries(byDate).filter(([date]) => date >= cutoff));
}

function emptyDay(date: string): JournalDay {
  return {
    date,
    totalMinutes: 0,
    topSongIds: [],
    dominantMood: null,
  };
}

function getWeekDates(anchorDate: string): string[] {
  const anchor = new Date(`${anchorDate}T12:00:00`);
  return Array.from({ length: 7 }, (_, index) => getIsoDate(index - 6, anchor));
}

const safeStateStorage: StateStorage = {
  getItem: (name: string): string | null => {
    try {
      if (typeof window === "undefined") return null;
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      if (typeof window === "undefined") return;
      localStorage.setItem(name, value);
    } catch (e) {
      const quotaErr = e as { name?: string; code?: number };
      if (quotaErr?.name === "QuotaExceededError" || quotaErr?.code === 22) {
        const saved = localStorage.getItem(name);
        try {
          // 有的浏览器要先腾出旧的一份才写得下
          localStorage.removeItem(name);
          localStorage.setItem(name, value);
        } catch {
          // 还是写不下：把旧的放回去，不能连以前的日志一起丢了
          try {
            if (saved !== null) localStorage.setItem(name, saved);
          } catch {
            // 降级内存运行
          }
        }
      }
    }
  },
  removeItem: (name: string): void => {
    try {
      if (typeof window === "undefined") return;
      localStorage.removeItem(name);
    } catch {
      // key 不存在时的删除失败可忽略
    }
  },
};

export const useListeningJournalStore = create<ListeningJournalState>()(
  persist(
    (set, get) => ({
      days: {},
      eventsByDate: {},
      selectedDate: getIsoDate(),

      recordPlay: (event) =>
        set((state) => {
          const date = getIsoDate(0, new Date(event.playedAt));
          // 限制当天事件最大记录数（防无界膨胀）
          const existingEvents = state.eventsByDate[date] || [];
          const events = [...existingEvents.slice(-25), event];
          const current = state.days[date] || emptyDay(date);
          const day = rollupDay(date, events, current.note);

          return {
            days: recentOnly({ ...state.days, [date]: day }),
            eventsByDate: recentOnly({ ...state.eventsByDate, [date]: events }),
          };
        }),

      upsertDay: (day) =>
        set((state) => ({
          days: {
            ...state.days,
            [day.date]: day,
          },
        })),

      appendNote: (date, note) =>
        set((state) => {
          const current = state.days[date] || emptyDay(date);
          return {
            days: {
              ...state.days,
              [date]: {
                ...current,
                note,
              },
            },
          };
        }),

      setSelectedDate: (date) => set({ selectedDate: date }),

      getWeek: (anchorDate) => {
        const anchor = anchorDate || getIsoDate();
        return getWeekDates(anchor).map((date) => get().days[date] || emptyDay(date));
      },

      trimToLast90Days: () =>
        set((state) => ({
          days: recentOnly(state.days),
          eventsByDate: recentOnly(state.eventsByDate),
        })),

      clear: () => set({ days: {}, eventsByDate: {}, selectedDate: getIsoDate() }),
    }),
    {
      skipHydration: true,
      name: "journal-store-v1",
      storage: createJSONStorage(() => safeStateStorage),
      partialize: (state) => ({
        days: state.days,
        eventsByDate: state.eventsByDate,
        selectedDate: state.selectedDate,
      }),
    }
  )
);

export type { JournalDay };
