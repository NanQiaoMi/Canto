/**
 * 从曲库拿掉的歌先记在这里，等「撤销」过期了才真删。
 * 这几秒里刷新或关掉页面，下次打开时接着删完，歌不会又冒出来。
 */
import { deleteCoversFromCache } from "./coverCache";
import {
  deleteStoredMusics,
  getAllStoredMusic,
  getAllStoredMusicInfo,
  type StoredMusic,
  type StoredMusicInfo,
} from "./localMusicStorage";

const KEY = "canto_pending_removals";
/** 这次打开里还能撤销的，不能提前删 */
const undoable = new Set<string>();

function read(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function write(ids: string[]): void {
  try {
    if (ids.length > 0) localStorage.setItem(KEY, JSON.stringify(ids));
    else localStorage.removeItem(KEY);
  } catch {
    // 记不下来也照样会删，只是这几秒里刷新的话歌还在
  }
}

export function markForRemoval(ids: readonly string[]): void {
  for (const id of ids) undoable.add(id);
  write([...new Set([...read(), ...ids])]);
}

export function keepAfterAll(ids: readonly string[]): void {
  for (const id of ids) undoable.delete(id);
  write(read().filter((id) => !ids.includes(id)));
}

/** 真的从浏览器里删掉；没删成的留着记号，下次打开再试。返回没删成的数量 */
export async function removeNow(ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const gone = new Set(ids);
  try {
    await deleteStoredMusics(ids);
  } catch {
    gone.clear();
  }
  for (const id of ids) undoable.delete(id);
  write(read().filter((id) => !gone.has(id)));
  if (gone.size > 0) await deleteCoversFromCache(ids).catch(() => undefined);
  return ids.length - gone.size;
}

/** 等着删的不列出来。读的这会儿刚好删完的也算，不然会把已经没了的歌列回来 */
async function withoutRemoved<T extends { id: string }>(load: () => Promise<T[]>): Promise<T[]> {
  const before = read();
  const records = await load();
  const hidden = new Set([...before, ...read()]);
  return hidden.size > 0 ? records.filter(({ id }) => !hidden.has(id)) : records;
}

/** 导入页列清单用：不带音频本体 */
export const readLibraryInfos = (): Promise<StoredMusicInfo[]> =>
  withoutRemoved(getAllStoredMusicInfo);

/** 读曲库：先把上次没删完的删完，还没删掉的也不列出来 */
export async function readLibraryRecords(): Promise<StoredMusic[]> {
  await removeNow(read().filter((id) => !undoable.has(id)));
  return withoutRemoved(getAllStoredMusic);
}
