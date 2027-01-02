import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountPlace } from "@/store/actions/accountActions";
import { usePanelStore } from "@/store/panelStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import { SourceList } from "./SourceList";

const script = {
  id: "mine",
  name: "测试用长标题扩展音源",
  author: "测试作者",
  version: "1.0.0",
  description: "作者写的说明",
  enabled: true,
  lastUpdated: 0,
  supportedActions: ["search" as const],
};

let container: HTMLDivElement;
let root: Root;

async function render(props: Partial<React.ComponentProps<typeof SourceList>> = {}) {
  await act(async () =>
    root.render(
      <SourceList
        isTesting={false}
        message={null}
        onTest={() => undefined}
        isLoading={false}
        error={null}
        onRetry={() => undefined}
        {...props}
      />
    )
  );
}
const button = (name: string) =>
  [...container.querySelectorAll<HTMLElement>("button")].find(
    (item) => (item.getAttribute("aria-label") ?? item.textContent) === name
  );
const click = (name: string) => act(async () => button(name)!.click());

beforeEach(() => {
  localStorage.clear();
  useSourceConfigStore.getState().resetToDefaults();
  useSourceConfigStore.setState({ lxScripts: [script], isManagementModalOpen: true });
  useUserAccountStore.setState(useUserAccountStore.getInitialState(), true);
  usePanelStore.setState(usePanelStore.getInitialState(), true);
  accountPlace.set(null);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("音源列表", () => {
  it("平台、本地音乐、洛雪脚本都在一张列表里，名字不用存着的旧名字", async () => {
    const { sources } = useSourceConfigStore.getState();
    useSourceConfigStore.setState({
      sources: { ...sources, local: { ...sources.local, name: "本地母带" } },
    });
    await render();
    const names = [...container.querySelectorAll("li b")].map((item) => item.textContent);
    expect(names).toEqual([
      "网易云音乐",
      "QQ 音乐",
      "酷狗音乐",
      "酷我音乐",
      "汽水音乐",
      "本地音乐",
      "用洛雪脚本找歌",
      script.name,
    ]);
  });

  it("没登录的平台没有开关，点去登录直接到那个平台", async () => {
    await render();
    expect(button("QQ 音乐开关")).toBeUndefined();
    await click("去登录QQ 音乐");
    expect(accountPlace.get()).toBe("qq");
    expect(usePanelStore.getState().panels.accountCenter).toBe(true);
    expect(useSourceConfigStore.getState().isManagementModalOpen).toBe(false);
  });

  it("登录了的平台能开关、能填接口地址，没接上的音质和先后不摆出来", async () => {
    useUserAccountStore.setState({ qqUser: { loggedIn: true } });
    await render();
    await click("QQ 音乐开关");
    expect(useSourceConfigStore.getState().sources.qq.enabled).toBe(false);
    expect(container.textContent).toContain("关着，搜歌时不去找");
    await click("QQ 音乐的设置");
    expect(container.querySelector('input[type="url"]')).not.toBeNull();
    expect(container.querySelector('input[type="number"]')).toBeNull();
    expect(container.querySelector("select")).toBeNull();
  });

  it("脚本能开关，删除前先问一句", async () => {
    await render();
    await click(`${script.name}开关`);
    expect(useSourceConfigStore.getState().lxScripts[0].enabled).toBe(false);
    await click(`${script.name}的详情`);
    expect(container.textContent).toContain("作者写的说明");
    await click("删除");
    expect(useSourceConfigStore.getState().lxScripts).toHaveLength(1);
    await click("删除这个脚本");
    expect(useSourceConfigStore.getState().lxScripts).toHaveLength(0);
  });

  it("自带的脚本没读到时说原因、能重试，列表照常在", async () => {
    const onRetry = vi.fn();
    await render({ error: "服务器没有回应", onRetry });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("服务器没有回应");
    expect(container.textContent).toContain("网易云音乐");
    await click("重试");
    expect(onRetry).toHaveBeenCalled();
  });

  it("添加脚本：没填名字不能保存，填了就进列表", async () => {
    await render();
    await click("添加脚本");
    const save = button("保存并打开") as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    const input = container.querySelector<HTMLInputElement>('input[placeholder="例如 六音"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        "我的脚本"
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("保存并打开");
    expect(useSourceConfigStore.getState().lxScripts.at(-1)?.name).toBe("我的脚本");
    expect(container.querySelector("form")).toBeNull();
  });

  it("一个音源都没有时能恢复默认", async () => {
    useSourceConfigStore.setState({ sources: {} as never });
    await render();
    await click("恢复默认");
    expect(container.textContent).toContain("网易云音乐");
  });
});
