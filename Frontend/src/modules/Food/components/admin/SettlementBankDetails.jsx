import { AlertTriangle, Copy, Loader2 } from "lucide-react"
import { toast } from "sonner"

const FIELDS = [
  { key: "accountHolderName", label: "Account holder" },
  { key: "accountNumber", label: "Account number", copy: true },
  { key: "ifscCode", label: "IFSC code", copy: true },
  { key: "accountType", label: "Account type" },
  { key: "upiId", label: "UPI ID", copy: true },
]

const copyValue = async (label, value) => {
  try {
    await navigator.clipboard.writeText(value)
    toast.success(`${label} copied`)
  } catch {
    toast.error("Could not copy")
  }
}

/** Bank / UPI details the restaurant added, shown while the admin settles its payout. */
export default function SettlementBankDetails({ details, loading }) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading bank details...
      </div>
    )
  }
  if (!details) return null

  const bank = details.bankDetails || {}
  const rows = FIELDS.filter(({ key }) => bank[key])
  const qrImage = /^(https?:\/\/|\/)/i.test(bank.upiQrImage || "") ? bank.upiQrImage : ""
  const canBePaid = Boolean((bank.accountNumber && bank.ifscCode) || bank.upiId || qrImage)

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <h3 className="text-sm font-semibold text-slate-800 mb-2">Bank details: {details.restaurantName}</h3>
      {details.bankChangePending && (
        <p className="flex gap-2 rounded-md bg-amber-50 border border-amber-200 p-2 mb-3 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          The restaurant changed these details and the change is not approved yet. Verify before paying.
        </p>
      )}
      {!canBePaid && (
        <p className="flex gap-2 text-xs text-amber-800 mb-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {rows.length ? "These bank details are incomplete." : "This restaurant has not added bank details yet."}
        </p>
      )}
      <dl className="space-y-1.5 text-sm">
        {rows.map(({ key, label, copy }) => (
          <div key={key} className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">{label}</dt>
            <dd className="flex items-center gap-2 font-medium text-slate-900 break-all text-right">
              {bank[key]}
              {copy && (
                <button type="button" aria-label={`Copy ${label}`} onClick={() => copyValue(label, bank[key])} className="text-slate-400 hover:text-slate-700">
                  <Copy className="w-3.5 h-3.5" />
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {qrImage && (
        <a href={qrImage} target="_blank" rel="noreferrer" className="inline-block mt-3">
          <img src={qrImage} alt="UPI QR code" className="w-28 h-28 object-contain rounded border border-slate-200 bg-white" />
        </a>
      )}
    </div>
  )
}
