// UserLayout shell for the bottom-nav screens (Home, Dining, Under250, Orders, Profile).
import { Tabs } from "expo-router";
import { useEffect } from "react";
import BottomNavigation from "../../components/shell/BottomNavigation";
import { useAppLocation } from "../../context/LocationContext";
import { prefetchUnder250 } from "../../screens/browse/Under250Screen";
import { useTheme } from "../../theme/ThemeContext";

export default function TabsLayout() {
  const { colors } = useTheme();
  const { zoneId, location, isInService } = useAppLocation();
  const lat = location?.latitude;

  // Load the Under ₹250 tab in the background once the zone is known, so the first tap shows it
  // straight from cache (user request 2026-12-17). Runs once per zone per app session.
  useEffect(() => {
    if (!zoneId || !isInService || !lat) return;
    prefetchUnder250(zoneId, location).catch(() => {});
    // location is read only for this zone's first load; a new fix must not refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoneId, isInService, Boolean(lat)]);

  return (
    <Tabs
      tabBar={(props) => <BottomNavigation {...props} />}
      backBehavior="firstRoute"
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="under-250" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="profile" />
      {/* No href: null here: Expo Router 58 then redirects /dining to Home. BottomNavigation has a
          fixed tab list, so Dining gets no tab button anyway. */}
      <Tabs.Screen name="dining" />
    </Tabs>
  );
}
