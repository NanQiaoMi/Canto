"use client";

import { AUDIO_TOOLS, DISCOVER_MENU, TOOLS_MENU } from "@/components/paper/topBarMenus";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { revealSetting } from "@/lib/settings/revealSetting";
import { wantedPlace } from "@/store/actions/storageActions";
import { openTarget } from "@/store/actions/settingActions";
import { SETTING_PLACES } from "./settingsIndex";

interface Result {
  label: string;
  note: string;
  go: () => void;
}

/** 每个词都要对得上，先后不论 */
export const matchesSetting = (keyword: string, text: string): boolean => {
  const haystack = text.toLowerCase();
  return keyword
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
};

/** 设置页以外的面板里有哪些对得上；没添加可视化就不列它的设置；shown 是设置页自己已经列出来的 */
export function searchElsewhere(
  keyword: string,
  hasVisuals: boolean,
  shown: ReadonlySet<string>
): Result[] {
  if (!keyword) return [];
  const places = SETTING_PLACES.filter(
    ({ target }) => hasVisuals || !("panel" in target && target.panel === "extensions")
  );
  const settings = places.flatMap(({ sheet, where, target, items }) =>
    items
      .filter(([label, keywords]) => matchesSetting(keyword, `${label} ${where} ${keywords}`))
      .map(([label]) => ({
        label,
        note: `在${where}`,
        go: () => {
          openTarget(target);
          revealSetting(sheet, label, () => wantedPlace.get() === null);
        },
      }))
  );
  const panels = [...DISCOVER_MENU, ...TOOLS_MENU, ...AUDIO_TOOLS].flatMap(
    ({ label, desc, target }) => {
      if (shown.has(label) || !matchesSetting(keyword, `${label} ${desc}`)) return [];
      if ("run" in target) return [];
      const place = "sources" in target ? { sources: "matrix" as const } : target;
      return [{ label, note: desc, go: () => openTarget(place) }];
    }
  );
  return [...settings, ...panels];
}

export function SettingsSearchResults({
  results,
  onLeave,
}: {
  results: readonly Result[];
  onLeave: () => void;
}) {
  if (results.length === 0) return null;
  return (
    <section aria-label="在别的地方">
      <h3 className={sheetStyles.group}>在别的地方</h3>
      {results.map(({ label, note, go }) => (
        <div key={`${note}${label}`} className={sheetStyles.row}>
          <div className={sheetStyles.text}>
            <b className={sheetStyles.name}>{label}</b>
            <span className={sheetStyles.note}>{note}</span>
          </div>
          <Word
            aria-label={`去看${label}，${note}`}
            onClick={() => {
              onLeave();
              go();
            }}
          >
            去看
          </Word>
        </div>
      ))}
    </section>
  );
}
