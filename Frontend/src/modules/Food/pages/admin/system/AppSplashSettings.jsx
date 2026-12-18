// Admin: launch-splash background colours of the three mobile apps (landing settings `appSplash`).
// The apps fetch these colours and use them from the NEXT launch; the short native Android splash
// before it keeps the colour built into the APK.
import { useEffect, useState } from "react"
import { Loader2, RotateCcw, Smartphone } from "lucide-react"
import api from "@food/api"
import logo from "@/assets/logo.png"
import { Input } from "@food/components/ui/input"
import { Label } from "@food/components/ui/label"
import { Button } from "@food/components/ui/button"

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

// Same as the colours built into the apps (and the backend defaults).
export const APP_SPLASH_DEFAULTS = {
  user: { top: "#4B1A41", middle: "#3A1133", bottom: "#22081C" },
  restaurant: { top: "#C8104A", middle: "#A00B37", bottom: "#5E001B" },
  delivery: { top: "#1F5DAA", middle: "#15498B", bottom: "#081E3B" },
}

const APPS = [
  { id: "user", label: "User app", tagline: "Your favourite food, delivered fast", badge: null },
  { id: "restaurant", label: "Restaurant app", tagline: "Manage orders, menu and payouts", badge: "Restaurant Partner" },
  { id: "delivery", label: "Delivery app", tagline: "Deliver more, earn more", badge: "Delivery Partner" },
]

const STOPS = [
  { key: "top", label: "Top" },
  { key: "middle", label: "Middle" },
  { key: "bottom", label: "Bottom" },
]

const normalize = (raw) => {
  const src = raw && typeof raw === "object" ? raw : {}
  const out = {}
  for (const { id } of APPS) {
    const given = src[id] && typeof src[id] === "object" ? src[id] : {}
    out[id] = {}
    for (const { key } of STOPS) {
      out[id][key] = typeof given[key] === "string" && given[key] ? given[key] : APP_SPLASH_DEFAULTS[id][key]
    }
  }
  return out
}

// #abc -> #aabbcc, for the native colour picker (it only accepts 6 digits).
const toSixDigits = (hex) => {
  const h = hex.trim()
  if (h.length === 4) return `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`
  return h
}

function SplashPreview({ colors, tagline, badge }) {
  const valid = STOPS.every(({ key }) => HEX_COLOR_RE.test(colors[key].trim()))
  const bg = valid
    ? `linear-gradient(180deg, ${colors.top.trim()} 0%, ${colors.middle.trim()} 50%, ${colors.bottom.trim()} 100%)`
    : "#e2e8f0"
  return (
    <div
      className="relative mx-auto w-40 h-72 rounded-[1.75rem] border-4 border-slate-800 overflow-hidden flex flex-col items-center justify-center shadow-md"
      style={{ background: bg }}
      aria-label="Splash preview"
    >
      <img src={logo} alt="" className="w-16 h-16 rounded-full object-cover bg-white/10" />
      <p className="mt-4 px-3 text-center text-[11px] font-semibold text-white leading-snug">{tagline}</p>
      {badge ? (
        <span className="mt-2 px-2 py-0.5 rounded-full text-[9px] font-semibold text-white/90 bg-white/15 border border-white/25">
          {badge}
        </span>
      ) : null}
      <div className="absolute bottom-6 flex flex-col items-center">
        <div className="w-12 h-[2px] rounded bg-white/80" />
        <span className="mt-2 text-[9px] text-white/60">hungrymen.in</span>
      </div>
    </div>
  )
}

export default function AppSplashSettings({ getAuthConfig, onSuccess, onError }) {
  const [splash, setSplash] = useState(() => normalize(null))
  const [loading, setLoading] = useState(true)
  const [savingApp, setSavingApp] = useState(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const response = await api.get("/food/hero-banners/landing/settings", getAuthConfig())
        if (!cancelled && response.data?.success) setSplash(normalize(response.data.data?.appSplash))
      } catch {
        if (!cancelled) onError?.("Failed to load splash colours.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const updateStop = (appId, key, value) =>
    setSplash((prev) => ({ ...prev, [appId]: { ...prev[appId], [key]: value } }))

  const resetApp = (appId) => setSplash((prev) => ({ ...prev, [appId]: { ...APP_SPLASH_DEFAULTS[appId] } }))

  const saveApp = async (appId) => {
    const colors = splash[appId]
    for (const { key, label } of STOPS) {
      if (!HEX_COLOR_RE.test(colors[key].trim())) {
        onError?.(`${label} colour must look like #3A1133.`)
        return
      }
    }
    const payload = {}
    for (const { key } of STOPS) payload[key] = colors[key].trim()
    try {
      setSavingApp(appId)
      const response = await api.patch(
        "/food/hero-banners/landing/settings",
        { appSplash: { [appId]: payload } },
        getAuthConfig(),
      )
      if (response.data?.success) {
        setSplash(normalize(response.data.data?.appSplash))
        const label = APPS.find((a) => a.id === appId)?.label || "App"
        onSuccess?.(`${label} splash colours saved. Phones show them from the next app launch.`)
      } else {
        onError?.(response.data?.message || "Failed to save splash colours.")
      }
    } catch (err) {
      onError?.(err?.response?.data?.message || "Failed to save splash colours.")
    } finally {
      setSavingApp(null)
    }
  }

  if (loading) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-10 flex justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
        <div className="flex items-start gap-3">
          <Smartphone className="w-5 h-5 text-slate-500 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">App Splash Screen</h2>
            <p className="text-sm text-slate-600 mt-1">
              Background colours of the launch screen (logo, tagline and loading bar) in each mobile app. A phone
              picks up new colours the next time the app is opened after it has been online once.
            </p>
            <p className="text-sm text-slate-500 mt-1">
              The very first moment of launch is drawn by Android with the colour built into the app, so colours
              close to the default (same family) give the smoothest start.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {APPS.map((app) => {
          const colors = splash[app.id]
          const isDefault = STOPS.every(
            ({ key }) => colors[key].trim().toUpperCase() === APP_SPLASH_DEFAULTS[app.id][key],
          )
          return (
            <div key={app.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col">
              <h3 className="text-md font-semibold text-slate-900 mb-4">{app.label}</h3>
              <SplashPreview colors={colors} tagline={app.tagline} badge={app.badge} />

              <div className="mt-5 space-y-3">
                {STOPS.map(({ key, label }) => {
                  const value = colors[key]
                  const valid = HEX_COLOR_RE.test(value.trim())
                  const inputId = `splash-${app.id}-${key}`
                  return (
                    <div key={key}>
                      <Label htmlFor={inputId}>{label}</Label>
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          type="color"
                          aria-label={`${app.label} ${label} colour`}
                          value={valid ? toSixDigits(value) : APP_SPLASH_DEFAULTS[app.id][key]}
                          onChange={(e) => updateStop(app.id, key, e.target.value.toUpperCase())}
                          className="h-10 w-12 rounded border border-slate-300 cursor-pointer bg-white p-1"
                        />
                        <Input
                          id={inputId}
                          value={value}
                          onChange={(e) => updateStop(app.id, key, e.target.value)}
                          placeholder={APP_SPLASH_DEFAULTS[app.id][key]}
                          className={valid ? "" : "border-red-400"}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="mt-5 flex gap-2">
                <Button type="button" variant="outline" onClick={() => resetApp(app.id)} disabled={isDefault}>
                  <RotateCcw className="w-4 h-4 mr-1" />
                  Default
                </Button>
                <Button type="button" className="flex-1" onClick={() => saveApp(app.id)} disabled={savingApp !== null}>
                  {savingApp === app.id ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
                  Save
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
