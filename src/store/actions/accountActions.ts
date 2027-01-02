import { createSignal } from "@/lib/state/signal";
import { usePanelStore } from "@/store/panelStore";
import { useUserAccountStore, type PlatformType } from "@/store/userAccountStore";

/** 账号面板正停在哪个平台；null 是五个平台的总表 */
export const accountPlace = createSignal<PlatformType | null>(null);

/** 打开账号。指明平台就直接到它的登录页 */
export function openAccount(platform: PlatformType | null = null): void {
  accountPlace.set(platform);
  if (platform) useUserAccountStore.getState().setActivePlatform(platform);
  usePanelStore.getState().openPanel("accountCenter");
}
