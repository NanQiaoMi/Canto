import { indexedDbStorage } from "@/lib/storage/indexedDbStorage";

/**
 * 用户自己贴进来的脚本内容。体积常有几百 KB，不适合放进 localStorage 的音源设置里，
 * 单独存在浏览器数据库；自带脚本和网址脚本随时能重新读取，不存。
 */
const keyOf = (scriptId: string) => `lx_script_code:${scriptId}`;

export async function loadStoredScript(scriptId: string): Promise<string | null> {
  return (await indexedDbStorage.getItem(keyOf(scriptId))) || null;
}

export function saveStoredScript(scriptId: string, code: string): void {
  void indexedDbStorage.setItem(keyOf(scriptId), code);
}

export function removeStoredScript(scriptId: string): void {
  void indexedDbStorage.removeItem(keyOf(scriptId));
}
