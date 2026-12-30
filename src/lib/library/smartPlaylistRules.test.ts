import { describe, expect, it } from "vitest";
import {
  buildSmartPlaylistRule,
  describeSmartPlaylistRule,
  getSmartPlaylistOperatorOptions,
  normalizeSmartPlaylistOperator,
  normalizeSmartPlaylistRuleValue,
} from "./smartPlaylistRules";

describe("smartPlaylistRules", () => {
  it("limits text fields to text operators", () => {
    expect(getSmartPlaylistOperatorOptions("artist").map((operator) => operator.value)).toEqual([
      "contains",
      "equals",
      "notContains",
      "notEquals",
    ]);
  });

  it("添加时间说「最近几天」「早于几天前」", () => {
    expect(
      getSmartPlaylistOperatorOptions("addedTime")
        .map(({ label }) => label)
        .sort()
    ).toEqual(["早于", "最近"].sort());
    const say = (operator: "lessThan" | "greaterThan", value: number) =>
      describeSmartPlaylistRule({ field: "addedTime", operator, value }).join(" ");
    expect(say("lessThan", 7)).toBe("添加时间 最近 7 天");
    expect(say("greaterThan", 30)).toBe("添加时间 早于 30 天前");
    expect(say("greaterThan", new Date(2026, 0, 2).getTime())).toContain("添加时间 晚于 2026");
    expect(
      describeSmartPlaylistRule({ field: "duration", operator: "lessThan", value: 90 }).join(" ")
    ).toBe("时长（秒） 小于 90");
  });

  it("normalizes invalid operators when the field changes", () => {
    expect(normalizeSmartPlaylistOperator("duration", "contains")).toBe("greaterThan");
    expect(normalizeSmartPlaylistOperator("emotion", "equals")).toBe("inQuadrant");
    expect(normalizeSmartPlaylistOperator("title", "greaterThan")).toBe("contains");
  });

  it("converts numeric rule values while preserving text values", () => {
    expect(normalizeSmartPlaylistRuleValue("playCount", "12")).toBe(12);
    expect(normalizeSmartPlaylistRuleValue("duration", "")).toBe(0);
    expect(normalizeSmartPlaylistRuleValue("genre", "Synthpop")).toBe("Synthpop");
  });

  it("builds a normalized rule object from editor draft state", () => {
    expect(
      buildSmartPlaylistRule("rule-1", {
        field: "playCount",
        operator: "contains",
        value: "5",
      })
    ).toEqual({
      id: "rule-1",
      field: "playCount",
      operator: "greaterThan",
      value: 5,
    });
  });
});
