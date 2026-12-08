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
  const sheenGradId = `${uid}-specular-sheen`;
  const centerMaskGradId = `${uid}-center-mask`;
  const ringMaskId = `${uid}-groove-ring-mask`;
  const offset = (sleeveSize - size) / 2;

  return (
    <motion.div
      data-testid={isCenter ? "home-vinyl-disc" : undefined}
      initial={false}
      animate={{
        x: isCenter ? (isHovered ? 152 : 130) : 0,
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
      className={`rounded-full transform-gpu overflow-hidden bg-[#0c0c0e] border border-white/15 ${
        isCenter ? "shadow-float" : ""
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
              <stop offset="0%" stopColor="#151518" />
              <stop offset="48%" stopColor="#0f0f12" />
              <stop offset="86%" stopColor="#0b0b0d" />
              <stop offset="100%" stopColor="#16161a" />
            </radialGradient>
          </defs>

          <circle cx="160" cy="160" r="159" fill={`url(#${baseGradId})`} />

          {/* Outer bevel rim */}
          <circle
            cx="160"
            cy="160"
            r="158.5"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="1"
          />
          <circle
            cx="160"
            cy="160"
            r="156.5"
            fill="none"
            stroke="rgba(0,0,0,0.55)"
            strokeWidth="1.5"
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

        {/* Center LP record label (~37% of disc diameter) */}
        <div className="relative w-28 h-28 rounded-full p-1 bg-[#121215] border border-white/15 flex items-center justify-center">
          <div className="relative w-full h-full rounded-full overflow-hidden border border-line">
            <CoverImage
              src={cover}
              alt="label"
              fill
              size="lg"
              sizes="112px"
              className="object-cover"
            />
            {/* Subtle matte paper ring */}
            <div className="absolute inset-0 rounded-full border border-white/10 pointer-events-none" />
          </div>

          {/* Crisp metallic-dark spindle hole */}
          <div className="absolute inset-0 m-auto w-5 h-5 rounded-full bg-[#101013] border border-white/20 flex items-center justify-center pointer-events-none">
            <div className="w-2.5 h-2.5 rounded-full bg-surface-base border border-white/25" />
          </div>
        </div>
      </div>

      {/* Static overhead specular sheen (stays fixed relative to light source, zero animation) */}
      <svg
        viewBox="0 0 320 320"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <linearGradient id={sheenGradId} x1="12%" y1="8%" x2="88%" y2="92%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="32%" stopColor="rgba(255,255,255,0.065)" />
            <stop offset="47%" stopColor="rgba(255,255,255,0.01)" />
            <stop offset="53%" stopColor="rgba(255,255,255,0.01)" />
            <stop offset="68%" stopColor="rgba(255,255,255,0.05)" />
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
        <circle
          cx="160"
          cy="160"
          r="158"
          fill={`url(#${sheenGradId})`}
          mask={`url(#${ringMaskId})`}
        />
      </svg>
    </motion.div>
  );
};
