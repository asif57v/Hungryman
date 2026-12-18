// Branded launch splash (redesigned 2026-12-17 to look more professional): the rounded app logo on
// the app's own brand gradient, a short role line under it, a slim progress bar and the site name
// at the bottom. Mounted once at the root, over the screens, right after the native splash hides.
// The native splash (app.config.js, expo-splash-screen) uses the same splash-logo.png at the same
// width on the same middle colour, so the hand-off is seamless; then the logo eases up slightly,
// the text fades in, and after MIN_MS everything fades out.
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { API_BASE_URL } from "../../config";
import { store } from "../../storage";
import { Text } from "../ui";

const MIN_MS = 2000;
const logo = require("../../../assets/splash-logo.png");

// Per app: gradient (middle stop = native splash backgroundColor) and the line under the logo.
const CONFIG = { gradient: ["#C8104A", "#A00B37", "#5E001B"], tagline: "Manage orders, menu and payouts", badge: "Restaurant Partner" };

// Admin-editable colours (Admin -> Landing Page Management -> App Splash Screen). The last answer
// from the server is saved and used on the NEXT launch, because this splash is on screen before any
// network call could answer. Nothing saved yet -> the built-in CONFIG.gradient.
const APP_ID = "restaurant";
const SPLASH_STORE_KEY = "brand-splash:colors";
const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function toGradient(colors) {
  if (!colors || typeof colors !== "object") return null;
  const stops = [colors.top, colors.middle, colors.bottom];
  return stops.every((c) => typeof c === "string" && HEX_COLOR_RE.test(c.trim())) ? stops.map((c) => c.trim()) : null;
}

// Read the saved colours as soon as this module loads, so they are usually known before the
// splash's first frame (AsyncStorage answers in a few milliseconds).
let savedGradient = null;
const savedGradientReady = store
  .get(SPLASH_STORE_KEY)
  .then((saved) => {
    savedGradient = toGradient(saved);
  })
  .catch(() => {});

// Fetch the current colours for the next launch. Never blocks or changes the splash on screen.
async function refreshSplashColors() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${API_BASE_URL}/food/app-splash/public`, { signal: controller.signal });
    if (!res.ok) return;
    const body = await res.json();
    const gradient = toGradient(body?.data?.[APP_ID]);
    if (gradient) await store.set(SPLASH_STORE_KEY, { top: gradient[0], middle: gradient[1], bottom: gradient[2] });
  } catch {
    // Offline or server down: keep the saved colours.
  } finally {
    clearTimeout(timer);
  }
}

const LOGO_BOX = 288; // must equal expo-splash-screen imageWidth in app.config.js
const BAR_W = 112;

export default function BrandSplash() {
  const [visible, setVisible] = useState(true);
  const [fade] = useState(() => new Animated.Value(1));
  const [intro] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(0));
  // undefined = saved colours not read yet (show the native splash's flat colour meanwhile).
  const [gradient, setGradient] = useState(() => savedGradient || undefined);

  useEffect(() => {
    let cancelled = false;
    savedGradientReady.then(() => {
      if (!cancelled) setGradient(savedGradient || CONFIG.gradient);
    });
    refreshSplashColors();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    Animated.timing(intro, {
      toValue: 1,
      duration: 650,
      delay: 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    Animated.timing(progress, {
      toValue: 1,
      duration: MIN_MS - 150,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(() => {
      Animated.timing(fade, { toValue: 0, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() =>
        setVisible(false),
      );
    }, MIN_MS);
    return () => clearTimeout(timer);
  }, [fade, intro, progress]);

  if (!visible) return null;

  const logoStyle = {
    transform: [
      { translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [0, -28] }) },
      { scale: intro.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }) },
    ],
  };
  const textStyle = {
    opacity: intro,
    transform: [{ translateY: intro.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
  };
  const barStyle = {
    transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-BAR_W, 0] }) }],
  };

  return (
    <Animated.View style={[styles.fill, { opacity: fade }]} pointerEvents="auto">
      {gradient ? (
        <LinearGradient colors={gradient} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: CONFIG.gradient[1] }]} />
      )}
      {/* Soft light behind the logo so it lifts off the dark background. */}
      <Animated.View style={[styles.glow, logoStyle]} />
      <Animated.Image source={logo} resizeMode="contain" style={[styles.logo, logoStyle]} />

      <Animated.View style={[styles.textBlock, textStyle]}>
        <Text style={styles.tagline} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {CONFIG.tagline}
        </Text>
        {CONFIG.badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{CONFIG.badge}</Text>
          </View>
        ) : null}
      </Animated.View>

      <Animated.View style={[styles.footer, textStyle]}>
        <View style={styles.track}>
          <Animated.View style={[styles.bar, barStyle]} />
        </View>
        <Text style={styles.site}>hungrymen.in</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", zIndex: 9999, elevation: 9999 },
  logo: { width: LOGO_BOX, height: LOGO_BOX },
  glow: {
    position: "absolute",
    width: 168,
    height: 168,
    borderRadius: 84,
    backgroundColor: "rgba(255,255,255,0.10)",
    boxShadow: "0px 0px 60px 24px rgba(255,255,255,0.08)",
  },
  // Placed from the centre so it never moves the logo (which must match the native splash).
  // marginTop clears the glow (radius 84, lifted 28 by the intro), so the text never touches it.
  textBlock: { position: "absolute", top: "50%", marginTop: 84, left: 0, right: 0, alignItems: "center", paddingHorizontal: 24 },
  tagline: { color: "#ffffff", fontSize: 16, fontWeight: "600", letterSpacing: 0.2, textAlign: "center" },
  badge: {
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  badgeText: { color: "rgba(255,255,255,0.92)", fontSize: 12, fontWeight: "600" },
  footer: { position: "absolute", bottom: 56, alignItems: "center" },
  track: { width: BAR_W, height: 3, borderRadius: 2, overflow: "hidden", backgroundColor: "rgba(255,255,255,0.18)" },
  bar: { width: BAR_W, height: 3, borderRadius: 2, backgroundColor: "#ffffff" },
  site: { marginTop: 12, color: "rgba(255,255,255,0.55)", fontSize: 12, letterSpacing: 0.3 },
});
