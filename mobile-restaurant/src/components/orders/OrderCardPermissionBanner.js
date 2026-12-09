// Android: ask for what the new-order card needs to appear while the app is closed
// (lib/orderCard). "Display over other apps" = card on top of any app; "Full-screen alerts" (Android 14+)
// = card over the lock screen; battery "Unrestricted" (+ Auto-launch on Realme/Oppo/Vivo/Xiaomi) keeps
// the phone from killing the app so the push still arrives. Re-checked every time the app comes back.
import { BellRing } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { AppState, Pressable, StyleSheet, View } from "react-native";
import {
  getOrderCardPermissions,
  openBatterySettings,
  openFullScreenIntentSettings,
  openOverlaySettings,
} from "../../lib/orderCard";
import { tw } from "../../theme/tokens";
import Text from "../ui/Text";

const AUTOSTART_OEMS = /realme|oppo|oneplus|vivo|iqoo|xiaomi|redmi|poco|huawei|honor/i;

export default function OrderCardPermissionBanner({ style }) {
  const [perm, setPerm] = useState(() => getOrderCardPermissions());
  const [hidden, setHidden] = useState(false);

  const refresh = useCallback(() => setPerm(getOrderCardPermissions()), []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  if (!perm || hidden) return null;

  let step = null;
  if (!perm.overlay) {
    step = {
      title: "Show new orders on top of any app",
      body: 'Allow "Display over other apps" so a new order card with Mute / View / Accept pops up even when the app is closed.',
      action: "Allow",
      onPress: openOverlaySettings,
    };
  } else if (!perm.fullScreenIntent) {
    step = {
      title: "Show new orders on the lock screen",
      body: 'Allow "Full-screen notifications" so the order card rings like a call when your phone is locked.',
      action: "Allow",
      onPress: openFullScreenIntentSettings,
    };
  } else if (!perm.batteryUnrestricted) {
    const oem = AUTOSTART_OEMS.test(perm.manufacturer || "");
    step = {
      title: "Keep order alerts working",
      body: oem
        ? 'Set battery to "Unrestricted / No restrictions" for Hungryman Restaurant, and turn on "Auto launch" (Settings > Apps > Hungryman Restaurant > Battery usage). Otherwise the phone may stop orders from arriving.'
        : 'Set battery to "Unrestricted" for Hungryman Restaurant so new orders still arrive when the app is closed.',
      action: "Open settings",
      onPress: openBatterySettings,
    };
  }
  if (!step) return null;

  return (
    <View style={[styles.card, style]}>
      <View style={styles.icon}>
        <BellRing size={20} color="#0a8f61" />
      </View>
      <View style={styles.texts}>
        <Text style={styles.title}>{step.title}</Text>
        <Text style={styles.body}>{step.body}</Text>
        <View style={styles.row}>
          <Pressable onPress={() => setHidden(true)} style={({ pressed }) => [styles.later, pressed && styles.pressed]}>
            <Text style={styles.laterText}>Later</Text>
          </Pressable>
          <Pressable onPress={step.onPress} style={({ pressed }) => [styles.allow, pressed && styles.pressed]}>
            <Text style={styles.allowText}>{step.action}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#bbf7d0",
    backgroundColor: "rgba(255,255,255,0.97)",
    paddingHorizontal: 14,
    paddingVertical: 12,
    boxShadow: "0px 20px 25px -5px rgba(0,0,0,0.1)",
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#d1fae5",
    alignItems: "center",
    justifyContent: "center",
  },
  texts: { flex: 1 },
  title: { fontSize: 14, fontWeight: "800", color: tw.gray900 },
  body: { marginTop: 2, fontSize: 12, lineHeight: 17, color: tw.gray600 },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 10 },
  later: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  laterText: { fontSize: 13, fontWeight: "700", color: tw.gray600 },
  allow: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: "#0a8f61" },
  allowText: { fontSize: 13, fontWeight: "800", color: "#ffffff" },
  pressed: { opacity: 0.8 },
});
