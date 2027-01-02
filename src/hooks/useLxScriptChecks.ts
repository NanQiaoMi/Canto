import { useSyncExternalStore } from "react";
import { LXRunner, type LxScriptCheck } from "@/lib/sources/lxRunner";
import type { LXCustomScript } from "@/types/sourceConfig";

/** 洛雪脚本的试连接结果。只在这次打开期间有效：服务器随时会变，存下来反而误导人。 */
export interface LxScriptCheckState {
  running: boolean;
  result: LxScriptCheck | null;
}

const PARALLEL_CHECKS = 2;
let checks: Readonly<Record<string, LxScriptCheckState>> = {};
const listeners = new Set<() => void>();
const EMPTY: Readonly<Record<string, LxScriptCheckState>> = {};

function update(id: string, state: LxScriptCheckState): void {
  checks = { ...checks, [id]: state };
  listeners.forEach((listener) => listener());
}

export async function checkLxScript(script: LXCustomScript): Promise<LxScriptCheck> {
  update(script.id, { running: true, result: checks[script.id]?.result ?? null });
  let result: LxScriptCheck;
  try {
    const code = await LXRunner.ensureScriptContent(script);
    result = code
      ? await LXRunner.checkScript(script.id, code)
      : { success: false, message: "没能读到脚本内容", platforms: [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    result = { success: false, message, platforms: [] };
  }
  update(script.id, { running: false, result });
  return result;
}

export async function checkLxScripts(scripts: readonly LXCustomScript[]): Promise<LxScriptCheck[]> {
  const results: LxScriptCheck[] = [];
  const queue = [...scripts.entries()];
  const work = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      results[item[0]] = await checkLxScript(item[1]);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_CHECKS }, work));
  return results;
}

export function useLxScriptChecks(): Readonly<Record<string, LxScriptCheckState>> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => checks,
    () => EMPTY
  );
}
