/**
 * 唱片架上点一张时的动作：一条颜色从书脊升到展台、向两边拉开，封面从空格里转着飞上去；
 * 原来那张同时飞回自己的空格。架子上别的书脊不动。
 * 只动 transform、clip-path 和 opacity，样子和位置都由 React 排好，这里只管怎么过去。
 */
const EASE_OUT = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const PULL_OPEN = "cubic-bezier(0.5, 0, 0.1, 1)";
const FALL = "cubic-bezier(0.4, 0, 0.6, 1)";
const FULL = "inset(0px 0px 0px 0px)";
/** 点到的那层离展台和窗口底边至少留这么多 */
const ROOM = 24;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const boxOf = (element: Element): Box => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
};
const recordOf = (root: HTMLElement, id: string | null) =>
  [...root.querySelectorAll<HTMLElement>("[data-record]")].find(
    ({ dataset }) => dataset.record === id
  );

/** 复制一份现在的样子。画布上的线刻不会跟着复制，要自己画一遍 */
function shadowOf(set: HTMLElement): HTMLElement {
  const shadow = set.cloneNode(true) as HTMLElement;
  const drawn = set.querySelectorAll("canvas");
  shadow.querySelectorAll("canvas").forEach((canvas, index) => {
    const from = drawn[index];
    if (from.width > 0) canvas.getContext("2d")?.drawImage(from, 0, 0);
  });
  // 还没拉开完就又点了别的，影子停在拉开到一半的样子
  const curtain = set.querySelector<HTMLElement>("[data-curtain]");
  const copy = shadow.querySelector<HTMLElement>("[data-curtain]");
  if (curtain && copy) copy.style.clipPath = getComputedStyle(curtain).clipPath;
  // 唱片停在转到的角度
  const turned = set.querySelector<HTMLElement>("[data-spin]");
  const still = shadow.querySelector<HTMLElement>("[data-spin]");
  if (turned && still) still.style.transform = getComputedStyle(turned).transform;
  shadow.removeAttribute("data-set");
  shadow.dataset.shadow = "";
  Object.assign(shadow.style, { height: `${set.offsetHeight}px` });
  return shadow;
}

/** 只露出 slot 上面那一条 */
const stripOver = (stage: Box, slot: Box) => {
  const left = Math.max(0, slot.left - stage.left);
  const right = Math.max(0, stage.left + stage.width - slot.left - slot.width);
  return `inset(0px ${right}px 0px ${left}px)`;
};

/** 封面立在空格里时的样子：书脊侧着，朝外摆的本来就是正的 */
function coverInSlot(cover: Box, slot: Box) {
  const scale = slot.height / cover.height;
  const isFace = slot.width > slot.height * 0.9;
  const turn = (degrees: number) => `perspective(1400px) rotateY(${isFace ? 0 : degrees}deg)`;
  const x = slot.left - cover.left;
  const y = slot.top - cover.top;
  return [
    `translate(${x}px, ${y}px) ${turn(-86)} scale(${scale})`,
    `translate(${x * 0.45}px, ${y * 0.3 - 30}px) ${turn(-38)} scale(${(1 + scale) / 2})`,
    `translate(0px, 0px) ${turn(0)} scale(1)`,
  ];
}

const isStill = () =>
  typeof Element.prototype.animate !== "function" ||
  document.hidden ||
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

/** 换张前先记下现在的样子；React 排好新的以后调用返回的函数。不用动画时是 null */
export function prepareFlight(
  root: HTMLElement,
  fromId: string | null,
  toId: string | null
): (() => void) | null {
  const stage = root.querySelector<HTMLElement>("[data-stage]");
  const ghosts = root.querySelector<HTMLElement>("[data-ghosts]");
  const shelves = root.querySelector<HTMLElement>("[data-shelves]");
  if (!stage || !ghosts || !shelves || isStill()) return null;
  const set = stage.querySelector<HTMLElement>("[data-set]");
  const old = set && shadowOf(set);
  const shelvesWere = shelves.getBoundingClientRect().top;

  return () => {
    const isNarrow = root.dataset.narrow !== undefined;
    const earlier = [...ghosts.children];
    if (old) ghosts.append(old);
    const moved = shelvesWere - shelves.getBoundingClientRect().top;
    const from = recordOf(root, fromId);
    const to = recordOf(root, toId);
    const next = stage.querySelector<HTMLElement>("[data-set]");
    // 先量好，再一起动
    const stageBox = boxOf(stage);
    const slot = to && boxOf(to);
    const oldSlot = from && boxOf(from);
    const cover = next?.querySelector<HTMLElement>("[data-cover]");
    const coverBox = cover && boxOf(cover);

    if (old && oldSlot) {
      const oldCover = old.querySelector<HTMLElement>("[data-cover]");
      if (oldCover) {
        const [inSlot, midway, onStage] = coverInSlot(boxOf(oldCover), oldSlot);
        oldCover.animate(
          [{ transform: onStage }, { transform: midway }, { transform: inSlot, opacity: 1 }],
          { duration: 340, easing: FALL, fill: "forwards" }
        ).onfinish = () => (oldCover.style.visibility = "hidden");
      }
    }
    // 展台打开或收起，下面的架子跟着滑，不是跳过去
    if (!isNarrow && Math.abs(moved) > 1) {
      shelves.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], {
        duration: 380,
        easing: EASE_OUT,
      });
    }

    if (!next || !slot || !cover || !coverBox) {
      // 放回去：颜色收成一条，往下落完
      earlier.forEach((item) => item.remove());
      const curtain = old?.querySelector<HTMLElement>("[data-curtain]");
      if (!old || !curtain || !oldSlot) return old?.remove();
      const strip = stripOver(boxOf(old), oldSlot);
      const gone = strip.replace("inset(0px", "inset(100%");
      curtain.animate([{ clipPath: FULL }, { clipPath: strip, offset: 0.7 }, { clipPath: gone }], {
        duration: 380,
        easing: FALL,
        fill: "forwards",
      }).onfinish = () => old.remove();
      return;
    }

    // 一条颜色从空格走到展台，穿过去以后收掉尾巴
    const field = getComputedStyle(next).getPropertyValue("--cover-field");
    const start = moved === 0 || isNarrow ? slot : { ...slot, top: slot.top + moved };
    const top = Math.min(start.top, stageBox.top);
    const bottom = Math.max(start.top + start.height, stageBox.top + stageBox.height);
    const beam = document.createElement("i");
    Object.assign(beam.style, {
      position: "absolute",
      left: `${slot.left - stageBox.left}px`,
      top: `${top - stageBox.top}px`,
      width: `${slot.width}px`,
      height: `${bottom - top}px`,
      background: `rgb(${field})`,
    });
    ghosts.append(beam);
    const cut = (from: number, until: number) =>
      `inset(${from - top}px 0px ${bottom - until}px 0px)`;
    beam.animate(
      [
        { clipPath: cut(start.top, start.top + start.height) },
        { clipPath: cut(top, bottom), offset: 0.45 },
        { clipPath: cut(stageBox.top, stageBox.top + stageBox.height) },
      ],
      { duration: 300, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" }
    );

    const curtain = next.querySelector<HTMLElement>("[data-curtain]");
    const strip = stripOver(stageBox, slot);
    const opening = curtain?.animate(
      [
        { clipPath: strip, opacity: 0 },
        { clipPath: strip, opacity: 1, offset: 0.01 },
        { clipPath: FULL, opacity: 1 },
      ],
      { duration: 400, delay: 110, easing: PULL_OPEN, fill: "backwards" }
    );
    const tidy = () => [...earlier, old, beam].forEach((item) => item?.remove());
    if (opening) opening.onfinish = tidy;
    else tidy();

    const [inSlot, midway, onStage] = coverInSlot(coverBox, slot);
    cover.animate(
      [{ transform: inSlot }, { transform: midway, offset: 0.5 }, { transform: onStage }],
      { duration: 480, delay: 60, easing: EASE_OUT, fill: "backwards" }
    );
    next
      .querySelector("[data-disc]")
      ?.animate([{ transform: "rotate(-70deg) scale(0.86)" }, { transform: "none" }], {
        duration: 760,
        delay: 110,
        easing: EASE_OUT,
        fill: "backwards",
      });
    // 名字从下面推上来，像活字落位
    const name = next.querySelector("[data-name]");
    name?.animate(
      [
        { transform: "translateY(105%)", clipPath: "inset(0% 0% 105% 0%)" },
        { transform: "none", clipPath: "inset(-10% 0% -20% 0%)" },
      ],
      { duration: 380, delay: 290, easing: EASE_OUT, fill: "backwards" }
    );
    let sibling = name?.nextElementSibling;
    for (let delay = 330; sibling; delay += 40, sibling = sibling.nextElementSibling) {
      sibling.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 180,
        delay,
        fill: "backwards",
      });
    }
  };
}

/** 点到的那层要整层看得见：只在被展台挡住或伸出窗口时滚一下 */
export function keepInView(root: HTMLElement, id: string): void {
  const stage = root.querySelector<HTMLElement>("[data-stage]");
  const record = recordOf(root, id);
  if (!stage || !record || typeof root.scrollBy !== "function") return;
  const slot = record.getBoundingClientRect();
  const onStage = stage.getBoundingClientRect();
  const view = root.getBoundingClientRect();
  let by = 0;
  if (root.dataset.narrow !== undefined) {
    // 展台在架子下面，矮屏上可能整个在窗口外
    if (onStage.top > view.top + view.height * 0.6)
      by = onStage.top - view.top - view.height * 0.35;
  } else if (slot.bottom + ROOM > view.bottom) {
    by = Math.min(slot.bottom + ROOM - view.bottom, slot.top - onStage.bottom - ROOM);
  } else if (slot.top < onStage.bottom) by = slot.top - onStage.bottom - ROOM;
  if (Math.abs(by) < 2) return;
  root.scrollBy({ top: by, behavior: isStill() ? "auto" : "smooth" });
}
