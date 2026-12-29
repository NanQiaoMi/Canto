import { useEffect } from "react";
import { createSignal } from "@/lib/state/signal";
import { MOOD_AREAS, type MoodArea } from "./moodMap";

const KEY = "vibe_mood_area_names";
/** 只存改过的：area-0 → 用户起的名字 */
export const areaNames = createSignal<Record<string, string>>({});

function readNames(): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(
      Object.entries(saved).filter(([, name]) => typeof name === "string" && name.trim())
    );
  } catch {
    return {};
  }
}

/** 留空就换回默认的名字；存不下时返回 false */
export function renameArea(id: string, name: string): boolean {
  const { [id]: _old, ...rest } = areaNames.get();
  const next = name.trim().slice(0, 8);
  const isDefault = !next || MOOD_AREAS.some((area) => area.id === id && area.name === next);
  const names = isDefault ? rest : { ...rest, [id]: next };
  areaNames.set(names);
  try {
    localStorage.setItem(KEY, JSON.stringify(names));
    return true;
  } catch {
    return false;
  }
}

/** 九片现在各叫什么 */
export function useAreaNames(): (area: MoodArea) => string {
  const names = areaNames.use();
  useEffect(() => areaNames.set(readNames()), []);
  return ({ id, name }) => names[id] ?? name;
}
