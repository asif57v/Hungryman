/**
 * Everything between a restaurant's item amount and its payout:
 * item amount + packaging - commission - the rest = payout amount.
 */
const PAYOUT_COLUMNS = [
  { key: "packagingFee", totalKey: "totalPackagingFee", label: "Packaging", sign: 1 },
  { key: "commission", totalKey: "totalCommission", label: "Commission", sign: -1, always: true },
  { key: "gstOnItem", totalKey: "totalGstOnItem", label: "GST on Item", sign: -1 },
  { key: "gstOnCommission", totalKey: "totalGstOnCommission", label: "GST on Commission", sign: -1 },
  { key: "tcs", totalKey: "totalTcs", label: "TCS", sign: -1 },
  { key: "paymentGatewayFee", totalKey: "totalPaymentGatewayFee", label: "Gateway Fee", sign: -1 },
  { key: "promoDiscount", totalKey: "totalPromoDiscount", label: "Restaurant Promo", sign: -1 },
]

/** Columns to show: a charge appears only when it was applied to at least one of the filtered orders. */
export const getPayoutColumns = (summary = {}) =>
  PAYOUT_COLUMNS.filter((column) => column.always || Number(summary?.[column.totalKey]) > 0)

/** Deductions other than commission, for the summary card. */
export const getAppliedDeductions = (summary = {}) =>
  getPayoutColumns(summary)
    .filter((column) => column.sign < 0 && !column.always)
    .map((column) => ({ label: column.label, amount: Number(summary[column.totalKey]) }))
