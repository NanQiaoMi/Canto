import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const motionProps = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const reduced = vi.hoisted(() => ({ value: false }));
vi.mock("framer-motion", () => ({
  useReducedMotion: () => reduced.value,
  motion: {
    div: (props: Record<string, unknown>) => {
      motionProps.push(props);
      return null;
    },
  },
}));

import { VisualizationProgressBar } from "./VisualizationProgressBar";

const loops = (isShown: boolean, isReduced: boolean) => {
  motionProps.length = 0;
  reduced.value = isReduced;
  renderToStaticMarkup(
    <VisualizationProgressBar
      currentTime={10}
      duration={60}
      bufferedRanges={[]}
      onSeek={() => {}}
      isShown={isShown}
    />
  );
  return motionProps.filter(
    (props) => (props.transition as { repeat?: number } | undefined)?.repeat === Infinity
  ).length;
};

it("只有可视化页露着、又没要求减少动态效果时，进度条才一直动", () => {
  expect(loops(true, false)).toBe(2);
  expect(loops(false, false)).toBe(0);
  expect(loops(true, true)).toBe(0);
});
