"use client";

import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { usePanelStore } from "@/store/panelStore";
import { useProfessionalModeStore, type ProfessionalFeature } from "@/store/professionalModeStore";

interface ProfessionalToolsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFormatConverter: () => void;
  onOpenTrackCutter: () => void;
  onOpenFingerprintScanner: () => void;
  onOpenDSDConverter: () => void;
  onOpenCrossfadeMixer: () => void;
  onOpenLibraryHealth: () => void;
}

interface Tool {
  name: string;
  note: string;
  open: () => void;
  /** 在「专业模式」里可以单独关掉的 */
  feature?: ProfessionalFeature;
}

export function ProfessionalToolsPanel({
  isOpen,
  onClose,
  onOpenFormatConverter,
  onOpenTrackCutter,
  onOpenFingerprintScanner,
  onOpenDSDConverter,
  onOpenCrossfadeMixer,
  onOpenLibraryHealth,
}: ProfessionalToolsPanelProps) {
  const openPanel = usePanelStore((state) => state.openPanel);
  const isProfessionalMode = useProfessionalModeStore((state) => state.isProfessionalMode);
  const enabledFeatures = useProfessionalModeStore((state) => state.enabledFeatures);

  const leaveTo = (open: () => void) => () => {
    onClose();
    open();
  };
  const manage = leaveTo(() => openPanel("professionalMode"));

  const groups: { title: string; tools: Tool[] }[] = [
    {
      title: "处理音频",
      tools: [
        {
          name: "格式转换",
          note: "MP3、FLAC、WAV、AAC、OGG 互相转",
          open: onOpenFormatConverter,
          feature: "format-converter",
        },
        {
          name: "整轨切割",
          note: "把一整张专辑按 CUE 分割表切成单曲",
          open: onOpenTrackCutter,
          feature: "cue-cutter",
        },
        { name: "DSD 转换", note: "把 DSF、DFF 转成通用的 WAV", open: onOpenDSDConverter },
        { name: "交叉淡入", note: "把两首歌接成一段过渡", open: onOpenCrossfadeMixer },
      ],
    },
    {
      title: "照看曲库",
      tools: [
        {
          name: "整理曲库",
          note: "重复的、缺封面歌词的、放不了的，在「存储」里",
          open: onOpenLibraryHealth,
          feature: "health-check",
        },
        {
          name: "音频指纹",
          note: "靠声音认出重复的歌，还没做好",
          open: onOpenFingerprintScanner,
          feature: "fingerprint",
        },
      ],
    },
    {
      title: "其他",
      tools: [{ name: "AI 设置", note: "选用哪家的模型", open: () => openPanel("aiSettings") }],
    },
  ];

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="专业工具"
      width={620}
      actions={isProfessionalMode && <Word onClick={manage}>管理</Word>}
    >
      {isProfessionalMode ? (
        <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
          {groups.map(({ title, tools }) => (
            <section key={title}>
              <h3 className={sheetStyles.group}>{title}</h3>
              {tools.map(({ name, note, open, feature }) => {
                const isOff = feature !== undefined && !enabledFeatures.has(feature);
                return (
                  <div key={name} className={sheetStyles.row}>
                    <div className={sheetStyles.text}>
                      <b className={sheetStyles.name}>{name}</b>
                      <span className={sheetStyles.note}>
                        {isOff ? "在「管理」里关掉了" : note}
                      </span>
                    </div>
                    <Word aria-label={`打开${name}`} disabled={isOff} onClick={leaveTo(open)}>
                      打开
                    </Word>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-5 py-8">
          <p>专业模式关着，这些工具先收起来了。</p>
          <button type="button" className={sheetStyles.solid} onClick={manage}>
            去打开
          </button>
        </div>
      )}
    </SideSheet>
  );
}
