"use client";

import React from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
import { SmartMixSessionCard } from "./SmartMixSessionCard";
import { QuickMixRow } from "./QuickMixRow";

interface SmartMixSessionPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 智能混音（PR-4：合并原 灵感瞬间 / 智能偏好矩阵，旧面板名映射到这里）。 */
export function SmartMixSessionPanel({ isOpen, onClose }: SmartMixSessionPanelProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/65 p-4 pt-20"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="relative w-full max-w-4xl"
        onClick={(event) => event.stopPropagation()}
      >
        <Surface
          level="float"
          role="dialog"
          aria-modal="true"
          aria-label="智能混音"
          className="relative p-5 text-fg"
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="关闭智能混音"
            icon={<X className="h-4 w-4" />}
            className="absolute right-4 top-4 z-10 h-8 w-8 px-0"
          />
          <SmartMixSessionCard />
          <QuickMixRow onPlayed={onClose} />
        </Surface>
      </motion.div>
    </div>
  );
}
