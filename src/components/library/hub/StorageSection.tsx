"use client";

import React, { useEffect, useRef } from "react";
import { whenScreenSettled } from "@/lib/theme/screenChange";
import styles from "./Storage.module.css";
import { wantedPlace, type StoragePlace } from "@/store/actions/storageActions";

interface StorageSectionProps {
  place: StoragePlace;
  className?: string;
  children: React.ReactNode;
}

/** 「存储」里能从别处直接到的一段：有人要来，就滚到眼前，焦点也跟过来 */
export function StorageSection({ place, className, children }: StorageSectionProps) {
  const ref = useRef<HTMLElement>(null);
  const isWanted = wantedPlace.use() === place;
  useEffect(() => {
    if (!isWanted) return;
    let isStale = false;
    void whenScreenSettled().then(() => {
      if (isStale) return;
      wantedPlace.set(null);
      ref.current?.focus({ preventScroll: true });
      ref.current?.scrollIntoView?.({ block: "start" });
    });
    return () => {
      isStale = true;
    };
  }, [isWanted]);
  return (
    <section
      ref={ref}
      tabIndex={-1}
      data-place={place}
      className={`${styles.place} ${className ?? ""}`}
    >
      {children}
    </section>
  );
}
