/** 测试用：jsdom 没有 TouchEvent，拼一个够用的 */
export function touch(
  target: Element,
  kind: "start" | "move" | "end" | "cancel",
  x: number,
  y: number,
  at: number
): Event {
  const event = new Event(`touch${kind}`, { bubbles: true, cancelable: true });
  const isDown = kind === "start" || kind === "move";
  Object.defineProperty(event, "touches", { value: isDown ? [{ clientX: x, clientY: y }] : [] });
  Object.defineProperty(event, "timeStamp", { value: at });
  target.dispatchEvent(event);
  return event;
}
