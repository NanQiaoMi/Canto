import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAIStore } from "@/store/aiStore";
import { useEmotionStore } from "@/store/emotionStore";
import { useKnowledgeStore } from "@/store/knowledgeStore";
import { useUIStore } from "@/store/uiStore";
import { useToastStore } from "@/store/toastStore";

vi.mock("framer-motion", async () => {
  const React = await import("react");
  type MotionProps = {
    children?: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
    title?: string;
    disabled?: boolean;
    onClick?: React.MouseEventHandler<HTMLElement>;
    whileHover?: unknown;
    whileTap?: unknown;
    initial?: unknown;
    animate?: unknown;
    exit?: unknown;
    transition?: unknown;
  };

  const MotionButton = ({
    whileHover: _whileHover,
    whileTap: _whileTap,
    initial: _initial,
    animate: _animate,
    exit: _exit,
    transition: _transition,
    ...props
  }: MotionProps) => React.createElement("button", props);

  const MotionDiv = ({
    whileHover: _whileHover,
    whileTap: _whileTap,
    initial: _initial,
    animate: _animate,
    exit: _exit,
    transition: _transition,
    ...props
  }: MotionProps) => React.createElement("div", props);

  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    motion: {
      button: MotionButton,
      div: MotionDiv,
    },
  };
});

const initialAIState = useAIStore.getInitialState();
const initialEmotionState = useEmotionStore.getInitialState();
const initialKnowledgeState = useKnowledgeStore.getInitialState();
const initialUIState = useUIStore.getInitialState();
const initialToastState = useToastStore.getState();

describe("DNAJournal", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    useAIStore.setState(initialAIState, true);
    useEmotionStore.setState(initialEmotionState, true);
    useKnowledgeStore.setState(initialKnowledgeState, true);
    useUIStore.setState(initialUIState, true);
    useToastStore.setState(initialToastState, true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reports a copy only when the clipboard write succeeded", async () => {
    const { DNAJournalPanel } = await import("./DNAJournal");
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error());
    vi.stubGlobal(
      "navigator",
      Object.assign(Object.create(navigator), { clipboard: { writeText } })
    );
    useKnowledgeStore.setState({
      dnaJournal: {
        archetype: "夜行者",
        motto: "听见夜色",
        genre: "Jazz",
        description: "偏爱慢板",
      },
    } as Partial<ReturnType<typeof useKnowledgeStore.getState>>);
    await act(async () => root.render(<DNAJournalPanel isOpen onClose={() => undefined} />));
    const share = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "复制"
    );
    const lastToast = () => useToastStore.getState().toasts.at(-1);

    await act(async () => share?.click());
    expect(writeText.mock.calls[0][0]).toContain("夜行者");
    expect(writeText.mock.calls[0][0]).toContain("偏爱慢板");
    expect(lastToast()).toMatchObject({ type: "success" });

    await act(async () => share?.click());
    expect(lastToast()).toMatchObject({ type: "error" });
    vi.unstubAllGlobals();
  });

  it("renders as a dialog only while open, and closes from the backdrop", async () => {
    const { DNAJournalPanel } = await import("./DNAJournal");
    const onClose = vi.fn();

    await act(async () => root.render(<DNAJournalPanel isOpen={false} onClose={onClose} />));
    expect(container.innerHTML).toBe("");

    await act(async () => root.render(<DNAJournalPanel isOpen onClose={onClose} />));
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.textContent).toContain("听歌报告");
    await act(async () => dialog?.click());
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => container.querySelector<HTMLElement>('[aria-hidden="true"]')?.click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders readable empty-state copy and reports disabled AI clearly", async () => {
    const { DNAJournalPanel } = await import("./DNAJournal");
    useAIStore.getState().setEnabled(false);

    await act(async () => {
      root.render(<DNAJournalPanel isOpen onClose={() => undefined} />);
    });

    expect(container.textContent).toContain("听歌报告");
    expect(container.textContent).toContain("还没有写过");

    const generateButton = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "写一份"
    );

    await act(async () => {
      generateButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    const toasts = useToastStore.getState().toasts;
    expect(toasts[toasts.length - 1]).toMatchObject({
      message: "AI 现在是关着的，先去 AI 设置里打开",
      type: "warning",
    });
  });
});
