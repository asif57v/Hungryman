import mongoose from 'mongoose';

const deliveryCashLimitSchema = new mongoose.Schema(
    {
        deliveryCashLimit: { type: Number, default: 0, min: 0 },
        deliveryWithdrawalLimit: { type: Number, default: 100, min: 0 },
        /** When on, a rider whose cash would cross deliveryCashLimit stops getting orders (see cashBlockMode) */
        enforceCashLimit: { type: Boolean, default: true },
        /** 'cod_only': only cash orders are held back; 'all_orders': no new orders at all until cash is deposited */
        cashBlockMode: { type: String, enum: ['cod_only', 'all_orders'], default: 'cod_only' },
        /** When on, cash the rider still holds is subtracted from what they can withdraw */
        netWithdrawalAgainstCash: { type: Boolean, default: true },
        isActive: { type: Boolean, default: true, index: true }
    },
    { collection: 'payment_delivery_cash_limits', timestamps: true }
);

deliveryCashLimitSchema.index({ isActive: 1, createdAt: -1 });

export const FoodDeliveryCashLimit = mongoose.model('FoodDeliveryCashLimit', deliveryCashLimitSchema);

