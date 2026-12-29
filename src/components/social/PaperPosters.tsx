"use client";

import React, { useEffect, useRef } from "react";
import { QrCode } from "lucide-react";
import { gapFor } from "@/lib/disc/engrave";
import { engraveDisc, type DiscSong } from "@/services/discEngraver";
import type { Rgb } from "@/lib/theme/coverInk";
import type { Song } from "@/types/song";
import { isMissingCover } from "@/utils/placeholderCover";
import { DEFAULT_POSTER_CONFIG, type PosterConfig } from "@/utils/posterWorkshop";
import { NOISE, fitText, lyricFontOf, lyricShadowOf } from "./posterStyle";

const W = 800;
const PAD = 56;
/** 存出去的图不分昼夜 */
const PAPER = "#F5F1E8";
const INK = "#191715";
const FIELD = "rgb(var(--c-field))";
/** 唱片按两倍刻，存成高清也不糊 */
const DISC = { size: 1920, gap: gapFor(960) * 2 };

const pictures = new WeakMap<ImageBitmap, Promise<string>>();

/** 画布缩小显示会出摩尔纹，图片不会，所以转成图片 */
function toPicture(bitmap: ImageBitmap): Promise<string> {
  const known = pictures.get(bitmap);
  if (known) return known;
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  const picture = new Promise<string>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error("disc picture failed"));
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  });
  pictures.set(bitmap, picture);
  return picture;
}

export interface DiscPicture {
  /** data: 地址 */
  picture: string;
  /** 这张封面自己的色块颜色 */
  field: Rgb;
}

/** 刻好的唱片和它的颜色；刻不出来是 null */
export async function engraveDiscPicture(song: DiscSong): Promise<DiscPicture | null> {
  const disc = await engraveDisc(song, DISC);
  if (!disc) return null;
  return toPicture(disc.bitmap).then(
    (picture) => ({ picture, field: disc.field }),
    () => null
  );
}

export const engravePosterDisc = async (song: DiscSong): Promise<string | null> =>
  (await engraveDiscPicture(song))?.picture ?? null;

/** 把封面刻成唱片；没有封面的歌刻它自己的花样 */
function Disc({ song, size }: { song: Song; size: number }) {
  const imageRef = useRef<HTMLImageElement>(null);
  const { id, cover, title, artist } = song;
  useEffect(() => {
    const image = imageRef.current;
    let alive = true;
    void engravePosterDisc({ id, cover, title, artist }).then((picture) => {
      // 直接写到节点上：存图片的人等的是同一个结果，不能再等一次渲染
      if (alive && image && picture) image.src = picture;
    });
    return () => {
      alive = false;
      image?.removeAttribute("src");
    };
  }, [id, cover, title, artist]);
  return (
    <img
      ref={imageRef}
      alt=""
      data-poster-disc
      // 全站图片默认不超过容器宽，这张要伸到纸外面去
      style={{ display: "block", width: size, maxWidth: "none", height: size }}
    />
  );
}

interface PaperPosterProps {
  song: Song;
  lyric?: string;
  config: PosterConfig;
  posterRef: React.RefObject<HTMLDivElement | null>;
  renderHeight: number;
}

/** 「纸面」和「刻纹唱片」：上面是画，下面是歌词，最底下一行歌名 */
export function PaperPoster({ song, lyric, config, posterRef, renderHeight: H }: PaperPosterProps) {
  const isDisc = config.template === "disc";
  const scale = config.coverScale / DEFAULT_POSTER_CONFIG.coverScale;
  const shift = config.coverYOffset * 30;
  const artBottom = H * (isDisc ? 0.5 : 0.44);

  // 没选歌词时，歌名就是主角
  const words = lyric?.trim() || song.title;
  const titleSize = Math.min(64, 34 * config.titleSize);
  const footHeight = 104 + (lyric ? titleSize * 1.15 : 0);
  const room = {
    width: W - PAD * 2,
    height: H - artBottom - 36 - footHeight,
    lineHeight: config.lineSpacing,
  };
  const wordSize = fitText(words, {
    ...room,
    wish: 76 * (lyric ? config.lyricSize : config.titleSize),
  });
  const wordColor =
    config.lyricColor === DEFAULT_POSTER_CONFIG.lyricColor ? INK : config.lyricColor;

  const discSize = Math.min(W * 1.2, artBottom * 1.9) * scale;
  const coverSize = Math.min(W * 0.5, artBottom - PAD * 1.6) * scale;

  return (
    <div
      ref={posterRef}
      data-poster={config.template}
      style={{
        position: "relative",
        width: W,
        height: H,
        overflow: "hidden",
        color: INK,
        backgroundColor: isDisc ? FIELD : PAPER,
      }}
    >
      {isDisc ? (
        <div
          style={{
            position: "absolute",
            left: W * 0.62 - discSize / 2,
            top: artBottom - discSize + shift,
          }}
        >
          <Disc song={song} size={discSize} />
        </div>
      ) : (
        <>
          {/* 色块的斜边和换歌的斜扫同一个角度：-42° */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: FIELD,
              clipPath: `polygon(0 0, 100% 0, 100% ${H * 0.36 - W * 0.45}px, 0 ${H * 0.36 + W * 0.45}px)`,
            }}
          />
          <div
            style={{
              position: "absolute",
              left: PAD,
              top: PAD + shift,
              width: coverSize,
              height: coverSize,
              overflow: "hidden",
              borderRadius: isMissingCover(song.cover) ? 0 : config.coverRadius * coverSize * 0.5,
            }}
          >
            {isMissingCover(song.cover) ? (
              <Disc song={song} size={coverSize} />
            ) : (
              <img
                src={song.cover}
                alt=""
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
            )}
          </div>
        </>
      )}
      {config.noiseOpacity > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: config.noiseOpacity,
            backgroundImage: NOISE,
            mixBlendMode: "multiply",
          }}
        />
      )}
      <p
        style={{
          position: "absolute",
          left: PAD,
          right: PAD,
          bottom: footHeight,
          margin: 0,
          color: wordColor,
          fontFamily: config.lyricFont === "sans" ? "inherit" : lyricFontOf(config.lyricFont),
          fontSize: wordSize,
          fontWeight: 800,
          lineHeight: config.lineSpacing,
          letterSpacing: "-0.01em",
          textAlign: config.lyricAlignment,
          textShadow: lyricShadowOf(config.textEffect, FIELD),
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
        }}
      >
        {words}
      </p>
      <div
        style={{
          position: "absolute",
          left: PAD,
          right: PAD,
          bottom: 44,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 32,
        }}
      >
        <div style={{ minWidth: 0, transform: `translateY(${config.titleYOffset * 16}px)` }}>
          {lyric && (
            <div
              style={{
                overflow: "hidden",
                fontSize: titleSize,
                fontWeight: 900,
                lineHeight: 1.15,
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {song.title}
            </div>
          )}
          <div
            style={{
              overflow: "hidden",
              marginTop: 4,
              opacity: config.artistOpacity,
              fontSize: 22,
              fontWeight: 500,
              lineHeight: 1.3,
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {song.artist}
          </div>
        </div>
        <div style={{ display: "flex", flex: "none", alignItems: "flex-end", gap: 20 }}>
          {config.showWaveform && (
            <div style={{ display: "flex", alignItems: "flex-end", gap: 4 }}>
              {[10, 18, 26, 20, 30, 16, 22, 12, 24, 14].map((height, index) => (
                <div key={index} style={{ width: 4, height, backgroundColor: INK }} />
              ))}
            </div>
          )}
          {config.showQRCode && <QrCode color={INK} size={34} />}
          <span style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3, letterSpacing: "0.12em" }}>
            CANTO
          </span>
        </div>
      </div>
    </div>
  );
}
