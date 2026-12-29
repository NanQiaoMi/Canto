import type { LxScriptInfo } from "./protocol";

const FIELDS = ["name", "description", "version", "author", "homepage"] as const;
const LIMITS: Record<(typeof FIELDS)[number], number> = {
  name: 48,
  description: 120,
  version: 36,
  author: 56,
  homepage: 1024,
};

/** 读脚本开头注释里的 @name、@version 等说明；没写的字段留空。 */
export function parseLxScriptMeta(code: string): Omit<LxScriptInfo, "rawScript"> {
  const header = /^\uFEFF?\s*\/\*[\s\S]+?\*\//.exec(code)?.[0] ?? "";
  const meta = { name: "", description: "", version: "", author: "", homepage: "" };
  for (const line of header.split(/\r?\n/)) {
    const match = /^\s*(?:\/\*+|\*)?\s*@(\w+)\s+(.+?)\s*(?:\*\/)?$/.exec(line);
    const field = FIELDS.find((key) => key === match?.[1]);
    if (match && field && !meta[field]) meta[field] = match[2].trim().slice(0, LIMITS[field]);
  }
  return meta;
}
