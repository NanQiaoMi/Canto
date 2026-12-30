import { isOldTimeRule } from "@/lib/smart-playlist/ruleEngine";
import type { SmartPlaylistRule } from "@/store/smartPlaylistStore";

export type SmartPlaylistRuleField = SmartPlaylistRule["field"];
export type SmartPlaylistRuleOperator = SmartPlaylistRule["operator"];
export type SmartPlaylistRuleDraft = Omit<SmartPlaylistRule, "id">;

export interface SmartPlaylistRuleOption<T extends string> {
  value: T;
  label: string;
}

export const SMART_PLAYLIST_FIELD_OPTIONS: SmartPlaylistRuleOption<SmartPlaylistRuleField>[] = [
  { value: "title", label: "歌名" },
  { value: "artist", label: "歌手" },
  { value: "album", label: "专辑" },
  { value: "genre", label: "流派" },
  { value: "duration", label: "时长（秒）" },
  { value: "playCount", label: "播放次数" },
  { value: "addedTime", label: "添加时间" },
  { value: "emotion", label: "情绪" },
];

export const SMART_PLAYLIST_OPERATOR_OPTIONS: SmartPlaylistRuleOption<SmartPlaylistRuleOperator>[] =
  [
    { value: "contains", label: "包含" },
    { value: "equals", label: "等于" },
    { value: "notContains", label: "不包含" },
    { value: "notEquals", label: "不等于" },
    { value: "greaterThan", label: "大于" },
    { value: "lessThan", label: "小于" },
    { value: "inQuadrant", label: "是" },
  ];

export const DEFAULT_SMART_PLAYLIST_RULE_DRAFT: SmartPlaylistRuleDraft = {
  field: "artist",
  operator: "contains",
  value: "",
};

export function isNumericField(field: SmartPlaylistRuleField): boolean {
  return field === "duration" || field === "playCount" || field === "addedTime";
}

export function canUseSmartPlaylistOperator(
  field: SmartPlaylistRuleField,
  operator: SmartPlaylistRuleOperator
): boolean {
  if (field === "emotion") return operator === "inQuadrant";
  if (field === "addedTime") return operator === "lessThan" || operator === "greaterThan";
  if (isNumericField(field)) {
    return (
      operator === "equals" ||
      operator === "notEquals" ||
      operator === "greaterThan" ||
      operator === "lessThan"
    );
  }

  return (
    operator === "contains" ||
    operator === "equals" ||
    operator === "notContains" ||
    operator === "notEquals"
  );
}

export function normalizeSmartPlaylistOperator(
  field: SmartPlaylistRuleField,
  operator: SmartPlaylistRuleOperator
): SmartPlaylistRuleOperator {
  if (canUseSmartPlaylistOperator(field, operator)) return operator;
  if (field === "emotion") return "inQuadrant";
  if (field === "addedTime") return "lessThan";
  if (isNumericField(field)) return "greaterThan";
  return "contains";
}

export function normalizeSmartPlaylistRuleValue(
  field: SmartPlaylistRuleField,
  value: string | number
): string | number {
  if (isNumericField(field)) return Number(value || 0);
  return value;
}

export function getSmartPlaylistOperatorOptions(
  field: SmartPlaylistRuleField
): SmartPlaylistRuleOption<SmartPlaylistRuleOperator>[] {
  return SMART_PLAYLIST_OPERATOR_OPTIONS.filter((operator) =>
    canUseSmartPlaylistOperator(field, operator.value)
  ).map((operator) => ({ ...operator, label: operatorLabel(field, operator.value) }));
}

/** 时间说「最近」「早于」，别的说「大于」「小于」 */
function operatorLabel(field: SmartPlaylistRuleField, operator: SmartPlaylistRuleOperator): string {
  if (field === "addedTime" && operator === "lessThan") return "最近";
  if (field === "addedTime" && operator === "greaterThan") return "早于";
  return SMART_PLAYLIST_OPERATOR_OPTIONS.find(({ value }) => value === operator)?.label ?? operator;
}

/** 一条规则怎么念：前半句是比什么，后半句是比的那个数 */
export function describeSmartPlaylistRule({
  field,
  operator,
  value,
}: SmartPlaylistRuleDraft): [what: string, value: string] {
  const name =
    SMART_PLAYLIST_FIELD_OPTIONS.find((option) => option.value === field)?.label ?? field;
  if (field !== "addedTime") return [`${name} ${operatorLabel(field, operator)}`, String(value)];
  if (isOldTimeRule(Number(value))) {
    const how = operator === "greaterThan" ? "晚于" : operator === "lessThan" ? "早于" : "";
    return [`${name} ${how}`.trim(), new Date(Number(value)).toLocaleDateString("zh-CN")];
  }
  const when = operator === "greaterThan" ? `${value} 天前` : `${value} 天`;
  return [`${name} ${operatorLabel(field, operator)}`, when];
}

export function buildSmartPlaylistRule(
  id: string,
  draft: SmartPlaylistRuleDraft
): SmartPlaylistRule {
  return {
    id,
    field: draft.field,
    operator: normalizeSmartPlaylistOperator(draft.field, draft.operator),
    value: normalizeSmartPlaylistRuleValue(draft.field, draft.value),
  };
}
