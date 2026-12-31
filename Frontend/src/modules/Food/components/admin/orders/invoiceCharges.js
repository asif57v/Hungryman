const toNumber = (value) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Bill rows for the admin order invoice, in the order they are printed.
 * The rows always add up to the grand total the customer was charged.
 * Returns [{ label, amount, type }], type: 'charge' | 'discount' | 'subtotal' | 'total'.
 */
export function buildInvoiceCharges(order) {
  const pricing = order?.pricing || {}
  const items = Array.isArray(order?.items) ? order.items : []

  const itemsAtSellingPrice = items.reduce(
    (sum, item) => sum + toNumber(item?.quantity || 1) * toNumber(item?.price),
    0
  )
  const itemsAtMenuPrice = items.reduce((sum, item) => {
    const unitPrice = Math.max(toNumber(item?.price), toNumber(item?.originalPrice))
    return sum + toNumber(item?.quantity || 1) * unitPrice
  }, 0)

  const subtotal = itemsAtSellingPrice > 0
    ? itemsAtSellingPrice
    : toNumber(pricing.subtotal ?? order?.subtotal ?? order?.totalItemAmount ?? order?.totalAmount)
  const itemDiscount = Math.max(0, itemsAtMenuPrice - itemsAtSellingPrice)
  const packagingFee = toNumber(pricing.packagingFee ?? order?.packagingFee)
  const deliveryFee = toNumber(pricing.deliveryFee ?? order?.deliveryCharge ?? order?.deliveryFee)
  const platformFee = toNumber(pricing.platformFee ?? order?.platformFee)
  const tax = toNumber(pricing.tax ?? order?.vatTax ?? order?.tax)
  const couponDiscount = toNumber(pricing.discount ?? order?.couponDiscount)
  const computedTotal = subtotal + packagingFee + deliveryFee + platformFee + tax - couponDiscount
  const total = toNumber(pricing.total ?? order?.totalAmount ?? computedTotal)
  // Anything in the total that no field explains (seen on a few old orders).
  const difference = Math.round((total - computedTotal) * 100) / 100

  const rows = []
  if (itemDiscount > 0) {
    rows.push({ label: "Item Total", amount: itemsAtMenuPrice, type: "charge" })
    rows.push({ label: "Restaurant Discount", amount: itemDiscount, type: "discount" })
  }
  rows.push({ label: itemDiscount > 0 ? "Subtotal" : "Item Subtotal", amount: subtotal, type: "subtotal" })
  rows.push({ label: "Packaging Charge", amount: packagingFee, type: "charge" })
  rows.push({ label: "Delivery Fee", amount: deliveryFee, type: "charge" })
  rows.push({ label: "Platform Fee", amount: platformFee, type: "charge" })
  rows.push({ label: "GST / Taxes", amount: tax, type: "charge" })
  rows.push({
    label: pricing.couponCode ? `Coupon Discount (${pricing.couponCode})` : "Coupon Discount",
    amount: couponDiscount,
    type: "discount",
  })
  if (Math.abs(difference) >= 0.01) {
    rows.push({
      label: difference > 0 ? "Other Charges" : "Other Adjustment",
      amount: Math.abs(difference),
      type: difference > 0 ? "charge" : "discount",
    })
  }
  rows.push({ label: "Grand Total", amount: total, type: "total" })
  return rows
}
