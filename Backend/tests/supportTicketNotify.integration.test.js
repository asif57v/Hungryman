/**
 * Admin replies to / changes the status of a support ticket -> the ticket owner gets a notification.
 * Runs against an IN-MEMORY MongoDB and never touches a real database or Firebase
 * (the test owners have no push tokens).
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

const oid = () => new mongoose.Types.ObjectId();
let admin, FoodNotification;
const model = (name) => mongoose.model(name);

// Notifications are sent in the background, so wait for the expected number of rows.
const inbox = async (ownerId, count) => {
    for (let i = 0; i < 40; i++) {
        if (await FoodNotification.countDocuments({ ownerId }) >= count) break;
        await new Promise((r) => setTimeout(r, 50));
    }
    await new Promise((r) => setTimeout(r, 100)); // would reveal extra rows
    return FoodNotification.find({ ownerId }).sort({ _id: 1 }).lean();
};

before(async () => {
    if (!server) return;
    await mongoose.connect(server.getUri(), { dbName: 'ticket_notify_test' });
    assert.match(String(mongoose.connection.host), /127\.0\.0\.1|localhost/);
    admin = await import('../src/modules/food/admin/services/admin.service.js');
    ({ FoodNotification } = await import('../src/core/notifications/models/notification.model.js'));
    await FoodNotification.syncIndexes();
});

after(async () => {
    await mongoose.disconnect().catch(() => {});
    await server?.stop();
    setTimeout(() => process.exit(), 500).unref();
});

test('customer: status change and reply each notify once, repeats do not', opts, async () => {
    const userId = oid();
    const t = await model('FoodSupportTicket').create({ userId, type: 'other', issueType: 'Refund not received' });
    await admin.updateSupportTicket(String(t._id), { status: 'in-progress', source: 'user' });
    let rows = await inbox(userId, 1);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].ownerType, 'USER');
    assert.equal(rows[0].message, 'Your ticket "Refund not received" is now In Progress.');
    assert.equal(rows[0].link, '/food/user/profile/support');

    await admin.updateSupportTicket(String(t._id), { adminResponse: 'Refund sent today', source: 'user' });
    rows = await inbox(userId, 2);
    assert.equal(rows.length, 2);
    assert.match(rows[1].message, /Refund sent today/);

    await admin.updateSupportTicket(String(t._id), { adminResponse: 'Refund sent today', status: 'in-progress', source: 'user' });
    assert.equal((await inbox(userId, 2)).length, 2);
});

test('restaurant ticket notifies the restaurant', opts, async () => {
    const restaurantId = oid();
    const t = await model('FoodRestaurantSupportTicket').create({ restaurantId, category: 'payments', issueType: 'Payout', subject: 'Payout late' });
    await admin.updateSupportTicket(String(t._id), { status: 'resolved', source: 'restaurant' });
    const rows = await inbox(restaurantId, 1);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].ownerType, 'RESTAURANT');
    assert.equal(rows[0].title, 'Ticket Resolved');
    assert.equal(rows[0].link, '/food/restaurant/help-centre/support');
});

test('delivery ticket: reply plus status is one notification that opens the ticket', opts, async () => {
    const deliveryPartnerId = oid();
    const t = await model('DeliverySupportTicket').create({ deliveryPartnerId, ticketId: 'T1', subject: 'App issue', description: 'x' });
    await admin.updateDeliverySupportTicket(String(t._id), { status: 'in_progress', adminResponse: 'Please update the app' });
    const rows = await inbox(deliveryPartnerId, 1);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].ownerType, 'DELIVERY_PARTNER');
    assert.match(rows[0].message, /Please update the app\nStatus: In Progress\./);
    assert.equal(rows[0].link, `/food/delivery/help/tickets/${t._id}`);
});

test('customer complaint about a restaurant notifies the customer', opts, async () => {
    const userId = oid();
    const t = await model('FoodSupportTicket').create({ userId, restaurantId: oid(), type: 'restaurant', issueType: 'Bad food' });
    await admin.updateRestaurantComplaint(String(t._id), { status: 'resolved', adminResponse: 'Sorry, refunded' });
    const rows = await inbox(userId, 1);
    assert.equal(rows.length, 1);
    assert.match(rows[0].message, /Sorry, refunded/);
});

test('new tickets from all three apps alert the admin panel and count in the badges', opts, async () => {
    const { createServer } = await import('node:http');
    const { initSocket } = await import('../src/config/socket.js');
    const io = await initSocket(createServer());
    const sent = [];
    io.to = (room) => ({ emit: (event, payload) => sent.push({ room, event, ...payload }) });

    const users = await import('../src/modules/food/user/controllers/supportTicket.controller.js');
    const restaurants = await import('../src/modules/food/restaurant/controllers/supportTicket.controller.js');
    const delivery = await import('../src/modules/food/delivery/services/delivery.service.js');
    const badgesBefore = await admin.getSidebarBadges();

    const post = async (controller, userId, body) => {
        let status = 0;
        const res = { status(code) { status = code; return this; }, json() { return this; } };
        await controller({ user: { userId: String(userId) }, body }, res, (e) => { throw e; });
        assert.equal(status, 201);
    };
    const userId = oid(), restaurantId = oid(), riderId = oid();
    await model('FoodUser').collection.insertOne({ _id: userId, name: 'Asha' });
    await model('FoodRestaurant').collection.insertOne({ _id: restaurantId, restaurantName: 'Royal Kitchen' });

    await post(users.createSupportTicketController, userId, { type: 'other', issueType: 'Refund' });
    await post(restaurants.createRestaurantSupportTicketController, restaurantId, { category: 'payments', issueType: 'Payout', subject: 'Payout late', priority: 'high' });
    await delivery.createSupportTicket(riderId, { subject: 'App crash', description: 'App closes on start' });

    for (let i = 0; i < 40 && sent.length < 3; i++) await new Promise((r) => setTimeout(r, 50));
    assert.equal(sent.length, 3);
    assert.ok(sent.every((s) => s.room === 'admin' && s.event === 'admin_notification'));
    const by = (title) => sent.find((s) => s.title === title);
    assert.equal(by('New Customer Support Ticket').message, 'Asha raised a ticket: "Refund".');
    assert.equal(by('New Restaurant Support Ticket').message, 'Royal Kitchen raised a ticket: "Payout late". Priority: high.');
    // No partner record: the alert still goes out with a generic name
    assert.equal(by('New Delivery Partner Support Ticket').message, 'A delivery partner raised a ticket: "App crash".');
    assert.equal(by('New Delivery Partner Support Ticket').path, '/admin/food/delivery-support-tickets');

    const badges = await admin.getSidebarBadges();
    assert.equal(badges.userSupportTickets, badgesBefore.userSupportTickets + 2);
    assert.equal(badges.deliverySupportTickets, badgesBefore.deliverySupportTickets + 1);
    assert.equal(badges.restaurantComplaints, badgesBefore.restaurantComplaints);
});
