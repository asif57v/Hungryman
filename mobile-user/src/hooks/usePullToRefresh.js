// Pull-to-refresh for a screen: pass the async function that reloads its data and spread
// `refreshControl` onto the ScrollView / FlatList. The spinner stays until the reload
// finishes (or fails), and a second pull while one is running is ignored. Before reloading it
// clears the API layer's short-lived public caches (5 min for banners, landing settings,
// categories and menus), otherwise a pull would get the old copy back instead of the server's.
import { useCallback, useMemo, useRef, useState } from "react";
import { RefreshControl } from "react-native";
import { clearPublicGetCache, clearRestaurantCaches } from "../api";
import useLatest from "./useLatest";

const SPINNER_COLOR = "#7e3866"; // brand.primary

export default function usePullToRefresh(reload, { progressViewOffset } = {}) {
  const [refreshing, setRefreshing] = useState(false);
  const runningRef = useRef(false);
  const reloadRef = useLatest(reload);

  const onRefresh = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRefreshing(true);
    clearPublicGetCache();
    clearRestaurantCaches();
    try {
      await reloadRef.current?.();
    } catch {
      // the screen shows its own error state; the spinner just stops
    } finally {
      runningRef.current = false;
      setRefreshing(false);
    }
  }, [reloadRef]);

  const refreshControl = useMemo(
    () => (
      <RefreshControl
        refreshing={refreshing}
        onRefresh={onRefresh}
        colors={[SPINNER_COLOR]}
        tintColor={SPINNER_COLOR}
        progressViewOffset={progressViewOffset}
      />
    ),
    [refreshing, onRefresh, progressViewOffset],
  );

  return { refreshing, onRefresh, refreshControl };
}
