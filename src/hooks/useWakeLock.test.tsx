import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWakeLock } from "./useWakeLock";

class Lock extends EventTarget {
  released = false;
  release = vi.fn(async () => {
    this.released = true;
    this.dispatchEvent(new Event("release"));
  });
}

let host: HTMLDivElement;
let root: Root;
let visibility: DocumentVisibilityState;
let locks: Lock[];
const request = vi.fn();

function Probe({ isActive }: { isActive: boolean }) {
  return <>{useWakeLock(isActive)}</>;
}
const render = (isActive: boolean) => act(async () => root.render(<Probe isActive={isActive} />));
const show = (next: DocumentVisibilityState) =>
  act(async () => {
    visibility = next;
    document.dispatchEvent(new Event("visibilitychange"));
  });
const provide = (value: unknown) =>
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value });

beforeEach(() => {
  visibility = "visible";
  locks = [];
  request.mockReset().mockImplementation(async () => {
    const lock = new Lock();
    locks.push(lock);
    return lock;
  });
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  provide({ request });
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  Reflect.deleteProperty(navigator, "wakeLock");
  vi.restoreAllMocks();
});

describe("useWakeLock", () => {
  it("开着才要，关掉就还", async () => {
    await render(false);
    expect(host.textContent).toBe("off");
    expect(request).not.toHaveBeenCalled();
    await render(true);
    expect(host.textContent).toBe("on");
    await render(false);
    expect(host.textContent).toBe("off");
    expect(locks[0].release).toHaveBeenCalledOnce();
  });

  it("切走被收回，回来再要一次", async () => {
    await render(true);
    visibility = "hidden";
    await act(async () => locks[0].release());
    expect(host.textContent).toBe("off");
    await show("visible");
    expect(request).toHaveBeenCalledTimes(2);
    expect(host.textContent).toBe("on");
  });

  it("人在看时被系统收走，要说没给", async () => {
    await render(true);
    await act(async () => locks[0].release());
    expect(host.textContent).toBe("refused");
  });

  it("浏览器没有这个功能或拒绝时不报错", async () => {
    request.mockRejectedValue(new DOMException("no", "NotAllowedError"));
    await render(true);
    expect(host.textContent).toBe("refused");
    await render(false);
    provide(undefined);
    await render(true);
    expect(host.textContent).toBe("unsupported");
  });

  it("还没要到就关了，要到后马上还", async () => {
    let give!: (lock: Lock) => void;
    request.mockReturnValue(new Promise<Lock>((resolve) => (give = resolve)));
    await render(true);
    await act(async () => root.render(null));
    const lock = new Lock();
    await act(async () => give(lock));
    expect(lock.release).toHaveBeenCalledOnce();
  });

  it("要的时候切走又回来，这次作废就再要一次", async () => {
    let give!: (lock: Lock) => void;
    request.mockReturnValueOnce(new Promise<Lock>((resolve) => (give = resolve)));
    await render(true);
    await show("hidden");
    await show("visible");
    expect(request).toHaveBeenCalledTimes(1);
    const stale = new Lock();
    stale.released = true;
    await act(async () => give(stale));
    expect(request).toHaveBeenCalledTimes(2);
    expect(host.textContent).toBe("on");
  });
});
