import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { parseLxScriptMeta } from "@/lib/sources/lx/scriptMeta";

interface BuiltinSourceMeta {
  id: string;
  name: string;
  author: string;
  version: string;
  description: string;
  fileName: string;
  sizeBytes: number;
  defaultEnabled?: boolean;
}

const BUILTIN_LIST: BuiltinSourceMeta[] = [
  {
    id: "exclusive_v5",
    name: "[独家音源] v5.0 (洛雪科技)",
    author: "洛雪科技",
    version: "5.0.0",
    description: "官方最新 v5.0 逆向音源，支持全网主流平台母带与 Hi-Res 24bit 直链",
    fileName: "exclusive_v5.js",
    sizeBytes: 62829,
  },
  {
    id: "aggregate_special_v9",
    name: "全豆要[聚合音源] 9.3特供版",
    author: "全豆要 / DeepSeek优化",
    version: "9.3.0",
    description: "聚合 星海/溯音/念心/长青/汽水VIP 等多链路自动回退",
    fileName: "aggregate_special_v9.js",
    sizeBytes: 31037,
  },
  {
    id: "yecao_v1",
    name: "野草🌾 音源",
    author: "野草",
    version: "1.0.0",
    description: "野草专属 API 节点，支持 wy/tx/kw/kg 128k/320k/flac 解析",
    fileName: "yecao_v1.js",
    sizeBytes: 7155,
  },
  {
    id: "yehua_v1",
    name: "野花🌷 音源",
    author: "野花",
    version: "1.0.0",
    description: "野花专属 API 节点，全网主流曲库高品质音源直链解析",
    fileName: "yehua_v1.js",
    sizeBytes: 7452,
  },
  {
    id: "exclusive_v4",
    name: "[独家音源] v4.0 (洛雪科技)",
    author: "洛雪科技",
    version: "4.0.0",
    description: "独家 v4.0 逆向音源，支持全平台 (wy/tx/kg/kw/mg) 无损母带",
    fileName: "exclusive_v4.js",
    sizeBytes: 114852,
    defaultEnabled: false,
  },
];

const SOURCES_DIR = path.join(process.cwd(), "src", "data", "lx_sources");

/**
 * 用户放在本机的脚本清单（import_*.json）。脚本里常带作者的密钥，不进仓库，
 * 所以只在运行时读取，没有就跳过。
 */
function readImportedSources(): BuiltinSourceMeta[] {
  try {
    return fs
      .readdirSync(SOURCES_DIR)
      .filter((name) => /^import_\w+\.json$/.test(name))
      .flatMap((name) => JSON.parse(fs.readFileSync(path.join(SOURCES_DIR, name), "utf-8")))
      .filter((item: BuiltinSourceMeta) => /^[\w-]+\.js$/.test(item?.fileName ?? ""));
  } catch (error) {
    console.warn("[sources/builtin] 没能读取导入的脚本清单:", error);
    return [];
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  const allSources = [...BUILTIN_LIST, ...readImportedSources()];

  if (id) {
    const item = allSources.find((s) => s.id === id);
    if (!item) {
      return NextResponse.json({ code: 404, message: "Source not found" }, { status: 404 });
    }

    const filePath = path.join(SOURCES_DIR, item.fileName);
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, "utf-8");
        return NextResponse.json({
          code: 200,
          source: item,
          content,
        });
      }
    } catch (e) {
      return NextResponse.json(
        { code: 500, message: e instanceof Error ? e.message : String(e) },
        { status: 500 }
      );
    }
  }

  // 清单只给说明，不带脚本内容（合计超过 1.7 MB），用到哪个再按 id 读
  const sources = allSources.map((item) => {
    const filePath = path.join(SOURCES_DIR, item.fileName);
    let content = "";
    try {
      if (fs.existsSync(filePath)) {
        content = fs.readFileSync(filePath, "utf-8");
      }
    } catch {
      // ignore
    }
    if (!content || item.version) return item;
    // 导入的脚本没填版本和作者，名字也不全，用脚本自己写的
    const meta = parseLxScriptMeta(content);
    return {
      ...item,
      name: meta.name || item.name,
      version: meta.version.replace(/^v/i, ""),
      author: meta.author,
      description: meta.description || item.description,
    };
  });

  return NextResponse.json({
    code: 200,
    sources,
  });
}
