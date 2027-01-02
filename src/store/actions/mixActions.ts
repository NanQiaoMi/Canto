import { useSmartMixStore } from "@/store/smartMixStore";
import type { Song } from "@/types/song";

/** 换这一组的先后，或者拿掉几首 */
export function setMixSongs(songs: Song[]): void {
  useSmartMixStore.setState(({ currentSession }) => ({
    currentSession: currentSession && { ...currentSession, songs },
  }));
}
