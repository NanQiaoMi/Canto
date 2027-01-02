/**
 * v0 → v1：v0 的「无衬线」实际显示宋体，而且是默认值。
 * 换成真正的黑体后，旧设置改记为「衬线」，用户看到的字体不变。
 */
export function migrateLyricSettings(persisted: unknown): unknown {
  const state = persisted as { fontFamily?: string } | null;
  return state?.fontFamily === "sans-serif" ? { ...state, fontFamily: "serif" } : persisted;
}
