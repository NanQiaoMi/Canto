import { act } from "react";
import type { ImgHTMLAttributes } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearImport } from "@/store/actions/importActions";
import { usePlaylistStore } from "@/store/playlistStore";

type MockImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  fill?: boolean;
};

const mocks = vi.hoisted(() => ({
  getAllStoredMusicInfo: vi.fn(),
  saveMusicFile: vi.fn(),
  deleteStoredMusic: vi.fn(),
  clearAllStoredMusic: vi.fn(),
  associateLyricsWithAudioFiles: vi.fn(),
  readTags: vi.fn(),
}));

vi.mock("next/image", () => ({
  default: ({ fill: _fill, ...props }: MockImageProps) => <img {...props} />,
}));

vi.mock("framer-motion", async () => {
  const React = await import("react");
  type MotionProps = {
    children?: React.ReactNode;
    onClick?: React.MouseEventHandler<HTMLElement>;
    className?: string;
    style?: React.CSSProperties;
  } & Record<string, unknown>;

  const MotionDiv = ({
    animate: _animate,
    exit: _exit,
    initial: _initial,
    transition: _transition,
    ...props
  }: MotionProps) => React.createElement("div", props);

  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    motion: {
      div: MotionDiv,
    },
  };
});

vi.mock("@/services/localMusicStorage", () => ({
  getAllStoredMusicInfo: mocks.getAllStoredMusicInfo,
  saveMusicFile: mocks.saveMusicFile,
  deleteStoredMusic: mocks.deleteStoredMusic,
  clearAllStoredMusic: mocks.clearAllStoredMusic,
}));

vi.mock("@/services/coverCache", () => ({
  getCoverFromCache: vi.fn().mockResolvedValue(null),
  saveCoverToCache: vi.fn().mockResolvedValue(undefined),
  deleteCoverFromCache: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/services/lyricsService", () => ({
  associateLyricsWithAudioFiles: mocks.associateLyricsWithAudioFiles,
}));

vi.mock("jsmediatags", () => ({
  default: {
    read: mocks.readTags,
  },
}));

function createFileList(files: File[]): FileList {
  const fileList = {
    length: files.length,
    item: (index: number) => files[index] ?? null,
  } as unknown as FileList;

  files.forEach((file, index) => {
    Object.defineProperty(fileList, index, {
      configurable: true,
      enumerable: true,
      value: file,
    });
  });

  return fileList;
}

function setInputFiles(input: HTMLInputElement, files: File[]) {
  Object.defineProperty(input, "files", {
    configurable: true,
    value: createFileList(files),
  });
}

const playlistInitialState = usePlaylistStore.getInitialState();

describe("LocalMusicManager", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useRealTimers();
    mocks.getAllStoredMusicInfo.mockReset().mockResolvedValue([]);
    mocks.saveMusicFile.mockReset().mockResolvedValue(undefined);
    mocks.deleteStoredMusic.mockReset().mockResolvedValue(undefined);
    mocks.clearAllStoredMusic.mockReset().mockResolvedValue(undefined);
    mocks.associateLyricsWithAudioFiles.mockReset().mockResolvedValue(new Map());
    mocks.readTags.mockReset().mockImplementation((_file, handlers) => handlers.onError());
    usePlaylistStore.setState(playlistInitialState, true);
    clearImport();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("shows a clear error when selected files contain no supported audio", async () => {
    const { LocalMusicManager } = await import("./LocalMusicManager");

    await act(async () => {
      root.render(<LocalMusicManager />);
    });

    const fileInput = container.querySelector('input[accept*=".mp3"]');
    expect(fileInput).toBeInstanceOf(HTMLInputElement);

    setInputFiles(fileInput as HTMLInputElement, [
      new File(["not music"], "notes.txt", { type: "text/plain" }),
    ]);

    await act(async () => {
      fileInput?.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(container.textContent).toContain("这里面没有能导入的歌");
    expect(container.textContent).toContain("notes.txt");
    expect(mocks.saveMusicFile).not.toHaveBeenCalled();
  });

  it("still imports songs when jsmediatags fails to load", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.resetModules();
    vi.doMock("jsmediatags", () => {
      throw new Error("chunk load failed");
    });

    class FakeAudio {
      duration = 42;

      addEventListener(_event: string, callback: () => void) {
        queueMicrotask(callback);
      }
    }

    vi.stubGlobal("Audio", FakeAudio);

    try {
      const { LocalMusicManager } = await import("./LocalMusicManager");
      await act(async () => {
        root.render(<LocalMusicManager />);
      });

      const fileInput = container.querySelector('input[accept*=".mp3"]');
      expect(fileInput).toBeInstanceOf(HTMLInputElement);
      setInputFiles(fileInput as HTMLInputElement, [
        new File([new Uint8Array([1, 2, 3])], "Artist - Track.mp3", { type: "audio/mpeg" }),
      ]);

      await act(async () => {
        fileInput?.dispatchEvent(new Event("change", { bubbles: true }));
        await vi.waitFor(() => expect(mocks.saveMusicFile).toHaveBeenCalledTimes(1));
      });

      expect(mocks.saveMusicFile).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Track", artist: "Artist", duration: 42 })
      );
      expect(warn).toHaveBeenCalledWith(
        "[musicImport] jsmediatags 加载失败，降级文件名解析",
        expect.any(Error)
      );
      await vi.waitFor(() => expect(container.textContent).toContain("导入了 1 首"));
    } finally {
      vi.doMock("jsmediatags", () => ({
        default: {
          read: mocks.readTags,
        },
      }));
      vi.resetModules();
      vi.unstubAllGlobals();
    }
  });

  it("renders batch summary with successes, skipped duplicates, and failure reasons", async () => {
    const existingBytes = new Uint8Array([10, 20, 30, 40]);
    mocks.getAllStoredMusicInfo.mockResolvedValue([
      {
        id: "existing-1",
        fileData: existingBytes.buffer,
        fileType: "audio/mpeg",
        fileName: "existing.mp3",
        title: "Existing",
        artist: "Library Artist",
        album: "Album",
        duration: 200,
        addedAt: 1700000000000,
      },
    ]);

    const urlToFile = new Map<string, File>();
    let urlCounter = 0;
    vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      const url = `blob:mock-${++urlCounter}`;
      if (obj instanceof File) {
        urlToFile.set(url, obj);
      }
      return url;
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    class BatchFakeAudio {
      duration = 180;
      private listeners = new Map<string, Array<() => void>>();

      addEventListener(event: string, callback: () => void) {
        const list = this.listeners.get(event) ?? [];
        list.push(callback);
        this.listeners.set(event, list);
      }

      set src(url: string) {
        const file = urlToFile.get(url);
        if (file?.name === "broken.mp3") {
          queueMicrotask(() => {
            this.listeners.get("error")?.forEach((cb) => cb());
          });
          return;
        }
        if (file?.name === "existing.mp3") {
          this.duration = 200;
        } else if (file?.name === "track1.mp3") {
          this.duration = 180;
        } else {
          this.duration = 185;
        }
        queueMicrotask(() => {
          this.listeners.get("loadedmetadata")?.forEach((cb) => cb());
        });
      }
    }

    vi.stubGlobal("Audio", BatchFakeAudio);

    try {
      const [{ LocalMusicManager }, { usePlaylistStore: currentPlaylistStore }] = await Promise.all(
        [import("./LocalMusicManager"), import("@/store/playlistStore")]
      );
      currentPlaylistStore.setState(currentPlaylistStore.getInitialState(), true);

      await act(async () => {
        root.render(<LocalMusicManager />);
      });

      const fileInput = container.querySelector('input[accept*=".mp3"]');
      expect(fileInput).toBeInstanceOf(HTMLInputElement);

      const newTracks = Array.from({ length: 7 }, (_, index) => {
        const bytes = new Uint8Array([1, 2, 3, 4, index + 1]);
        return new File([bytes], `track${index + 1}.mp3`, { type: "audio/mpeg" });
      });
      const dupFromLibrary = new File([existingBytes], "existing.mp3", { type: "audio/mpeg" });
      const dupInBatch = new File([new Uint8Array([1, 2, 3, 4, 1])], "track1.mp3", {
        type: "audio/mpeg",
      });
      const corruptedFile = new File([new Uint8Array([9, 9, 9, 9, 9, 9])], "broken.mp3", {
        type: "audio/mpeg",
      });

      setInputFiles(fileInput as HTMLInputElement, [
        ...newTracks,
        dupFromLibrary,
        dupInBatch,
        corruptedFile,
      ]);

      await act(async () => {
        fileInput?.dispatchEvent(new Event("change", { bubbles: true }));
      });

      await vi.waitFor(() => {
        const summaryEl = container.querySelector('[data-testid="import-batch-summary"]');
        expect(summaryEl).not.toBeNull();
      });

      expect(mocks.saveMusicFile).toHaveBeenCalledTimes(7);
      expect(mocks.saveMusicFile).toHaveBeenCalledWith(
        expect.objectContaining({
          fileName: "track1.mp3",
          fileSize: 5,
          duration: 180,
        })
      );

      const playlistTitles = currentPlaylistStore.getState().songs.map((s) => s.title);
      expect(playlistTitles.filter((t) => t === "track1")).toHaveLength(1);
      expect(playlistTitles.filter((t) => t === "Existing")).toHaveLength(1);
      expect(playlistTitles).not.toContain("broken");

      const summaryEl = container.querySelector('[data-testid="import-batch-summary"]');
      expect(summaryEl?.getAttribute("role")).toBe("status");
      expect(summaryEl?.getAttribute("aria-live")).toBe("polite");
      expect(summaryEl?.textContent).toContain("导入了 7 首，跳过 2 首重复的，1 首没导入成");
      expect(container.textContent).toContain("broken.mp3");
      expect(container.textContent).toContain("放不出来，文件可能坏了");
      expect(container.textContent).toContain("existing.mp3");
      expect(container.textContent).toContain("曲库里已经有了");
      expect(container.textContent).toContain("track1.mp3");
      expect(container.textContent).toContain("这次选了两遍");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("records empty files and storage save errors in the batch summary", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.saveMusicFile.mockRejectedValueOnce(new Error("配额不足"));

    class OkAudio {
      duration = 120;
      addEventListener(event: string, callback: () => void) {
        if (event === "loadedmetadata") {
          queueMicrotask(callback);
        }
      }
    }

    vi.stubGlobal("Audio", OkAudio);

    try {
      const { LocalMusicManager } = await import("./LocalMusicManager");
      await act(async () => {
        root.render(<LocalMusicManager />);
      });

      const fileInput = container.querySelector('input[accept*=".mp3"]');
      expect(fileInput).toBeInstanceOf(HTMLInputElement);

      const emptyFile = new File([], "empty.mp3", { type: "audio/mpeg" });
      const quotaFailFile = new File([new Uint8Array([1, 2, 3])], "quota.mp3", {
        type: "audio/mpeg",
      });

      setInputFiles(fileInput as HTMLInputElement, [emptyFile, quotaFailFile]);

      await act(async () => {
        fileInput?.dispatchEvent(new Event("change", { bubbles: true }));
      });

      await vi.waitFor(() => {
        expect(container.querySelector('[data-testid="import-batch-summary"]')).not.toBeNull();
      });

      const summaryEl = container.querySelector('[data-testid="import-batch-summary"]');
      expect(summaryEl?.textContent).toContain("没有导入新的歌，2 首没导入成");
      expect(container.textContent).toContain("empty.mp3");
      expect(container.textContent).toContain("文件是空的");
      expect(container.textContent).toContain("quota.mp3");
      expect(container.textContent).toContain("没存进去，浏览器给的空间可能满了");
      expect(errorSpy).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("updates the library once per batch instead of re-reading storage for every song", async () => {
    class OkAudio {
      duration = 120;
      addEventListener(event: string, callback: () => void) {
        if (event === "loadedmetadata") {
          queueMicrotask(callback);
        }
      }
    }

    const saved: unknown[] = [];
    mocks.saveMusicFile.mockImplementation(async (music: unknown) => {
      saved.push(music);
    });
    mocks.getAllStoredMusicInfo.mockImplementation(async () => [...saved]);
    vi.stubGlobal("Audio", OkAudio);

    try {
      const [{ LocalMusicManager }, { usePlaylistStore: currentPlaylistStore }] = await Promise.all(
        [import("./LocalMusicManager"), import("@/store/playlistStore")]
      );
      currentPlaylistStore.setState(currentPlaylistStore.getInitialState(), true);

      await act(async () => {
        root.render(<LocalMusicManager />);
      });
      await vi.waitFor(() => expect(mocks.getAllStoredMusicInfo).toHaveBeenCalled());
      mocks.getAllStoredMusicInfo.mockClear();

      let songListChanges = 0;
      const unsubscribe = currentPlaylistStore.subscribe((state, previous) => {
        if (state.songs !== previous.songs) songListChanges += 1;
      });

      const fileInput = container.querySelector('input[accept*=".mp3"]') as HTMLInputElement;
      setInputFiles(
        fileInput,
        Array.from(
          { length: 12 },
          (_, index) =>
            new File([new Uint8Array(index + 1)], `song${index + 1}.mp3`, { type: "audio/mpeg" })
        )
      );
      await act(async () => {
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await vi.waitFor(() => expect(container.textContent).toContain("导入过 12 首"), 5000);
      unsubscribe();

      expect(saved).toHaveLength(12);
      expect(currentPlaylistStore.getState().songs).toHaveLength(12);
      expect(songListChanges).toBe(1);
      // 导入前查重一次，整批完成后刷新列表一次
      expect(mocks.getAllStoredMusicInfo).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("清空先问；只拿掉导入的，网上存下的歌不算在内", async () => {
    const record = (id: string) => ({ id, title: id, artist: "a", album: "b", duration: 1 });
    mocks.getAllStoredMusicInfo.mockResolvedValue([record("one"), record("two"), record("net")]);
    const [{ LocalMusicManager }, { usePlaylistStore: library }] = await Promise.all([
      import("./LocalMusicManager"),
      import("@/store/playlistStore"),
    ]);
    library.setState(library.getInitialState(), true);
    library.setState({
      songs: [{ ...record("net"), source: "qq", audioUrl: "https://x.test/1" }] as ReturnType<
        typeof library.getState
      >["songs"],
    });
    await act(async () => root.render(<LocalMusicManager />));
    await vi.waitFor(() => expect(container.textContent).toContain("导入过 2 首"));
    const click = (text: string) =>
      act(async () =>
        [...container.querySelectorAll("button")].find((b) => b.textContent === text)!.click()
      );
    await click("都拿掉");
    expect(library.getState().songs).toHaveLength(3);
    await click("拿掉 2 首");
    expect(library.getState().songs.map(({ id }) => id)).toEqual(["net"]);
    expect(JSON.parse(localStorage.getItem("canto_pending_removals")!)).toEqual(["one", "two"]);
    localStorage.removeItem("canto_pending_removals");
  });

  it("改了信息马上就变，不等记录写完", async () => {
    const record = { id: "one", title: "旧名", artist: "a", album: "b", duration: 1 };
    mocks.getAllStoredMusicInfo.mockResolvedValue([record]);
    const [{ LocalMusicManager }, { usePlaylistStore: library }] = await Promise.all([
      import("./LocalMusicManager"),
      import("@/store/playlistStore"),
    ]);
    library.setState(library.getInitialState(), true);
    await act(async () => root.render(<LocalMusicManager />));
    await vi.waitFor(() => expect(container.textContent).toContain("旧名"));
    await act(async () =>
      library.setState(({ songs }) => ({ songs: songs.map((s) => ({ ...s, title: "新名" })) }))
    );
    expect(container.textContent).toContain("新名");
    expect(container.textContent).not.toContain("旧名");
  });

  it("刚从曲库拿掉、还能撤销的歌，不会被这一页加回去", async () => {
    const record = (id: string) => ({ id, title: id, artist: "a", album: "b", duration: 1 });
    mocks.getAllStoredMusicInfo.mockResolvedValue([record("keep"), record("gone")]);
    const [{ LocalMusicManager }, { usePlaylistStore: library }, { markForRemoval }] =
      await Promise.all([
        import("./LocalMusicManager"),
        import("@/store/playlistStore"),
        import("@/services/pendingRemovals"),
      ]);
    library.setState(library.getInitialState(), true);
    await act(async () => root.render(<LocalMusicManager />));
    await vi.waitFor(() => expect(container.textContent).toContain("导入过 2 首"));

    await act(async () => {
      markForRemoval(["gone"]);
      library.setState((state) => ({ songs: state.songs.filter(({ id }) => id !== "gone") }));
    });
    await vi.waitFor(() => expect(container.textContent).toContain("导入过 1 首"));
    expect(library.getState().songs.map(({ id }) => id)).toEqual(["keep"]);
    localStorage.removeItem("canto_pending_removals");
  });
});
