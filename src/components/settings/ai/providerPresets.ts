import { ProviderPreset } from "./types";

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: "deepseek",
    name: "DeepSeek 深度求索",
    category: "domestic",
    description: "深度求索的官方接口",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    recommendedModels: ["deepseek-chat", "deepseek-reasoner"],
    tags: ["深度思考", "高性价比", "国产之光"],
    docUrl: "https://platform.deepseek.com",
    accentColor: "#0066ff",
  },
  {
    id: "sensenova",
    name: "SenseNova 商汤日日新",
    category: "domestic",
    description: "商汤的官方接口，一把密钥能用好几家的模型",
    baseUrl: "https://token.sensenova.cn/v1",
    defaultModel: "sensenova-6.8-flash-lite",
    recommendedModels: [
      "sensenova-6.8-flash-lite",
      "deepseek-v4-pro",
      "deepseek-v4-flash",
      "glm-5.2",
      "kimi-k3",
    ],
    tags: ["极速响应", "多模型矩阵", "商汤科技"],
    docUrl: "https://platform.sensenova.cn",
    accentColor: "#00b96b",
  },
  {
    id: "siliconflow",
    name: "SiliconFlow 硅基流动",
    category: "domestic",
    description: "一处能用很多开源模型",
    baseUrl: "https://api.siliconflow.cn/v1",
    defaultModel: "deepseek-ai/DeepSeek-V3",
    recommendedModels: [
      "deepseek-ai/DeepSeek-V3",
      "deepseek-ai/DeepSeek-R1",
      "Qwen/Qwen2.5-72B-Instruct",
      "meta-llama/Meta-Llama-3.1-70B-Instruct",
    ],
    tags: ["极速推理", "模型聚合", "开箱即用"],
    docUrl: "https://siliconflow.cn",
    accentColor: "#7c3aed",
  },
  {
    id: "qwen",
    name: "Qwen 通义千问",
    category: "domestic",
    description: "阿里云的官方接口",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-max-latest",
    recommendedModels: ["qwen-max-latest", "qwen-plus", "qwen-turbo"],
    tags: ["阿里达摩院", "综合实力", "百万长文"],
    docUrl: "https://help.aliyun.com/zh/dashscope",
    accentColor: "#ff6a00",
  },
  {
    id: "moonshot",
    name: "Moonshot Kimi 月之暗面",
    category: "domestic",
    description: "月之暗面的官方接口",
    baseUrl: "https://api.moonshot.cn/v1",
    defaultModel: "moonshot-v1-8k",
    recommendedModels: ["moonshot-v1-8k", "moonshot-v1-32k", "moonshot-v1-128k"],
    tags: ["超长上下文", "Kimi", "无损记忆"],
    docUrl: "https://platform.moonshot.cn",
    accentColor: "#10a37f",
  },
  {
    id: "zhipu",
    name: "Zhipu GLM 智谱清言",
    category: "domestic",
    description: "智谱的官方接口",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "glm-4-plus",
    recommendedModels: ["glm-4-plus", "glm-4-air", "glm-4-flash"],
    tags: ["清华系", "高并发", "GLM4"],
    docUrl: "https://open.bigmodel.cn",
    accentColor: "#2563eb",
  },
  {
    id: "openai",
    name: "OpenAI",
    category: "global",
    description: "OpenAI 的官方接口",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
    recommendedModels: ["gpt-4o", "gpt-4o-mini", "o3-mini", "o1-preview", "gpt-4-turbo"],
    tags: ["行业标杆", "GPT-4o", "旗舰推理"],
    docUrl: "https://platform.openai.com",
    accentColor: "#10a37f",
  },
  {
    id: "claude",
    name: "Anthropic Claude",
    category: "global",
    description: "Anthropic 的官方接口",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-3-5-sonnet-20241022",
    recommendedModels: [
      "claude-3-5-sonnet-20241022",
      "claude-3-5-haiku-20241022",
      "claude-3-opus-20240229",
    ],
    tags: ["人文艺术", "Sonnet 3.5", "代码天花板"],
    docUrl: "https://docs.anthropic.com",
    accentColor: "#d97706",
  },
  {
    id: "gemini",
    name: "Google Gemini",
    category: "global",
    description: "Google 的官方接口",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.0-flash",
    recommendedModels: [
      "gemini-2.0-flash",
      "gemini-2.0-pro-exp-02-05",
      "gemini-1.5-pro",
      "gemini-1.5-flash",
    ],
    tags: ["Google AI", "极速推理", "多模态"],
    docUrl: "https://ai.google.dev",
    accentColor: "#4285f4",
  },
  {
    id: "groq",
    name: "Groq LPU",
    category: "global",
    description: "主打回答速度，跑的是开源模型",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    recommendedModels: [
      "llama-3.3-70b-versatile",
      "deepseek-r1-distill-llama-70b",
      "mixtral-8x7b-32768",
    ],
    tags: ["超光速", "LPU芯片", "极速生成"],
    docUrl: "https://console.groq.com",
    accentColor: "#f97316",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    category: "global",
    description: "一把密钥转接很多家的模型",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "deepseek/deepseek-r1",
    recommendedModels: [
      "deepseek/deepseek-r1",
      "anthropic/claude-3.5-sonnet",
      "meta-llama/llama-3.3-70b-instruct",
      "openai/gpt-4o",
    ],
    tags: ["全球聚合", "智能路由", "降级保护"],
    docUrl: "https://openrouter.ai",
    accentColor: "#6366f1",
  },
  {
    id: "ollama",
    name: "Ollama 本地运行",
    category: "local",
    description: "在自己电脑上跑模型，不用联网",
    baseUrl: "http://localhost:11434/v1",
    defaultModel: "llama3.2:latest",
    recommendedModels: ["llama3.2:latest", "deepseek-r1:7b", "qwen2.5:7b", "mistral:latest"],
    tags: ["本地私有", "零数据上传", "离线运行"],
    docUrl: "https://ollama.com",
    accentColor: "#ffffff",
  },
  {
    id: "lmstudio",
    name: "LM Studio",
    category: "local",
    description: "在自己电脑上跑模型，带操作界面",
    baseUrl: "http://localhost:1234/v1",
    defaultModel: "local-model",
    recommendedModels: ["local-model"],
    tags: ["本地 GUI", "GGUF", "硬件加速"],
    docUrl: "https://lmstudio.ai",
    accentColor: "#38bdf8",
  },
  {
    id: "custom",
    name: "自定义",
    category: "custom",
    description: "自己填地址，只要是 OpenAI 那种接口都行",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
    recommendedModels: ["gpt-4o", "deepseek-chat"],
    tags: ["通用兼容", "私有中转", "自由定制"],
    accentColor: "#a855f7",
  },
];

export function findPresetById(providerId?: string): ProviderPreset | undefined {
  if (!providerId) return undefined;
  return PROVIDER_PRESETS.find((p) => p.id === providerId);
}

export function detectProviderFromUrl(url: string): ProviderPreset {
  const lower = url.toLowerCase();
  if (lower.includes("deepseek")) return PROVIDER_PRESETS[0];
  if (lower.includes("sensenova")) return PROVIDER_PRESETS[1];
  if (lower.includes("siliconflow")) return PROVIDER_PRESETS[2];
  if (lower.includes("dashscope") || lower.includes("aliyuncs") || lower.includes("qwen"))
    return PROVIDER_PRESETS[3];
  if (lower.includes("moonshot") || lower.includes("kimi")) return PROVIDER_PRESETS[4];
  if (lower.includes("bigmodel") || lower.includes("zhipu")) return PROVIDER_PRESETS[5];
  if (lower.includes("openai.com")) return PROVIDER_PRESETS[6];
  if (lower.includes("anthropic.com") || lower.includes("claude")) return PROVIDER_PRESETS[7];
  if (lower.includes("googleapis.com") || lower.includes("gemini")) return PROVIDER_PRESETS[8];
  if (lower.includes("groq.com")) return PROVIDER_PRESETS[9];
  if (lower.includes("openrouter.ai")) return PROVIDER_PRESETS[10];
  if (lower.includes("11434") || lower.includes("ollama")) return PROVIDER_PRESETS[11];
  if (lower.includes("1234") || lower.includes("lmstudio")) return PROVIDER_PRESETS[12];
  return PROVIDER_PRESETS[13]; // Custom
}
