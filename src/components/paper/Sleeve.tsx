"use client";

import React from "react";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import styles from "./Sleeve.module.css";

export interface SleeveProps {
  cover?: string | null;
  title: string;
  isPlaying: boolean;
  onClick?: () => void;
  label?: string;
  className?: string;
}

/** 封套与露出一截的唱片；边长由外层的 --s 决定。播放时只有唱片标签在转。 */
export function Sleeve({ cover, title, isPlaying, onClick, label, className = "" }: SleeveProps) {
  const content = (
    <>
      <span className={styles.disc} aria-hidden="true">
        <span className={`${styles.label} ${isPlaying ? "vinyl-rotating-active" : ""}`}>
          <CoverImage src={cover} alt="" size="lg" sizes="160px" className="object-cover" />
        </span>
      </span>
      <span className={styles.cover}>
        <CoverImage
          src={cover}
          alt={title}
          size="lg"
          sizes="(max-width: 759px) 58vw, 460px"
          priority
          className="object-cover"
        />
      </span>
    </>
  );
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`${styles.sleeve} ${className}`}
    >
      {content}
    </button>
  ) : (
    <div className={`${styles.sleeve} ${className}`}>{content}</div>
  );
}
