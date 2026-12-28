import { readFieldShape } from "./fieldShape";

const setVariable = (name: string, value: string) =>
  document.documentElement.style.setProperty(name, value);

/** 把色块并成左边那条线：去没有色块的页面时收成线，回来时再从线展开 */
export function foldToEdge(clip: string): string {
  const points = clip.slice(clip.indexOf("(") + 1, -1).split(/,\s*/);
  if (points.length !== 4) return clip;
  const [topLeft, , , bottomLeft] = points;
  return `polygon(${[topLeft, topLeft, bottomLeft, bottomLeft].join(", ")})`;
}

/** 色块是裁出来的形状，截图放大会变形，所以量出前后两个形状，由样式从一个推到另一个 */
export function markField(end: "from" | "to"): void {
  const field = [...document.querySelectorAll<HTMLElement>('[data-fly="field"]')].at(-1);
  const { style } = document.documentElement;
  if (field) {
    const { clip, color } = readFieldShape(field);
    setVariable(`--field-${end}`, clip);
    setVariable(`--field-${end}-color`, color);
    if (end === "to" && !style.getPropertyValue("--field-from")) {
      setVariable("--field-from", foldToEdge(clip));
      setVariable("--field-from-color", color);
    }
    return;
  }
  if (end === "from") {
    style.removeProperty("--field-from");
    return;
  }
  setVariable("--field-to", foldToEdge(style.getPropertyValue("--field-from")));
  setVariable("--field-to-color", style.getPropertyValue("--field-from-color"));
}

/** 收圆的圆心放在大唱片上；手机播放页没有唱片，就放在封面上 */
export function markIris(): boolean {
  const center = [
    ...document.querySelectorAll('[data-fly="disc"]'),
    ...document.querySelectorAll('[data-fly="cover"]'),
  ]
    .map((el) => el.getBoundingClientRect())
    .find((box) => box.width > 0);
  const { innerWidth: width, innerHeight: height } = window;
  const x = center ? center.left + center.width / 2 : width / 2;
  const y = center ? center.top + center.height / 2 : height / 2;
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  setVariable("--iris-x", `${x.toFixed(1)}px`);
  setVariable("--iris-y", `${y.toFixed(1)}px`);
  setVariable("--iris-r", `${Math.ceil(radius)}px`);
  return Boolean(center);
}
