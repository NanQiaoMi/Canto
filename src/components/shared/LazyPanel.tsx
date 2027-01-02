"use client";

import React, { Suspense, lazy, ComponentType } from "react";
import { DrawnRing } from "@/components/paper/Waiting";
import { PanelErrorBoundary } from "./PanelErrorBoundary";
import { PanelKeepAlive, PanelLifecycleProvider, usePanelRetained } from "./panelLifecycle";

type PanelComponent = ComponentType<LegacyAny>;
type PanelFactory = () => Promise<{ default: PanelComponent }>;

export type LazyPanelComponent = React.LazyExoticComponent<PanelComponent>;

interface LazyPanelProps {
  name: string;
  isOpen: boolean;
  onClose: () => void;
  component: LazyPanelComponent;
  extraProps?: Record<string, unknown>;
  keepAlive?: PanelKeepAlive;
}

const componentCache = new Map<string, LazyPanelComponent>();
const prefetchTracker = new Set<string>();

export function prefetchPanel(name: string, factory: PanelFactory) {
  if (!prefetchTracker.has(name)) {
    prefetchTracker.add(name);
    factory();
    if (!componentCache.has(name)) {
      componentCache.set(name, lazy(factory));
    }
  }
}

function getOrCreateLazy(name: string, factory: PanelFactory) {
  if (!componentCache.has(name)) {
    componentCache.set(name, lazy(factory));
  }
  return componentCache.get(name)!;
}

export function createLazyPanelComponent(name: string, factory: PanelFactory) {
  return getOrCreateLazy(name, factory);
}

export function LazyPanel({
  name,
  isOpen,
  onClose,
  component: LazyComponent,
  extraProps = {},
  keepAlive = "lru",
}: LazyPanelProps) {
  const [hasMounted, setHasMounted] = React.useState(isOpen);
  const retained = usePanelRetained(name, keepAlive);

  React.useEffect(() => {
    if (isOpen) {
      // 记录面板打开过；关闭后是否继续挂载由 keepAlive 档位与 LRU 保留集决定
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasMounted(true);
    }
  }, [isOpen]);

  // never 关闭即卸载；lru 仅保留最近打开的面板；always 始终保留
  if (!isOpen && !(hasMounted && retained)) return null;

  return (
    <PanelErrorBoundary panelName={name} onClose={onClose}>
      <Suspense
        fallback={
          isOpen ? (
            <div
              role="status"
              className="late fixed bottom-24 left-1/2 z-[200] flex -translate-x-1/2 items-center gap-2.5 bg-sheet px-4 py-2 text-body font-bold text-ink shadow-float"
            >
              <DrawnRing />
              正在打开
            </div>
          ) : null
        }
      >
        <PanelLifecycleProvider active={isOpen} name={name}>
          <LazyComponent isOpen={isOpen} onClose={onClose} {...extraProps} />
        </PanelLifecycleProvider>
      </Suspense>
    </PanelErrorBoundary>
  );
}
