import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useRouteTravel } from "@/hooks/useRouteTravel";
import { wantedPlace } from "@/store/actions/storageActions";

/** 有人要去「存储」时，不在曲库就先过去；滚到哪一段由那一段自己管 */
export function useStorageDoor(): void {
  const travel = useRouteTravel();
  const pathname = usePathname();
  const wanted = wantedPlace.use();
  const isAway = wanted !== null && !pathname?.startsWith("/data-manager");
  useEffect(() => {
    if (isAway) travel("/data-manager");
  }, [isAway, travel]);
}
