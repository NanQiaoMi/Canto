import { usePlaylistGroupStore, type PlaylistGroup } from "@/store/playlistGroupStore";
import { showUndo } from "./undoActions";

/** 放回原来的邻居旁边：期间增删过别的歌单，只记序号会放错 */
function putBack(groups: PlaylistGroup[], group: PlaylistGroup, before: PlaylistGroup[]) {
  const index = before.findIndex((item) => item.id === group.id);
  const placeOf = (item: PlaylistGroup) => groups.findIndex(({ id }) => id === item.id);
  const next = before.slice(index + 1).find((item) => placeOf(item) >= 0);
  const previous = before.slice(0, index).findLast((item) => placeOf(item) >= 0);
  const at = next ? placeOf(next) : previous ? placeOf(previous) + 1 : 0;
  return [...groups.slice(0, at), group, ...groups.slice(at)];
}

/** 删除一张混音歌单，提示里能撤销 */
export function deleteMixWithUndo({ id }: Pick<PlaylistGroup, "id">): void {
  const { groups: before, currentGroupId, deleteGroup } = usePlaylistGroupStore.getState();
  const group = before.find((item) => item.id === id);
  if (!group) return;
  deleteGroup(id);
  showUndo(`已删除混音歌单「${group.name}」`, () => {
    usePlaylistGroupStore.setState((state) => {
      if (state.groups.some((item) => item.id === id)) return state;
      return {
        groups: putBack(state.groups, group, before),
        // 期间选了别的就不抢回来
        currentGroupId: state.currentGroupId ?? (currentGroupId === id ? id : null),
      };
    });
  });
}
