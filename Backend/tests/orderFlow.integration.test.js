/**
 * End-to-end check of the normal food flow (user -> restaurant -> delivery -> admin) after the
 * franchise system was removed. Runs against an IN-MEMORY MongoDB replica set
 * (mongodb-memory-server) and never touches a real database or Google Maps.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
// Force the haversine distance fallback: no network calls to Google from tests.
process.env.GOOGLE_MAPS_API_KEY = '';
process.env.VITE_GOOGLE_MAPS_API_KEY = '';

let replSet = null;
let skipReason = '';
try {
    const { MongoMemoryReplSet } = await import('mongodb-memory-server');
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
} catch {
    skipReason = 'mongodb-memory-server is not installed - run: npm i -D mongodb-memory-server';
}
const opts = { skip: skipReason || false };

const oid = () => new mongoose.Types.ObjectId();
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// Same timing for every day of the test restaurant's week.
const setTimings = async (timing) => {
    const { upsertOutletTimingsForRestaurant } = await import('../src/modules/food/restaurant/services/outletTimings.service.js');
    await upsertOutletTimingsForRestaurant(String(ids.restaurant), Object.fromEntries(DAYS.map((d) => [d, timing])));
};
const round2 = (n) => Math.round(n * 100) / 100;

let orderService, adminService, earnings, FoodOrder, FoodTransaction, FoodOffer;
const ids = {};

// Restaurant at (22.7196, 75.8577); customer ~2.2 km north.
const REST = { lat: 22.7196, lng: 75.8577 };
const CUST = { lat: 22.7396, lng: 75.8577 };

before(async () => {
    if (!replSet) return;
    await mongoose.connect(replSet.getUri(), { dbName: 'order_flow_test' });
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);

    orderService = await import('../src/modules/food/orders/services/order.service.js');
    adminService = await import('../src/modules/food/admin/services/admin.service.js');
    earnings = await import('../src/modules/food/orders/services/orderEarnings.js');
    ({ FoodOrder } = await import('../src/modules/food/orders/models/order.model.js'));
    ({ FoodTransaction } = await import('../src/modules/food/orders/models/foodTransaction.model.js'));
    ({ FoodOffer } = await import('../src/modules/food/admin/models/offer.model.js'));
    const { FoodFeeSettings } = await import('../src/modules/food/admin/models/feeSettings.model.js');
    const { FoodDeliveryCommissionRule } = await import('../src/modules/food/admin/models/deliveryCommissionRule.model.js');
    await import('../src/modules/food/restaurant/models/restaurant.model.js');
    await import('../src/modules/food/delivery/models/deliveryPartner.model.js');
    await import('../src/core/users/user.model.js');
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));

    await FoodFeeSettings.create({
        deliveryFee: 30,
        deliveryFeeRanges: [{ min: 0, max: 5, fee: 25 }, { min: 5, max: 10, fee: 40 }],
        freeDeliveryUpTo: 1000,
        platformFee: 5,
        packagingFee: 10,
        gstRate: 5,
        gstOnDeliveryFee: 0,
        gstOnPlatformFee: 0,
        gstOnPackagingFee: 0,
        globalRestaurantCommission: 10,
        applyGlobalTaxes: false,
        isActive: true,
    });
    await FoodDeliveryCommissionRule.collection.insertOne({
        name: 'base', minDistance: 0, maxDistance: null, basePayout: 20, commissionPerKm: 5, status: true,
    });

    ids.zone = oid();
    ids.restaurant = oid();
    ids.user = oid();
    ids.rider = oid();
    await mongoose.model('FoodRestaurant').collection.insertOne({
        _id: ids.restaurant, restaurantName: 'Test Kitchen', status: 'approved', isAcceptingOrders: true,
        zoneId: ids.zone, location: { type: 'Point', coordinates: [REST.lng, REST.lat] },
    });
    // Open all day, so the other tests do not depend on the time they run at.
    await setTimings({ isOpen: true, openingTime: '00:00', closingTime: '00:00' });
    await mongoose.model('FoodDeliveryPartner').collection.insertOne({
        _id: ids.rider, name: 'Rider', phone: '9000000001', status: 'approved', availabilityStatus: 'online',
        zoneId: ids.zone, lastLat: REST.lat, lastLng: REST.lng,
    });
    await mongoose.model('FoodUser').collection.insertOne({
        _id: ids.user, name: 'Customer', phone: '9000000002', role: 'USER', codEnabled: true, isActive: true,
    });
});

after(async () => {
    if (!replSet) return;
    await mongoose.disconnect();
    await replSet.stop();
});

const items = [
    { itemId: 'i1', name: 'Paneer Tikka', price: 200, quantity: 1 },
    { itemId: 'i2', name: 'Naan', price: 50, quantity: 2 },
];
const address = {
    fullName: 'Customer', phone: '9000000002', street: 'MG Road', city: 'Indore', state: 'MP', zipCode: '452001',
    location: { type: 'Point', coordinates: [CUST.lng, CUST.lat] },
};

async function price(couponCode) {
    const { pricing } = await orderService.calculateOrder(String(ids.user), {
        restaurantId: String(ids.restaurant), items, couponCode,
        deliveryAddress: address,
    });
    return pricing;
}

async function place(pricing, paymentMethod = 'cash') {
    const { order } = await orderService.createOrder(String(ids.user), {
        restaurantId: String(ids.restaurant), items, address, paymentMethod,
        pricing: { ...pricing, couponCode: pricing.appliedCoupon?.code },
    });
    return FoodOrder.findById(order._id || order.id).lean();
}

test('pricing: global fees, distance slab and GST, no franchise overrides', opts, async () => {
    const p = await price();
    assert.equal(p.subtotal, 300);
    assert.equal(p.packagingFee, 10);
    assert.equal(p.platformFee, 5);
    // ~2.2 km falls in the 0-5 km slab
    assert.equal(p.deliveryFee, 25);
    assert.equal(p.tax, 15); // 5% of 300
    assert.equal(p.discount, 0);
    assert.equal(p.total, 300 + 10 + 5 + 25 + 15);
    assert.equal(p.appliedCoupon, null);
    assert.equal('fundedBy' in (p.appliedCoupon || {}), false);
});

test('pricing: coupon applies; a legacy coupon carrying franchiseId is a normal coupon now', opts, async () => {
    await FoodOffer.create({ couponCode: 'SAVE50', discountType: 'flat-price', discountValue: 50, status: 'active', restaurantScope: 'all', customerScope: 'all' });
    // old franchise coupon left in the DB from before the removal
    await FoodOffer.collection.insertOne({
        couponCode: 'OLDFR20', discountType: 'percentage', discountValue: 20, maxDiscount: 40, status: 'active',
        restaurantScope: 'all', customerScope: 'all', franchiseId: oid(), usedCount: 0, createdAt: new Date(), updatedAt: new Date(),
    });
    const a = await price('SAVE50');
    assert.equal(a.discount, 50);
    assert.equal(a.total, 355 - 50);
    assert.deepEqual(a.appliedCoupon, { code: 'SAVE50', discount: 50 });

    const b = await price('OLDFR20');
    assert.equal(b.discount, 40); // 20% of 300 = 60, capped at 40
    assert.equal(b.couponError, null);
});

test('order: placed with restaurant commission, rider pay and platform profit; no franchise fields', opts, async () => {
    const p = await price();
    const o = await place(p);
    assert.ok(o, 'order saved');
    assert.equal(o.pricing.total, 355);
    assert.equal(o.pricing.restaurantCommission, 30); // 10% of 300
    assert.ok(o.riderEarning > 20, 'rider gets base + per-km pay');
    for (const k of ['franchiseId', 'franchiseSnapshot', 'franchiseSettlementId']) {
        assert.equal(k in o, false, `${k} must not be stored`);
    }
    const expectedProfit = Math.max(0, o.pricing.deliveryFee + o.pricing.platformFee + o.pricing.restaurantCommission
        + o.pricing.gstOnItem + o.pricing.paymentGatewayFee + o.pricing.tcs - o.riderEarning);
    assert.equal(round2(o.platformProfit), round2(expectedProfit));

    const tx = await FoodTransaction.findOne({ orderId: o._id }).lean();
    assert.ok(tx, 'finance record created with the order');
    assert.equal(tx.amounts.totalCustomerPaid, 355);
});

test('earnings split always adds up to what the customer paid', opts, async () => {
    const cases = [
        { pricing: { subtotal: 300, packagingFee: 10, deliveryFee: 25, platformFee: 5, tax: 15, discount: 0, total: 355, restaurantCommission: 30 }, riderEarning: 31 },
        { pricing: { subtotal: 300, packagingFee: 10, deliveryFee: 25, platformFee: 5, tax: 15, discount: 50, total: 305, restaurantCommission: 30, gstOnItem: 3, gstOnCommission: 5.4, paymentGatewayFee: 6.1, tcs: 3 }, riderEarning: 40 },
        { pricing: { subtotal: 120, packagingFee: 0, deliveryFee: 0, platformFee: 5, tax: 6, discount: 0, total: 131, restaurantCommission: 12 }, riderEarning: 35 },
    ];
    for (const c of cases) {
        const e = earnings.splitOrderEarnings(c);
        const sum = round2(e.restaurantShare + e.riderShare + e.adminEarning + e.taxes.total + e.paymentGatewayFee);
        assert.equal(sum, c.pricing.total);
        assert.equal(e.adminEarning, round2(e.platformEarning - e.couponCost));
        assert.equal('franchiseEarning' in e, false);
    }
});

test('delivered order: transaction report, admin earning and dashboard use the normal numbers', opts, async () => {
    await FoodOrder.updateMany({}, { $set: { orderStatus: 'delivered' } });
    const delivered = await FoodOrder.find({ orderStatus: 'delivered' }).lean();
    assert.ok(delivered.length >= 1);

    const { transactions, summary } = await adminService.getTransactionReport({});
    assert.equal(transactions.length, delivered.length);
    for (const row of transactions) {
        assert.equal('franchise' in row, false);
        const e = row.earnings;
        const sum = round2(e.restaurantShare + e.riderShare + e.adminEarning + e.taxes.total + e.paymentGatewayFee);
        assert.equal(sum, round2(row.orderAmount), `split of ${row.orderId} adds up`);
    }
    const totalPaid = delivered.reduce((s, o) => s + o.pricing.total, 0);
    assert.equal(round2(summary.completedTransaction), round2(totalPaid));
    assert.equal(
        round2(summary.adminEarning + summary.restaurantEarning + summary.deliverymanEarning
            + summary.adminEarningBreakdown.taxes + summary.adminEarningBreakdown.paymentGatewayFee),
        round2(totalPaid)
    );
    assert.equal('franchiseEarning' in summary, false);

    const dash = await adminService.getDashboardStats({});
    assert.equal(round2(dash.revenue.total), round2(totalPaid));
    assert.equal(round2(dash.commission.total), round2(delivered.reduce((s, o) => s + o.pricing.restaurantCommission, 0)));
    assert.equal('franchiseOrders' in dash, false);
});

test('legacy order still carrying franchiseId is listed and counted like any other order', opts, async () => {
    const legacyId = oid();
    await FoodOrder.collection.insertOne({
        _id: legacyId, userId: ids.user, restaurantId: ids.restaurant, zoneId: ids.zone, orderStatus: 'delivered',
        items, payment: { method: 'cash', status: 'paid' }, riderEarning: 30, platformProfit: 30,
        pricing: { subtotal: 300, packagingFee: 10, deliveryFee: 25, platformFee: 5, tax: 15, discount: 0, total: 355, restaurantCommission: 30 },
        franchiseId: oid(), franchiseSnapshot: { revenueModel: 'COMMISSION', commissionPercent: 20 },
        createdAt: new Date(), updatedAt: new Date(),
    });
    const list = await orderService.listOrdersAdmin({ page: 1, limit: 50 });
    const row = (list.orders || list.data).find((x) => String(x._id || x.id) === String(legacyId));
    assert.ok(row, 'legacy order is listed');
    assert.equal(row.hqEarning, undefined);
    assert.equal(row.franchiseEarning, undefined);

    const e = earnings.splitOrderEarnings(await FoodOrder.findById(legacyId).lean());
    assert.equal(e.adminEarning, 25 + 5 + 30 - 30); // full platform earning, no franchise cut
});

test('daily report: admin earning leaves out GST, counts coupons and rider loss, matches the transaction report', opts, async () => {
    const { getDailySalesData } = await import('../src/modules/food/admin/services/dailySales.service.js');
    const day = '2031-03-10';
    const at = new Date(`${day}T13:00:00+05:30`);
    const base = { subtotal: 300, packagingFee: 10, deliveryFee: 25, platformFee: 5, tax: 15, discount: 0, total: 355, restaurantCommission: 30 };
    const cases = [
        { pricing: base, riderEarning: 20, admin: 40 },
        { pricing: { ...base, discount: 50, total: 305 }, riderEarning: 20, admin: -10 }, // admin coupon
        { pricing: { ...base, deliveryFee: 0, total: 330 }, riderEarning: 45, admin: -10 }, // free delivery, rider still paid
        // restaurant taxes, with the share taken from the ledger
        { pricing: { ...base, gstOnItem: 3, gstOnCommission: 5.4, tcs: 3 }, riderEarning: 20, admin: 40, ledgerShare: 268.6 },
    ];
    const rows = cases.map((c) => ({
        _id: oid(), userId: ids.user, restaurantId: ids.restaurant, orderStatus: 'delivered', items,
        payment: { method: 'cash', status: 'paid' }, pricing: c.pricing, riderEarning: c.riderEarning,
        deliveryState: { deliveredAt: at }, createdAt: at, updatedAt: at,
    }));
    const withLedger = cases.findIndex((c) => c.ledgerShare);
    const ledgerId = oid();
    await FoodOrder.collection.insertMany(rows);
    await FoodTransaction.collection.insertOne({
        _id: ledgerId, orderId: rows[withLedger]._id, userId: ids.user, restaurantId: ids.restaurant, status: 'captured',
        amounts: { restaurantShare: cases[withLedger].ledgerShare, totalCustomerPaid: 355 }, createdAt: at, updatedAt: at,
    });
    try {
        const report = await getDailySalesData(day);
        assert.equal(report.foodOrders.length, cases.length);
        cases.forEach((c, i) => {
            const o = report.foodOrders.find((x) => String(x.id) === String(rows[i]._id));
            assert.equal(o.shares.adminEarned, c.admin);
            const s = o.shares;
            assert.equal(round2(s.storeEarned + s.adminEarned + s.riderEarned + s.taxes + s.paymentGatewayFee), c.pricing.total);
        });
        const t = report.overallSummary;
        assert.equal(round2(t.totalAdminEarned), 60);
        assert.equal(round2(t.totalStoreEarned + t.totalAdminEarned + t.totalRiderEarned + t.totalTaxes + t.totalGatewayFee), round2(t.totalCustomerPaid));

        // The dashboard adds up the same earnings, over every delivered order.
        const allDelivered = await FoodOrder.find({ orderStatus: 'delivered' }).lean();
        const dash = await adminService.getDashboardStats({});
        assert.equal(dash.totalAdminEarnings, round2(allDelivered.reduce((s, o) => s + earnings.splitOrderEarnings(o).adminEarning, 0)));
        const promoId = oid(); // the restaurant's own promo code does not reduce admin earning
        await FoodOrder.collection.insertOne({ ...rows[0], _id: promoId, pricing: { ...base, discount: 50, restaurantFundedDiscount: 50, total: 305 } });
        const withPromo = await adminService.getDashboardStats({});
        await FoodOrder.deleteOne({ _id: promoId });
        assert.equal(round2(withPromo.totalAdminEarnings - dash.totalAdminEarnings), 40);

        const { transactions } = await adminService.getTransactionReport({});
        const txRow = transactions.find((x) => String(x.id) === String(ledgerId));
        const dayRow = report.foodOrders.find((x) => String(x.id) === String(rows[withLedger]._id));
        assert.equal(dayRow.shares.adminEarned, txRow.earnings.adminEarning);
        assert.equal(dayRow.shares.storeEarned, txRow.earnings.restaurantShare);
    } finally {
        await FoodOrder.deleteMany({ _id: { $in: rows.map((r) => r._id) } });
        await FoodTransaction.deleteOne({ _id: ledgerId });
    }
});

test('daily report: rider cash deposits show on their date and reduce cash in hand', opts, async () => {
    const { getDailySalesData } = await import('../src/modules/food/admin/services/dailySales.service.js');
    const Deposit = mongoose.model('FoodDeliveryCashDeposit');
    const day = '2031-04-10';
    const at = (d, time) => new Date(`${d}T${time}+05:30`);
    const [riderA, riderB, orderId] = [oid(), oid(), oid()];
    const inHandBefore = (await getDailySalesData(day)).overallSummary.totalCashInHand;
    await mongoose.model('FoodDeliveryPartner').collection.insertMany([
        { _id: riderA, name: 'Asha', phone: '9000000011' }, { _id: riderB, name: 'Bala', phone: '9000000012' },
    ]);
    const cashOrder = (_id, rider, total, when) => ({
        _id, userId: ids.user, restaurantId: ids.restaurant, orderStatus: 'delivered', items, payment: { method: 'cash', status: 'paid' },
        pricing: { subtotal: total, total }, riderEarning: 0, dispatch: { deliveryPartnerId: rider }, deliveryState: { deliveredAt: when }, createdAt: when, updatedAt: when,
    });
    const orderB = oid();
    await FoodOrder.collection.insertMany([
        cashOrder(orderId, riderA, 500, at(day, '13:00:00')),
        cashOrder(orderB, riderB, 300, at('2031-04-09', '13:00:00')), // collected the day before
    ]);
    const deposit = (deliveryPartnerId, amount, status, createdAt) => ({ deliveryPartnerId, amount, status, createdAt, updatedAt: createdAt });
    await Deposit.collection.insertMany([
        deposit(riderA, 200, 'Completed', at(day, '23:30:00')), // late evening in India is still this date
        deposit(riderA, 100, 'Failed', at(day, '14:00:00')),
        deposit(riderA, 50, 'Completed', at('2031-04-11', '00:30:00')), // next day
        deposit(riderB, 300, 'Completed', at(day, '10:00:00')),
    ]);
    try {
        const { overallSummary, deliveryBoysSummary } = await getDailySalesData(day);
        const row = (id) => deliveryBoysSummary.find((r) => r.partnerId === String(id));
        assert.deepEqual([row(riderA).codCashCollected, row(riderA).cashDeposited, row(riderA).cashInHand], [500, 200, 250]);
        assert.deepEqual([row(riderB).name, row(riderB).totalOrdersCount, row(riderB).cashDeposited, row(riderB).cashInHand], ['Bala', 0, 300, 0]);
        assert.equal(overallSummary.totalCodCollected, 500);
        assert.equal(overallSummary.totalCashDeposited, 500);
        assert.equal(round2(overallSummary.totalCashInHand - inHandBefore), 250);
    } finally {
        await FoodOrder.deleteMany({ _id: { $in: [orderId, orderB] } });
        await Deposit.deleteMany({ deliveryPartnerId: { $in: [riderA, riderB] } });
        await mongoose.model('FoodDeliveryPartner').deleteMany({ _id: { $in: [riderA, riderB] } });
    }
});

test('closed restaurant: no order on an off day, scheduled orders follow the opening hours', opts, async () => {
    const pricing = await price();
    const closed = (err) => err.code === 'RESTAURANT_CLOSED';
    const schedule = (scheduledAt) => orderService.createOrder(String(ids.user), {
        restaurantId: String(ids.restaurant), items, address, paymentMethod: 'cash', pricing, scheduledAt,
    });
    try {
        await setTimings({ isOpen: false });
        const before = await FoodOrder.countDocuments();
        await assert.rejects(place(pricing), closed);
        assert.equal(await FoodOrder.countDocuments(), before);

        await setTimings({ isOpen: true, openingTime: '10:00', closingTime: '22:00' });
        await assert.rejects(schedule('2030-01-07T23:30:00+05:30'), closed);
        const { order } = await schedule('2030-01-07T12:00:00+05:30');
        assert.ok(order);
    } finally {
        await setTimings({ isOpen: true, openingTime: '00:00', closingTime: '00:00' });
    }
});

test('isOpenByTimings: Indian time, off day and overnight hours', async () => {
    const { isOpenByTimings } = await import('../src/modules/food/restaurant/services/outletTimings.service.js');
    const at = (iso) => new Date(iso);
    const week = { Monday: { isOpen: false }, Tuesday: { isOpen: true, openingTime: '18:00', closingTime: '02:00' } };
    // 2030-01-07 is a Monday
    assert.equal(isOpenByTimings(week, at('2030-01-07T12:00:00+05:30')), false);
    assert.equal(isOpenByTimings(week, at('2030-01-08T19:00:00+05:30')), true);
    assert.equal(isOpenByTimings(week, at('2030-01-08T01:00:00+05:30')), true); // Tuesday in India, Monday in UTC
    assert.equal(isOpenByTimings(week, at('2030-01-08T12:00:00+05:30')), false);
});
