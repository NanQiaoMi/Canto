import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SourceHealthSummary, type HealthRow } from "./SourceHealthSummary";

const base: HealthRow[] = [
  { id: "netease", status: "ok" },
  { id: "qq", status: "warn" },
  { id: "kuwo", status: "error" },
];
const render = (sources: HealthRow[], isDiagnosing = false) =>
  renderToStaticMarkup(
    <SourceHealthSummary sources={sources} isDiagnosing={isDiagnosing} onRunDiagnose={() => {}} />
  );

describe("SourceHealthSummary", () => {
  it("只写总数，不把每个平台再列一遍", () => {
    const html = render(base);
    expect(html).toContain("1 个连得上");
    expect(html).toContain("1 个不稳");
    expect(html).toContain("1 个连不上");
    expect(html).not.toContain("data-status");
  });

  it("测的时候说正在测", () => {
    expect(render(base, true)).toContain("正在测");
  });

  it("一个都没测过就直说", () => {
    expect(render([{ id: "netease", status: "idle" }])).toContain("还没测过");
  });
});
