import mongoose from 'mongoose';
import { FoodOrder } from '../../orders/models/order.model.js';
import { FoodDeliveryCashDeposit } from '../models/foodDeliveryCashDeposit.model.js';
import { FoodDeliveryCashLimit } from '../../admin/models/deliveryCashLimit.model.js';
import { ACTIVE_DELIVERY_ORDER_STATUSES } from './deliveryMultiOrderSettings.service.js';
import { addMoney, subMoney, round2, gtMoney, gteMoney, isPositiveMoney } from '../../../../utils/money.js';

/**
 * CASH LIMIT POLICY: the one place that decides whether a rider holds too much company cash.
 *
 * All values come from the admin "Delivery Cash Limit" page (payment_delivery_cash_limits):
 *   deliveryCashLimit          max company cash a rider may hold (0 = no limit)
 *   enforceCashLimit           on/off switch for the whole check
 *   cashBlockMode              'cod_only'   -> over the limit, rider still gets online-paid orders
 *                              'all_orders' -> over the limit, rider gets no new orders at all
 *   netWithdrawalAgainstCash   cash held is subtracted from what the rider can withdraw
 *
 * "Held" cash = delivered cash orders - completed deposits (cash in hand)
 *             + cash orders the rider has accepted but not delivered yet (about to be collected).
 * A rider who holds no cash can always take one order, even one bigger than the limit,
 * otherwise such an order could never be delivered by anyone.
 */

const oid = (id) => new mongoose.Types.ObjectId(String(id));

export async function getCashLimitPolicy() {
  const doc = await FoodDeliveryCashLimit.findOne({ isActive: true }).sort({ createdAt: -1 }).lean();
  const limit = Math.max(0, Number(doc?.deliveryCashLimit) || 0);
  const enforce = doc?.enforceCashLimit !== false;
  return {
    limit,
    enforce,
    blockMode: doc?.cashBlockMode === 'all_orders' ? 'all_orders' : 'cod_only',
    netWithdrawalAgainstCash: doc?.netWithdrawalAgainstCash !== false,
    /** The limit only bites when it is switched on and set above 0 */
    active: enforce && limit > 0,
  };
}

/** Cash held by each rider, in 3 aggregates however many riders are asked about. */
export async function getCashExposureForPartners(partnerIds = []) {
  const ids = [...new Set(partnerIds.map(String))].filter((id) => mongoose.Types.ObjectId.isValid(id)).map(oid);
  const result = new Map(ids.map((id) => [String(id), { cashInHand: 0, pendingCod: 0, held: 0 }]));
  if (!ids.length) return result;

  const [collectedRows, depositRows, pendingRows] = await Promise.all([
    FoodOrder.aggregate([
      { $match: { 'dispatch.deliveryPartnerId': { $in: ids }, orderStatus: 'delivered', 'payment.method': 'cash' } },
      { $group: { _id: '$dispatch.deliveryPartnerId', total: { $sum: { $ifNull: ['$pricing.total', 0] } } } },
    ]),
    FoodDeliveryCashDeposit.aggregate([
      { $match: { deliveryPartnerId: { $in: ids }, status: 'Completed' } },
      { $group: { _id: '$deliveryPartnerId', total: { $sum: { $ifNull: ['$amount', 0] } } } },
    ]),
    FoodOrder.aggregate([
      {
        $match: {
          'dispatch.deliveryPartnerId': { $in: ids },
          'dispatch.status': 'accepted',
          orderStatus: { $in: ACTIVE_DELIVERY_ORDER_STATUSES },
          'payment.method': 'cash',
        },
      },
      { $group: { _id: '$dispatch.deliveryPartnerId', total: { $sum: { $ifNull: ['$pricing.total', 0] } } } },
    ]),
  ]);

  const byId = (rows) => new Map(rows.map((r) => [String(r._id), Number(r.total) || 0]));
  const collected = byId(collectedRows);
  const deposited = byId(depositRows);
  const pending = byId(pendingRows);

  for (const [id, entry] of result) {
    entry.cashInHand = Math.max(0, subMoney(collected.get(id) || 0, deposited.get(id) || 0));
    entry.pendingCod = round2(pending.get(id) || 0);
    entry.held = addMoney(entry.cashInHand, entry.pendingCod);
  }
  return result;
}

export async function getCashExposure(partnerId) {
  const map = await getCashExposureForPartners([partnerId]);
  return map.get(String(partnerId)) || { cashInHand: 0, pendingCod: 0, held: 0 };
}

const inr = (n) => `₹${round2(n).toLocaleString('en-IN')}`;

/**
 * Can a rider holding `exposure` take this order? Pure: no database access.
 * Returns { allowed, reason }.
 */
export function checkOrderAgainstCashLimit(policy, exposure, { isCashOrder, orderAmount = 0 }) {
  if (!policy?.active) return { allowed: true, reason: '' };
  const held = Number(exposure?.held) || 0;
  const amount = Math.max(0, Number(orderAmount) || 0);

  if (isCashOrder) {
    // Nothing held: one order is always allowed, so big COD orders can still be delivered
    if (!isPositiveMoney(held)) return { allowed: true, reason: '' };
    if (gtMoney(addMoney(held, amount), policy.limit)) {
      return {
        allowed: false,
        reason: `Cash limit reached: you hold ${inr(held)} of your ${inr(policy.limit)} limit. Deposit cash to accept this ${inr(amount)} cash order.`,
      };
    }
    return { allowed: true, reason: '' };
  }

  if (policy.blockMode === 'all_orders' && gteMoney(held, policy.limit)) {
    return {
      allowed: false,
      reason: `Cash limit reached: you hold ${inr(held)} of your ${inr(policy.limit)} limit. Deposit cash to receive orders again.`,
    };
  }
  return { allowed: true, reason: '' };
}

/** What the rider app shows: the limit, what is held, and whether new orders are held back. */
export async function getRiderCashLimitStatus(partnerId, policyArg) {
  const policy = policyArg || (await getCashLimitPolicy());
  const exposure = await getCashExposure(partnerId);
  const blocked = policy.active && gteMoney(exposure.held, policy.limit);
  const message = !blocked
    ? ''
    : policy.blockMode === 'all_orders'
      ? `Cash limit reached (${inr(exposure.held)} / ${inr(policy.limit)}). Please deposit your cash to get orders.`
      : `Cash limit reached (${inr(exposure.held)} / ${inr(policy.limit)}). Please deposit your cash to get cash (COD) orders.`;

  return {
    enforced: policy.active,
    blockMode: policy.blockMode,
    totalCashLimit: policy.limit,
    cashInHand: exposure.cashInHand,
    pendingCod: exposure.pendingCod,
    held: exposure.held,
    availableCashLimit: policy.limit > 0 ? Math.max(0, subMoney(policy.limit, exposure.held)) : Number.MAX_SAFE_INTEGER,
    blocked,
    message,
  };
}
