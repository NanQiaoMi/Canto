"use client";

import React from "react";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { KeyboardShortcutsSettings } from "@/components/settings/KeyboardShortcutsSettings";
import { useKeyboardShortcutsStore } from "@/store/keyboardShortcutsStore";

interface KeyboardShortcutsHelpProps {
  isOpen: boolean;
  onClose: () => void;
}

export const KeyboardShortcutsHelp: React.FC<KeyboardShortcutsHelpProps> = ({
  isOpen,
  onClose,
}) => {
  const resetAll = useKeyboardShortcutsStore((state) => state.resetAll);
  const hasChanges = useKeyboardShortcutsStore((state) => state.overrides.length > 0);

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="快捷键"
      width={760}
      actions={hasChanges && <Word onClick={resetAll}>全部恢复默认</Word>}
    >
      <p className={sheetStyles.sub}>
        {"点一行右边的按键就能改，不想要也在那里去掉。调进度和音量时按住 Shift，一次调得更多。" +
          "在歌曲列表里，上下键选歌，回车播放；「接着放」里按 Alt+上下键能挪位置。"}
      </p>
      <KeyboardShortcutsSettings />
    </SideSheet>
  );
};
