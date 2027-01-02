import React from "react";
import { SideSheet, sheetStyles } from "@/components/paper/SideSheet";

interface PosterSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  actions?: React.ReactNode;
  /** 左边（手机上是上面）的成品 */
  preview: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}

/** 海报的两个编辑页共用：一边看成品，一边改 */
export function PosterSheet({
  isOpen,
  onClose,
  title,
  actions,
  preview,
  footer,
  children,
}: PosterSheetProps) {
  return (
    <SideSheet full isOpen={isOpen} onClose={onClose} title={title} actions={actions}>
      <div className="mt-5 flex min-h-0 flex-1 flex-col md:flex-row md:gap-10">
        <div className="relative h-[38vh] shrink-0 md:h-auto md:min-w-0 md:flex-1 md:pb-8">
          {preview}
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:w-[420px] md:flex-none">
          <div className={`${sheetStyles.body} pb-6 md:!mx-0 md:!pl-1 md:!pr-3`}>{children}</div>
          <div className={sheetStyles.foot}>{footer}</div>
        </div>
      </div>
    </SideSheet>
  );
}
