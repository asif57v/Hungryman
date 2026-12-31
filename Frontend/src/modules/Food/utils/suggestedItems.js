import { getFoodVariants } from "./foodVariants"

// Best single discount (item, price rule or restaurant-wide), as on the restaurant page.
const getFinalPrice = (restaurant, itemId, price) => {
  let best = { amount: 0, value: 0, flat: false }
  const consider = (value, flat) => {
    const amount = flat ? value : (price * value) / 100
    if (amount > best.amount) best = { amount, value, flat }
  }

  const itemDiscount = (restaurant?.itemDiscounts || []).find((d) => String(d.itemId) === String(itemId))
  if (itemDiscount) {
    consider(
      Number(itemDiscount.discountValue) || 0,
      String(itemDiscount.discountType || "").toUpperCase() === "FLAT",
    )
  }
  const rule = (restaurant?.discountRules || []).find(
    (r) =>
      (r.conditionType === "PRICE_ABOVE" && price > Number(r.conditionValue)) ||
      (r.conditionType === "PRICE_BELOW" && price < Number(r.conditionValue)),
  )
  if (rule) consider(Number(rule.discountValue) || 0, false)
  consider(Number(restaurant?.discount) || 0, false)

  if (!(best.value > 0)) return price
  return Math.round(best.flat ? Math.max(0, price - best.value) : price * (1 - best.value / 100))
}

// Menu item for the cart's "More items for you": every option (and the plain item) with the same
// discounted price the restaurant page would put in the cart.
export const toSuggestedItem = (restaurant, item) => {
  const price = Number(item.price) || 0
  return {
    ...item,
    price,
    finalPrice: getFinalPrice(restaurant, item.id, price),
    variants: getFoodVariants(item).map((variant) => ({
      ...variant,
      finalPrice: getFinalPrice(restaurant, item.id, variant.price),
    })),
  }
}
