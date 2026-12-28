"use client";

import React, { useId } from "react";
import { motion } from "framer-motion";
import { CoverImage } from "@/components/shared/ui/CoverImage";

export interface HomeVinylDiscProps {
  cover?: string;
  size: number;
  sleeveSize: number;
  isCenter: boolean;
  isHovered: boolean;
  isPlaying: boolean;
}

const VINYL_SPRING = {
  type: "spring" as const,
  stiffness: 320,
  damping: 30,
  mass: 0.8,
  restDelta: 0.001,
};

// Concentric micro-groove radii (in 320x320 SVG viewBox coordinates)
// Grouped with subtle silent track-band gaps to mirror a physical 12" LP record.
const GROOVE_RINGS: ReadonlyArray<{ r: number; opacity: number; width?: number }> = [
  // Outer lead-in edge & rim
  { r: 154, opacity: 0.09, width: 0.8 },
  { r: 150, opacity: 0.04 },
  // Track 1
  { r: 146, opacity: 0.055 },
  { r: 143, opacity: 0.03 },
  { r: 140, opacity: 0.05 },
  { r: 137, opacity: 0.035 },
  { r: 134, opacity: 0.055 },
  { r: 131, opacity: 0.03 },
  // Silent band 1
  { r: 127, opacity: 0.08, width: 0.9 },
  // Track 2
  { r: 123, opacity: 0.045 },
  { r: 120, opacity: 0.03 },
  { r: 117, opacity: 0.055 },
  { r: 114, opacity: 0.035 },
  { r: 111, opacity: 0.05 },
  { r: 108, opacity: 0.03 },
  { r: 105, opacity: 0.055 },
  // Silent band 2
  { r: 101, opacity: 0.08, width: 0.9 },
  // Track 3
  { r: 97, opacity: 0.045 },
  { r: 94, opacity: 0.03 },
  { r: 91, opacity: 0.055 },
  { r: 88, opacity: 0.035 },
  { r: 85, opacity: 0.05 },
  { r: 82, opacity: 0.03 },
  // Inner lead-out run-off area
  { r: 76, opacity: 0.065, width: 0.8 },
  { r: 71, opacity: 0.04 },
  { r: 66, opacity: 0.09, width: 0.9 },
];

export const HomeVinylDisc: React.FC<HomeVinylDiscProps> = ({
  cover,
  size,
  sleeveSize,
  isCenter,
  isHovered,
  isPlaying,
}) => {
  const uid = useId();
  const baseGradId = `${uid}-matte-base`;
  const rimGradId = `${uid}-metallic-rim`;
  const sheenPrimaryId = `${uid}-specular-primary`;
  const sheenSecondaryId = `${uid}-specular-secondary`;
  const centerMaskGradId = `${uid}-center-mask`;
  const ringMaskId = `${uid}-groove-ring-mask`;
  const offset = (sleeveSize - size) / 2;

  return (
    <motion.div
      data-testid={isCenter ? "home-vinyl-disc" : undefined}
      initial={false}
      animate={{
        x: isCenter ? sleeveSize * (isHovered ? 0.47 : 0.4) : 0,
        opacity: isCenter ? 1 : 0,
        scale: isCenter ? 1 : 0.9,
      }}
      transition={VINYL_SPRING}
      style={{
        position: "absolute",
        top: offset,
        left: offset,
        width: size,
        height: size,
        zIndex: 0,
        pointerEvents: "none",
        willChange: "transform, opacity",
        backfaceVisibility: "hidden",
      }}
      className={`rounded-full transform-gpu overflow-hidden bg-[#0c0c0e] border border-line-strong ${
        isCenter ? "shadow-stage" : ""
      }`}
    >
      {/* Rotating record body: grooves + center label spin ONLY while actively playing */}
      <div
        data-testid={isCenter ? "home-vinyl-rotor" : undefined}
        className={`relative w-full h-full rounded-full flex items-center justify-center ${
          isPlaying ? "vinyl-rotating-active" : ""
        }`}
        style={{ willChange: isPlaying ? "transform" : "auto" }}
      >
        {/* Matte-graphite LP base & concentric micro-grooves */}
        <svg
          viewBox="0 0 320 320"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <defs>
            <radialGradient id={baseGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#16161a" />
              <stop offset="46%" stopColor="#0f0f12" />
              <stop offset="84%" stopColor="#0a0a0c" />
              <stop offset="100%" stopColor="#1a1a1f" />
            </radialGradient>
            <linearGradient id={rimGradId} x1="15%" y1="10%" x2="85%" y2="90%">
              <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
              <stop offset="35%" stopColor="rgba(255,255,255,0.10)" />
              <stop offset="65%" stopColor="rgba(255,255,255,0.08)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0.26)" />
            </linearGradient>
          </defs>

          <circle cx="160" cy="160" r="159" fill={`url(#${baseGradId})`} />

          {/* Crisp metallic outer rim highlight & recessed inner bevel */}
          <circle
            cx="160"
            cy="160"
            r="158.5"
            fill="none"
            stroke={`url(#${rimGradId})`}
            strokeWidth="1.25"
          />
          <circle
            cx="160"
            cy="160"
            r="156.5"
            fill="none"
            stroke="rgba(0,0,0,0.72)"
            strokeWidth="1.6"
          />

          {/* Concentric micro-grooves */}
          {GROOVE_RINGS.map((ring) => (
            <circle
              key={ring.r}
              cx="160"
              cy="160"
              r={ring.r}
              fill="none"
              stroke={`rgba(255,255,255,${ring.opacity})`}
              strokeWidth={ring.width ?? 0.65}
            />
          ))}
        </svg>

        {/* Double-ring center LP record label with subtle bevel & clean spindle hole */}
        <div className="relative w-[38%] h-[38%] rounded-full p-1 bg-[#141418] border border-line-strong shadow-raise flex items-center justify-center">
          <div className="relative w-full h-full rounded-full p-0.5 bg-[#0c0c0f] border border-white/15 flex items-center justify-center">
            <div className="relative w-full h-full rounded-full overflow-hidden border border-white/10">
              <CoverImage
                src={cover}
                alt="label"
                fill
                size="lg"
                sizes="112px"
                className="object-cover"
              />
              {/* Subtle matte paper ring highlight */}
              <div className="absolute inset-0 rounded-full border border-white/15 pointer-events-none" />
            </div>
          </div>

          {/* Crisp machined dark-metallic spindle hole */}
          <div className="absolute inset-0 m-auto w-[18%] h-[18%] rounded-full bg-[#121216] border border-white/25 flex items-center justify-center pointer-events-none">
            <div className="w-1/2 h-1/2 rounded-full bg-surface-base border border-white/30" />
          </div>
        </div>
      </div>

      {/* Static overhead dual-diagonal specular sheen (stays fixed relative to light source, zero animation) */}
      <svg
        viewBox="0 0 320 320"
        aria-hidden="true"
        data-testid={isCenter ? "home-vinyl-sheen" : undefined}
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          {/* Primary diagonal studio reflection (upper-left ↔ lower-right) */}
          <linearGradient id={sheenPrimaryId} x1="10%" y1="10%" x2="90%" y2="90%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="22%" stopColor="rgba(255,255,255,0.03)" />
            <stop offset="35%" stopColor="rgba(255,255,255,0.14)" />
            <stop offset="46%" stopColor="rgba(255,255,255,0.015)" />
            <stop offset="54%" stopColor="rgba(255,255,255,0.015)" />
            <stop offset="65%" stopColor="rgba(255,255,255,0.11)" />
            <stop offset="78%" stopColor="rgba(255,255,255,0.025)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          {/* Secondary balanced cross-diagonal soft reflection (upper-right ↔ lower-left) */}
          <linearGradient id={sheenSecondaryId} x1="90%" y1="12%" x2="10%" y2="88%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="28%" stopColor="rgba(255,255,255,0.065)" />
            <stop offset="47%" stopColor="rgba(255,255,255,0)" />
            <stop offset="53%" stopColor="rgba(255,255,255,0)" />
            <stop offset="72%" stopColor="rgba(255,255,255,0.055)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          <radialGradient id={centerMaskGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0,0,0,0)" />
            <stop offset="37%" stopColor="rgba(0,0,0,0)" />
            <stop offset="40%" stopColor="rgba(255,255,255,1)" />
            <stop offset="100%" stopColor="rgba(255,255,255,1)" />
          </radialGradient>
          <mask id={ringMaskId}>
            <rect width="320" height="320" fill={`url(#${centerMaskGradId})`} />
          </mask>
        </defs>
        <g mask={`url(#${ringMaskId})`}>
          <circle cx="160" cy="160" r="158" fill={`url(#${sheenPrimaryId})`} />
          <circle cx="160" cy="160" r="158" fill={`url(#${sheenSecondaryId})`} />
        </g>
      </svg>
    </motion.div>
  );
};
