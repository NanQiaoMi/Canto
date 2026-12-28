"use client";

import React from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { BarSlider } from "@/components/paper/SideSheet";
import { usePosterV2Store } from "@/store/posterV2Store";
import { ControlGroup, Swatches } from "../PosterControls";

const SHAPES = [
  ["0.5625", "9:16"],
  ["0.75", "3:4"],
  ["1", "1:1"],
] as const;
const COLORS = ["#fa2d48", "#111111", "#4f46e5", "#10b981", "#f59e0b"];

export default function FabricControls() {
  const updateTransform = usePosterV2Store((state) => state.updateTransform);
  const updateGlobal = usePosterV2Store((state) => state.updateGlobal);
  const aspectRatio = usePosterV2Store((state) => state.aspectRatio);
  const primaryColor = usePosterV2Store((state) => state.primaryColor);
  const cover = usePosterV2Store((state) => state.coverTransform);
  const title = usePosterV2Store((state) => state.titleTransform);
  const artist = usePosterV2Store((state) => state.artistTransform);

  return (
    <>
      <ControlGroup title="形状">
        <TextTabs
          label="形状"
          value={String(aspectRatio) as (typeof SHAPES)[number][0]}
          options={SHAPES}
          onChange={(value) => updateGlobal({ aspectRatio: Number(value) })}
        />
      </ControlGroup>
      <ControlGroup title="背景颜色">
        <Swatches
          colors={COLORS}
          value={primaryColor}
          onChange={(color) => updateGlobal({ primaryColor: color })}
        />
      </ControlGroup>
      {(
        [
          ["cover", "封面", cover],
          ["title", "歌名", title],
          ["artist", "歌手", artist],
        ] as const
      ).map(([element, name, transform]) => (
        <ControlGroup key={element} title={name}>
          <BarSlider
            label="左右"
            value={transform.x}
            min={-100}
            max={700}
            display={Math.round(transform.x)}
            onChange={(x) => updateTransform(element, { x })}
          />
          <BarSlider
            label="上下"
            value={transform.y}
            min={-100}
            max={Math.round(600 / aspectRatio)}
            display={Math.round(transform.y)}
            onChange={(y) => updateTransform(element, { y })}
          />
          <BarSlider
            label="大小"
            value={transform.scaleX}
            min={0.1}
            max={3}
            step={0.05}
            display={transform.scaleX.toFixed(2)}
            onChange={(scale) => updateTransform(element, { scaleX: scale, scaleY: scale })}
          />
        </ControlGroup>
      ))}
    </>
  );
}
