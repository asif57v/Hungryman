import mongoose from 'mongoose';

const STATUS_LABELS = {
    open: 'Open',
    'in-progress': 'In Progress',
    in_progress: 'In Progress',
    resolved: 'Resolved',
    closed: 'Closed'
};

const TICKET_LINKS = {
    USER: () => '/food/user/profile/support',
    RESTAURANT: () => '/food/restaurant/help-centre/support',
    DELIVERY_PARTNER: (ticketId) => `/food/delivery/help/tickets/${ticketId}`
};

const REPLY_PREVIEW_LENGTH = 150;
const clean = (value) => String(value || '').trim();

/** What to tell the ticket owner, or null when neither the status nor the reply changed. */
export function buildTicketUpdateMessage(before, after) {
    const statusChanged = clean(before?.status) !== clean(after?.status);
    const reply = clean(after?.adminResponse);
    const replied = Boolean(reply) && reply !== clean(before?.adminResponse);
    if (!statusChanged && !replied) return null;

    const name = clean(after.subject) || clean(after.issueType) || 'Support request';
    const statusLabel = STATUS_LABELS[after.status] || clean(after.status);
    const preview = reply.length > REPLY_PREVIEW_LENGTH ? `${reply.slice(0, REPLY_PREVIEW_LENGTH)}…` : reply;

    const title = replied ? 'Support Replied to Your Ticket 💬' : `Ticket ${statusLabel}`;
    const parts = [];
    if (replied) parts.push(`Reply on "${name}": ${preview}`);
    if (statusChanged) parts.push(replied ? `Status: ${statusLabel}.` : `Your ticket "${name}" is now ${statusLabel}.`);
    return { title, message: parts.join('\n') };
}

/**
 * Tells the customer, restaurant or delivery partner that an admin replied to their support ticket
 * or changed its status: saved in their notification list, sent live to open apps, and sent as a push.
 * Never throws, so it cannot fail the admin's action.
 */
export async function notifyTicketOwner({ ownerType, ownerId, before, after }) {
    const content = ownerId && after ? buildTicketUpdateMessage(before, after) : null;
    if (!content) return;

    const { title, message } = content;
    const ticketId = String(after._id);
    const link = TICKET_LINKS[ownerType](ticketId);
    const data = { type: 'support_ticket_update', ticketId, status: String(after.status || '') };

    try {
        const { createInboxNotifications } = await import('../../../../core/notifications/notification.service.js');
        await createInboxNotifications({
            notifications: [{
                ownerType,
                ownerId,
                title,
                message,
                link,
                category: 'support',
                // The unique index on (broadcastId, owner) allows only one row without an id per
                // owner, so every notification gets its own.
                broadcastId: new mongoose.Types.ObjectId(),
                metadata: data
            }]
        });
        const { getIO, rooms } = await import('../../../../config/socket.js');
        const room = { USER: rooms.user, RESTAURANT: rooms.restaurant, DELIVERY_PARTNER: rooms.delivery }[ownerType];
        getIO()?.to(room(String(ownerId))).emit('admin_notification', { title, message, link, createdAt: new Date() });
    } catch (e) {
        console.error('Failed to save ticket update notification:', e);
    }

    try {
        const { notifyOwnerSafely } = await import('../../../../core/notifications/firebase.service.js');
        await notifyOwnerSafely({ ownerType, ownerId: String(ownerId) }, { title, body: message, data: { ...data, link } });
    } catch (e) {
        console.error('Failed to push ticket update:', e);
    }
}

const TICKET_SOURCES = {
    USER: {
        label: 'Customer', category: 'support', path: '/admin/food/support-tickets',
        findName: async (id) => (await mongoose.model('FoodUser').findById(id).select('name').lean())?.name
    },
    RESTAURANT: {
        label: 'Restaurant', category: 'support', path: '/admin/food/support-tickets',
        findName: async (id) => (await mongoose.model('FoodRestaurant').findById(id).select('restaurantName').lean())?.restaurantName
    },
    DELIVERY_PARTNER: {
        label: 'Delivery Partner', category: 'delivery_support', path: '/admin/food/delivery-support-tickets',
        findName: async (id) => (await mongoose.model('FoodDeliveryPartner').findById(id).select('name').lean())?.name
    }
};

/**
 * Tells admins that a customer, restaurant or delivery partner raised a support ticket:
 * a live popup in open admin panels (which also refreshes the bell and badges) plus a push.
 * Never throws, so it cannot fail the ticket itself.
 */
export async function notifyAdminsOfNewTicket({ ownerType, ownerId, ticket }) {
    const { label, category, path, findName } = TICKET_SOURCES[ownerType];
    let name = '';
    try {
        name = clean(await findName(ownerId));
    } catch (e) {
        console.error('Failed to read who raised the support ticket:', e);
    }

    const title = `New ${label} Support Ticket`;
    const subject = clean(ticket.subject) || clean(ticket.issueType) || 'Support request';
    const urgent = ['high', 'urgent'].includes(ticket.priority) ? ` Priority: ${ticket.priority}.` : '';
    const message = `${name || `A ${label.toLowerCase()}`} raised a ticket: "${subject}".${urgent}`;

    try {
        const { getIO } = await import('../../../../config/socket.js');
        getIO()?.to('admin').emit('admin_notification', { type: 'support', category, title, message, path, createdAt: new Date() });
    } catch (e) {
        console.error('Failed to emit new support ticket to admin panel:', e);
    }

    try {
        const { notifyAdminsSafely } = await import('../../../../core/notifications/firebase.service.js');
        await notifyAdminsSafely({
            title,
            body: message,
            data: { type: 'new_support_ticket', ticketId: String(ticket._id), link: path }
        });
    } catch (e) {
        console.error('Failed to push new support ticket to admins:', e);
    }
}
