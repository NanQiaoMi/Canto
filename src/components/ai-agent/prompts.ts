import type { Song } from "@/types/song";

export interface PromptGroup {
  name: string;
  prompts: string[];
}

/** 开聊以后放在输入框上面的几个词，点一下就发出去 */
export const QUICK_PROMPTS: readonly (readonly [string, string])[] = [
  ["用一句歌词找歌", "有句歌词是'如果天黑之前来得及'"],
  ["深夜听的", "来几首适合深夜独自沉思的吉他民谣"],
  ["专心做事时听的", "适合专注工作编程的极简 Lo-Fi 节奏"],
  ["某位歌手的慢歌", "搜周杰伦的经典抒情慢歌"],
];

export function getGreeting(hour: number): string {
  if (hour < 5) return "夜深了，想听点什么？";
  if (hour < 9) return "早上好，今天从哪首歌开始？";
  if (hour < 12) return "上午好，找点适合做事时听的？";
  if (hour < 14) return "中午好，歇一会儿听点什么？";
  if (hour < 18) return "下午好，想听点什么？";
  if (hour < 22) return "晚上好，今天想听点什么？";
  return "夜里了，找首安静的？";
}

export function getPromptGroups(hour: number, song: Song | null): PromptGroup[] {
  const isNight = hour >= 21 || hour < 5;
  const groups: PromptGroup[] = isNight
    ? [
        {
          name: "夜里听",
          prompts: ["来几首适合深夜独自沉思的吉他民谣", "心情低落时听的治愈系钢琴曲"],
        },
        {
          name: "睡前听",
          prompts: ["伴随雨声与白噪音的极简氛围音乐", "失眠时听的慢节奏音乐"],
        },
        {
          name: "只记得一句歌词",
          prompts: ["有句歌词是'如果天黑之前来得及'", "搜歌词包含'爱是一道光'的歌"],
        },
      ]
    : [
        {
          name: "看场合",
          prompts: ["适合专注工作编程的极简 Lo-Fi 节奏", "开车兜风时的动感放克与复古合成器"],
        },
        {
          name: "看歌手",
          prompts: ["推荐周杰伦的经典抒情慢歌", "推荐几首陈奕迅小众但好听的粤语歌"],
        },
        {
          name: "只记得一句歌词",
          prompts: ["有句歌词是'想念是会呼吸的痛'", "搜歌名带有'晴天'或'夏天'的歌曲"],
        },
      ];
  groups.push(
    song
      ? {
          name: "和正在放的有关",
          prompts: [
            `推荐几首与《${song.title}》气质相通的歌曲`,
            `讲讲《${song.title}》的词曲和编曲`,
          ],
        }
      : {
          name: "换换口味",
          prompts: isNight
            ? ["推荐几张被低估的华语流行专辑", "推荐周杰伦冷门的慢歌"]
            : ["推荐几首法式独立流行", "来点让人心情明朗的轻快爵士"],
        }
  );
  return groups;
}
