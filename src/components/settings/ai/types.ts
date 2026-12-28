export type CategoryFilter = "all" | "domestic" | "global" | "local" | "custom";

export const CATEGORY_OPTIONS: readonly (readonly [CategoryFilter, string])[] = [
  ["all", "全部"],
  ["domestic", "国内"],
  ["global", "国外"],
  ["local", "这台电脑上"],
  ["custom", "自定义"],
];

export interface ProviderPreset {
  id: string;
  name: string;
  category: "domestic" | "global" | "local" | "custom";
  description: string;
  baseUrl: string;
  defaultModel: string;
  recommendedModels: string[];
  tags: string[];
  docUrl?: string;
  accentColor: string;
}

export interface PromptPreset {
  id: string;
  title: string;
  description: string;
  systemPrompt: string;
  temperature: number;
}
