import { AUDIO_TOOLS } from "@/components/paper/topBarMenus";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { openTarget } from "@/store/actions/settingActions";
import styles from "./ProfessionalToolsPanel.module.css";
import { TOOL_MARKS, TOOL_MARK_HEIGHT, TOOL_MARK_WIDTH } from "./toolMarks";

interface ProfessionalToolsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 「音频工具」：处理文件的四样。面板名沿用 professionalTools，免得旧的调用失效 */
export function ProfessionalToolsPanel({ isOpen, onClose }: ProfessionalToolsPanelProps) {
  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="音频工具" width={620}>
      <p className={sheetStyles.sub}>都会另存成新文件，原来的歌不变。</p>
      <div className={`${sheetStyles.body} custom-scrollbar mt-4 pb-6`}>
        {AUDIO_TOOLS.map(({ label, desc, target }) => (
          <div key={label} className={`${sheetStyles.row} ${styles.tool}`}>
            <svg
              viewBox={`0 0 ${TOOL_MARK_WIDTH} ${TOOL_MARK_HEIGHT}`}
              className={styles.mark}
              aria-hidden="true"
            >
              {TOOL_MARKS[target.panel]?.map((d) => (
                <path key={d} d={d} />
              ))}
            </svg>
            <div className={sheetStyles.text}>
              <b className={sheetStyles.name}>{label}</b>
              <span className={sheetStyles.note}>{desc}</span>
            </div>
            <Word
              aria-label={`打开${label}`}
              onClick={() => {
                onClose();
                openTarget(target);
              }}
            >
              打开
            </Word>
          </div>
        ))}
      </div>
    </SideSheet>
  );
}
