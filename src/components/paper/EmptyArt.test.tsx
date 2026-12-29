import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { EmptyArt, EmptyNote, type EmptyArtKind } from "./EmptyArt";

it("draws a different picture for each kind and hides it from screen readers", () => {
  const kinds: EmptyArtKind[] = ["record", "broken", "lens", "rings"];
  const pictures = kinds.map((kind) => renderToStaticMarkup(<EmptyArt kind={kind} />));
  expect(new Set(pictures).size).toBe(kinds.length);
  for (const picture of pictures) {
    expect(picture).toContain('aria-hidden="true"');
    expect(picture).not.toMatch(/NaN|undefined/);
  }
});

it("says what is missing and what to do about it", () => {
  const html = renderToStaticMarkup(
    <EmptyNote art="lens" title="没有符合条件的歌" hint="换个词试试。">
      <button type="button">看全部歌曲</button>
    </EmptyNote>
  );
  expect(html).toContain('data-state="empty"');
  for (const text of ["没有符合条件的歌", "换个词试试。", "看全部歌曲"]) {
    expect(html).toContain(text);
  }
});
