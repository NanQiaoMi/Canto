/** 提示太多时收掉最旧的。成就不占名额：它在顶栏里，不和别的提示挤，也不该把「撤销」挤掉 */
export function keepRecent<T extends { variant?: string }>(toasts: T[], max: number): T[] {
  let extra = toasts.filter(({ variant }) => variant !== "achievement").length - max;
  if (extra <= 0) return toasts;
  return toasts.filter(({ variant }) => variant === "achievement" || extra-- <= 0);
}
