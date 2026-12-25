import { useCallback, useEffect, useRef, useState } from "react"
import { IndianRupee, Loader2, ShieldCheck, Wallet } from "lucide-react"
import { adminAPI } from "@food/api"
import { toast } from "sonner"
const debugLog = (...args) => {}
const debugWarn = (...args) => {}
const debugError = (...args) => {}


export default function DeliveryCashLimit() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingWithdrawal, setSavingWithdrawal] = useState(false)
  const [deliveryCashLimit, setDeliveryCashLimit] = useState("")
  const [deliveryWithdrawalLimit, setDeliveryWithdrawalLimit] = useState("")
  const [enforceCashLimit, setEnforceCashLimit] = useState(true)
  const [cashBlockMode, setCashBlockMode] = useState("cod_only")
  const [netWithdrawalAgainstCash, setNetWithdrawalAgainstCash] = useState(true)
  const [savingRules, setSavingRules] = useState(false)
  const isMountedRef = useRef(true)

  const fetchLimit = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setLoading(true)
      }
      const response = await adminAPI.getDeliveryCashLimit()
      const data = response?.data?.data || response?.data || {}
      const limit = data.deliveryCashLimit
      const wl = data.deliveryWithdrawalLimit ?? 100
      if (!isMountedRef.current) return
      setDeliveryCashLimit(limit !== undefined && limit !== null ? String(limit) : "")
      setDeliveryWithdrawalLimit(wl !== undefined && wl !== null ? String(wl) : "100")
      setEnforceCashLimit(data.enforceCashLimit !== false)
      setCashBlockMode(data.cashBlockMode === "all_orders" ? "all_orders" : "cod_only")
      setNetWithdrawalAgainstCash(data.netWithdrawalAgainstCash !== false)
    } catch (error) {
      debugError("Error fetching delivery cash limit:", error)
      if (!isMountedRef.current) return
      if (!silent) {
        toast.error(error.response?.data?.message || "Failed to load delivery cash limit")
      }
      setDeliveryCashLimit("")
      setDeliveryWithdrawalLimit("100")
    } finally {
      if (!silent && isMountedRef.current) {
        setLoading(false)
      }
    }
  }, [])

  const saveLimit = async () => {
    const value = Number(deliveryCashLimit)
    if (!Number.isFinite(value) || value < 0) {
      toast.error("Cash limit must be a number (>= 0)")
      return
    }
    const withdrawalValue = Number(deliveryWithdrawalLimit)
    if (!Number.isFinite(withdrawalValue) || withdrawalValue < 0) {
      toast.error("Withdrawal limit must be a number (>= 0)")
      return
    }

    try {
      setSaving(true)
      // Send both fields to avoid unintentionally overwriting the other value
      const response = await adminAPI.updateDeliveryCashLimit({
        deliveryCashLimit: value,
        deliveryWithdrawalLimit: withdrawalValue,
      })
      const saved =
        response?.data?.data?.deliveryCashLimit ??
        response?.data?.deliveryCashLimit ??
        value
      setDeliveryCashLimit(String(saved))
      toast.success("Delivery cash limit updated successfully")
      await fetchLimit({ silent: true })
    } catch (error) {
      debugError("Error saving delivery cash limit:", error)
      toast.error(error.response?.data?.message || "Failed to update delivery cash limit")
    } finally {
      setSaving(false)
    }
  }

  const saveWithdrawalLimit = async () => {
    const value = Number(deliveryWithdrawalLimit)
    if (!Number.isFinite(value) || value < 0) {
      toast.error("Withdrawal limit must be a number (>= 0)")
      return
    }
    const cashValue = Number(deliveryCashLimit)
    if (!Number.isFinite(cashValue) || cashValue < 0) {
      toast.error("Cash limit must be a number (>= 0)")
      return
    }

    try {
      setSavingWithdrawal(true)
      // Send both fields to avoid unintentionally overwriting the other value
      const response = await adminAPI.updateDeliveryCashLimit({
        deliveryCashLimit: cashValue,
        deliveryWithdrawalLimit: value,
      })
      const saved =
        response?.data?.data?.deliveryWithdrawalLimit ??
        response?.data?.deliveryWithdrawalLimit ??
        value
      setDeliveryWithdrawalLimit(String(saved))
      toast.success("Withdrawal limit updated successfully")
      await fetchLimit({ silent: true })
    } catch (error) {
      debugError("Error saving withdrawal limit:", error)
      toast.error(error.response?.data?.message || "Failed to update withdrawal limit")
    } finally {
      setSavingWithdrawal(false)
    }
  }

  const saveRules = async (patch) => {
    const previous = { enforceCashLimit, cashBlockMode, netWithdrawalAgainstCash }
    // Show the change at once; put it back if the save fails
    if (patch.enforceCashLimit !== undefined) setEnforceCashLimit(patch.enforceCashLimit)
    if (patch.cashBlockMode !== undefined) setCashBlockMode(patch.cashBlockMode)
    if (patch.netWithdrawalAgainstCash !== undefined) setNetWithdrawalAgainstCash(patch.netWithdrawalAgainstCash)
    try {
      setSavingRules(true)
      await adminAPI.updateDeliveryCashLimit(patch)
      toast.success("Cash limit rules updated")
      await fetchLimit({ silent: true })
    } catch (error) {
      debugError("Error saving cash limit rules:", error)
      setEnforceCashLimit(previous.enforceCashLimit)
      setCashBlockMode(previous.cashBlockMode)
      setNetWithdrawalAgainstCash(previous.netWithdrawalAgainstCash)
      toast.error(error.response?.data?.message || "Failed to update cash limit rules")
    } finally {
      setSavingRules(false)
    }
  }

  useEffect(() => {
    isMountedRef.current = true
    fetchLimit()

    return () => {
      isMountedRef.current = false
    }
  }, [fetchLimit])

  return (
    <div className="p-4 lg:p-6 bg-slate-50 min-h-screen">
      <div className="max-w-5xl mx-auto">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
          <div className="flex items-center gap-3 mb-2">
            <IndianRupee className="w-5 h-5 text-slate-700" />
            <h1 className="text-2xl font-bold text-slate-900">Delivery Cash Limit</h1>
          </div>

          <p className="text-sm text-slate-600 mb-6">
            Set a <strong>global COD cash limit</strong> and <strong>minimum withdrawal amount</strong> for all delivery
            partners. Cash limit is used for Available cash limit in the delivery app; withdrawal is allowed only when
            withdrawable amount is above the withdrawal limit.
          </p>

          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg mb-6">
            <div className="flex items-start gap-3">
              <IndianRupee className="w-5 h-5 text-emerald-700 mt-0.5" />
              <div className="flex-1">
                <div className="font-semibold text-emerald-900 mb-1">
                  Delivery Boy Available Cash Limit (Global)
                </div>
                <div className="text-sm text-emerald-800/80 mb-3">
                  Maximum customer cash a delivery partner may hold before depositing it. Cash from COD orders counts as soon as the order is accepted. Set 0 for no limit.
                </div>

                <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                  <div className="flex-1">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={deliveryCashLimit}
                      onChange={(e) => setDeliveryCashLimit(e.target.value)}
                      className="w-full px-4 py-2.5 border rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm border-emerald-200"
                      placeholder={loading ? "Loading..." : "e.g., 2000"}
                      disabled={loading || saving}
                    />
                    {loading && (
                      <p className="text-xs text-emerald-700/80 mt-1 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Loading current limit...
                      </p>
                    )}
                  </div>
                  <button
                    onClick={saveLimit}
                    disabled={loading || saving}
                    className="px-4 py-2.5 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 bg-sky-50 border border-sky-200 rounded-lg mb-6">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-sky-700 mt-0.5" />
              <div className="flex-1 space-y-4">
                <div className="font-semibold text-sky-900">Cash Limit Rules</div>

                <RuleToggle
                  label="Enforce cash limit"
                  description="When on, a delivery partner whose cash would go over the limit stops getting orders until they deposit. When off, the limit is only shown in the app."
                  checked={enforceCashLimit}
                  disabled={loading || savingRules}
                  onChange={(v) => saveRules({ enforceCashLimit: v })}
                />

                <div className={enforceCashLimit ? "" : "opacity-50 pointer-events-none"}>
                  <div className="text-sm font-medium text-slate-900 mb-2">When the limit is reached</div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {[
                      { value: "cod_only", title: "Stop cash (COD) orders only", hint: "Online-paid orders still come." },
                      { value: "all_orders", title: "Stop all new orders", hint: "Nothing comes until cash is deposited." },
                    ].map((opt) => (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-2 p-3 rounded-lg border bg-white cursor-pointer ${cashBlockMode === opt.value ? "border-sky-500 ring-1 ring-sky-500" : "border-slate-200"}`}
                      >
                        <input
                          type="radio"
                          name="cashBlockMode"
                          className="mt-1"
                          checked={cashBlockMode === opt.value}
                          disabled={loading || savingRules}
                          onChange={() => saveRules({ cashBlockMode: opt.value })}
                        />
                        <span>
                          <span className="block text-sm font-medium text-slate-900">{opt.title}</span>
                          <span className="block text-xs text-slate-600">{opt.hint}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <RuleToggle
                  label="Deduct cash in hand from withdrawals"
                  description="When on, a delivery partner can withdraw only the earnings left after the customer cash they still hold. Example: earnings Rs 1,200, cash held Rs 800, so they can withdraw Rs 400."
                  checked={netWithdrawalAgainstCash}
                  disabled={loading || savingRules}
                  onChange={(v) => saveRules({ netWithdrawalAgainstCash: v })}
                />
              </div>
            </div>
          </div>

          <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-start gap-3">
              <Wallet className="w-5 h-5 text-amber-700 mt-0.5" />
              <div className="flex-1">
                <div className="font-semibold text-amber-900 mb-1">
                  Minimum Withdrawal Amount (Global)
                </div>
                <div className="text-sm text-amber-800/80 mb-3">
                  Delivery boy can withdraw only when withdrawable amount is <strong>above</strong> this value. Utni
                  amount ke upar rahega tabhi withdrawal hoga.
                </div>

                <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                  <div className="flex-1">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={deliveryWithdrawalLimit}
                      onChange={(e) => setDeliveryWithdrawalLimit(e.target.value)}
                      className="w-full px-4 py-2.5 border rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm border-amber-200"
                      placeholder={loading ? "Loading..." : "e.g., 100"}
                      disabled={loading || savingWithdrawal}
                    />
                    {loading && (
                      <p className="text-xs text-amber-700/80 mt-1 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Loading...
                      </p>
                    )}
                  </div>
                  <button
                    onClick={saveWithdrawalLimit}
                    disabled={loading || savingWithdrawal}
                    className="px-4 py-2.5 text-sm font-medium rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {savingWithdrawal && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}



function RuleToggle({ label, description, checked, disabled, onChange }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <div className="text-sm font-medium text-slate-900">{label}</div>
        <div className="text-xs text-slate-600 mt-0.5">{description}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-sky-600" : "bg-slate-300"}`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
      </button>
    </div>
  )
}
