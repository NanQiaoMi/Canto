"use client";

import React, { useMemo } from "react";

interface AIMarkdownRendererProps {
  content: string;
  className?: string;
}

// Global LRU Cache for parsed Markdown AST blocks (Max 200 entries to prevent memory leak)
const AST_CACHE_MAX_SIZE = 200;
const astBlockCache = new Map<string, React.ReactNode[]>();

/**
 * 格式化行内 Markdown（加粗、斜体、代码、书名号歌名高亮）
 */
function renderInlineContent(text: string): React.ReactNode[] {
  // 分词正则：匹配 **粗体**、`代码`、《歌名》、*斜体*
  const regex = /(\*\*.*?\*\*|`.*?`|《.*?》|\*.*?\*)/g;
  const parts = text.split(regex);

  return parts.map((part, index) => {
    if (!part) return null;

    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={index} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code key={index} className="select-all bg-paper px-1">
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("《") && part.endsWith("》") && part.length >= 2) {
      const inner = part.slice(1, -1).replace(/^\*\*|\*\*$/g, "");
      return (
        <span key={index}>
          《<strong>{inner}</strong>》
        </span>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length >= 2) {
      return (
        <em key={index} className="font-semibold not-italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    return part;
  });
}

function sanitizeRawToolCalls(text: string): string {
  if (!text) return "";
  return text
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, "")
    .replace(/<tool_call>/gi, "")
    .replace(/<\/tool_call>/gi, "")
    .replace(
      /<function(?:\s*=\s*|\s+name\s*=\s*["']?)[a-zA-Z0-9_-]+["']?>[\s\S]*?<\/function>/gi,
      ""
    )
    .replace(/<function[\s\S]*?<\/function>/gi, "")
    .replace(/<parameter[\s\S]*?<\/parameter>/gi, "")
    .trim();
}

function parseMarkdownBlocks(content: string): React.ReactNode[] {
  const sanitized = sanitizeRawToolCalls(content);
  if (!sanitized) return [];

  if (astBlockCache.has(sanitized)) {
    return astBlockCache.get(sanitized)!;
  }

  const rawLines = sanitized.split("\n");
  const blocks: React.ReactNode[] = [];

  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();

    // 1. 空行
    if (!trimmed) {
      i++;
      continue;
    }

    // 2. 水平分割线 (--- / ***)
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="my-4 border-line" />);
      i++;
      continue;
    }

    // 3. 标题 (#, ##, ###)
    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h4 key={`h3-${i}`} className="mb-1 mt-3 text-subhead font-bold">
          {renderInlineContent(trimmed.slice(4))}
        </h4>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h3 key={`h2-${i}`} className="mb-1.5 mt-4 text-subhead font-black">
          {renderInlineContent(trimmed.slice(3))}
        </h3>
      );
      i++;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      blocks.push(
        <h2 key={`h1-${i}`} className="mb-2 mt-4 text-title font-black">
          {renderInlineContent(trimmed.slice(2))}
        </h2>
      );
      i++;
      continue;
    }

    // 4. 表格识别 (| col | col |)
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      const tableLines: string[] = [];
      while (
        i < rawLines.length &&
        rawLines[i].trim().startsWith("|") &&
        rawLines[i].trim().endsWith("|")
      ) {
        tableLines.push(rawLines[i].trim());
        i++;
      }

      if (tableLines.length >= 2) {
        const headerCells = tableLines[0]
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim());

        // 过滤掉对齐行 (|---|---|)
        const bodyLines = tableLines.slice(1).filter((l) => !/^[|\s\-:]+$/.test(l));

        blocks.push(
          <div key={`table-${i}`} className="my-3 overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-ink">
                  {headerCells.map((h, hIdx) => (
                    <th key={hIdx} className="whitespace-nowrap py-2 pr-4 font-bold">
                      {renderInlineContent(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {bodyLines.map((rowStr, rIdx) => {
                  const cells = rowStr
                    .slice(1, -1)
                    .split("|")
                    .map((c) => c.trim());
                  return (
                    <tr key={rIdx}>
                      {cells.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 pr-4 align-top">
                          {renderInlineContent(cell)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // 只有一行，不成表格：当普通的一段话，不能再往下多跳一行
      blocks.push(
        <p key={`p-${i}`} className="my-2 break-words leading-relaxed">
          {renderInlineContent(tableLines[0])}
        </p>
      );
      continue;
    }

    // 5. 引用块 / 提示区 (> text 或 💡 / 🎵 开头)
    if (trimmed.startsWith("> ")) {
      blocks.push(
        <div
          key={`quote-${i}`}
          className="my-2 border-l-4 border-line-strong pl-4 leading-relaxed text-soft"
        >
          {renderInlineContent(trimmed.slice(2))}
        </div>
      );
      i++;
      continue;
    }

    // 6. 无序列表 (- / * / •)
    if (/^[-*•]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < rawLines.length && /^[-*•]\s+/.test(rawLines[i].trim())) {
        listItems.push(rawLines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }

      blocks.push(
        <ul
          key={`ul-${i}`}
          className="my-2 list-disc space-y-1 pl-5 leading-relaxed marker:text-spot"
        >
          {listItems.map((item, itemIdx) => (
            <li key={itemIdx}>{renderInlineContent(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // 7. 有序列表 (1. 2. 3.)
    if (/^\d+\.\s+/.test(trimmed)) {
      const orderedItems: string[] = [];
      while (i < rawLines.length && /^\d+\.\s+/.test(rawLines[i].trim())) {
        orderedItems.push(rawLines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }

      blocks.push(
        <ol key={`ol-${i}`} className="my-2 list-decimal space-y-1 pl-6 leading-relaxed">
          {orderedItems.map((item, itemIdx) => (
            <li key={itemIdx}>{renderInlineContent(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // 8. 普通段落
    blocks.push(
      <p key={`p-${i}`} className="my-2 break-words leading-relaxed">
        {renderInlineContent(trimmed)}
      </p>
    );
    i++;
  }

  if (astBlockCache.size >= AST_CACHE_MAX_SIZE) {
    const firstKey = astBlockCache.keys().next().value;
    if (firstKey) astBlockCache.delete(firstKey);
  }
  astBlockCache.set(sanitized, blocks);

  return blocks;
}

/**
 * 将多行文本解析为块级元素（标题、分割线、列表、表格、引用块、段落）
 */
export const AIMarkdownRenderer: React.FC<AIMarkdownRendererProps> = React.memo(
  ({ content, className = "" }) => {
    const blocks = useMemo(() => (content ? parseMarkdownBlocks(content) : null), [content]);
    if (!blocks) return null;
    return <div className={className}>{blocks}</div>;
  }
);

AIMarkdownRenderer.displayName = "AIMarkdownRenderer";
