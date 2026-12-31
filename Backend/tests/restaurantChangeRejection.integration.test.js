/**
 * Admin rejects an approved restaurant's edits -> the approved details come back and it stays live.
 * Runs against an IN-MEMORY MongoDB and never touches a real database or Firebase.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';

let server = null;
try {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    server = await MongoMemoryServer.create();
} catch { /* skipped below */ }
const opts = { skip: server ? false : 'mongodb-memory-server is not installed - run: npm i -D mongodb-memory-server' };

let admin, restaurants, FoodRestaurant, FoodNotification, seq = 0;
const zoneA = new mongoose.Types.ObjectId();
const zoneB = new mongoose.Types.ObjectId();

const create = (extra = {}) => {
    seq += 1;
    return FoodRestaurant.create({
        restaurantName: `Kitchen ${seq}`, ownerName: 'Old Owner', ownerPhone: `90000000${10 + seq}`,
        zoneId: zoneA, accountNumber: '111', coverImages: ['/uploads/old.jpg'],
        addressLine1: 'Old road', city: 'Indore',
        location: { type: 'Point', coordinates: [75.8, 22.7], latitude: 22.7, longitude: 75.8, city: 'Indore' },
        status: 'approved', approvedAt: new Date('2026-12-01'), ...extra
    });
};
const raw = (id) => FoodRestaurant.collection.findOne({ _id: id });
const strip = ({ updatedAt, ...doc }) => JSON.parse(JSON.stringify(doc));

before(async () => {
    if (!server) return;
    await mongoose.connect(server.getUri(), { dbName: 'restaurant_reject_test' });
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);
    admin = await import('../src/modules/food/admin/services/admin.service.js');
    restaurants = await import('../src/modules/food/restaurant/services/restaurant.service.js');
    ({ FoodRestaurant } = await import('../src/modules/food/restaurant/models/restaurant.model.js'));
    ({ FoodNotification } = await import('../src/core/notifications/models/notification.model.js'));
    await FoodRestaurant.syncIndexes();
});

after(async () => {
    await mongoose.disconnect().catch(() => {});
    await server?.stop();
    setTimeout(() => process.exit(), 500).unref();
});

test('rejecting several edits restores the whole approved record', opts, async () => {
    const { _id } = await create();
    const original = strip(await raw(_id));
    await restaurants.updateRestaurantProfile(_id, {
        restaurantName: 'New Name', zoneId: String(zoneB), accountNumber: '222', upiId: 'new@upi',
        ownerPhone: '9111111111', coverImages: ['/uploads/new.jpg'],
        location: { city: 'Bhopal', addressLine1: 'New road', latitude: 23.2, longitude: 77.4 }
    });
    await restaurants.updateRestaurantProfile(_id, { restaurantName: 'Newer Name', accountNumber: '333' });
    assert.equal((await raw(_id)).status, 'pending');
    const listed = (await admin.getPendingRestaurants()).find((r) => String(r._id) === String(_id));
    assert.equal(listed.isChangeRequest, true);
    assert.equal('approvedSnapshot' in listed, false);

    const result = await admin.rejectRestaurant(String(_id), 'Wrong bank details');
    assert.equal(result.changesReverted, true);
    assert.deepEqual(strip(await raw(_id)), original);

    let note = null; // sent in the background
    for (let i = 0; i < 40 && !note; i++) {
        note = await FoodNotification.findOne({ ownerId: _id }).lean();
        if (!note) await new Promise((r) => setTimeout(r, 50));
    }
    assert.equal(note?.title, 'Changes Not Approved');
    assert.match(note.message, /still live\. Reason: Wrong bank details/);
});

test('approving keeps the edits; a later rejection returns to that newer version', opts, async () => {
    const { _id } = await create();
    await restaurants.updateRestaurantProfile(_id, { ownerName: 'Second Owner' });
    await admin.approveRestaurant(String(_id));
    assert.equal((await raw(_id)).approvedSnapshot, undefined);
    await restaurants.updateRestaurantProfile(_id, { ownerName: 'Third Owner' });
    await admin.rejectRestaurant(String(_id), 'No');
    const doc = await raw(_id);
    assert.equal(doc.ownerName, 'Second Owner');
    assert.equal(doc.status, 'approved');
});

test('a new registration is still rejected, even if it was edited while pending', opts, async () => {
    const { _id } = await create({ status: 'pending', approvedAt: undefined, pendingUpdateReason: 'New Registration' });
    await restaurants.updateRestaurantProfile(_id, { ownerName: 'Edited' });
    const result = await admin.rejectRestaurant(String(_id), 'Incomplete');
    assert.equal(result.changesReverted, undefined);
    const doc = await raw(_id);
    assert.equal(doc.status, 'rejected');
    assert.equal(doc.rejectionReason, 'Incomplete');
});

test('snapshot is never returned by ordinary reads', opts, async () => {
    const { _id } = await create();
    await restaurants.updateRestaurantProfile(_id, { ownerName: 'X' });
    assert.equal('approvedSnapshot' in (await FoodRestaurant.findById(_id).lean()), false);
    assert.equal('approvedSnapshot' in (await restaurants.getCurrentRestaurantProfile(_id)), false);
});
