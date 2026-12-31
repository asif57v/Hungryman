import mongoose from 'mongoose';
import { FoodRestaurant } from '../models/restaurant.model.js';

const FOOD_APPROVAL_PATH = '/admin/food/food-approval';

/**
 * Tells admins that a food item or add-on is waiting for approval:
 * a push notification plus a live event for open admin panels.
 * Never throws, so it cannot fail the restaurant's own request.
 */
export async function notifyAdminsOfApprovalRequest({ restaurantId, title, describe, data = {} }) {
    try {
        const restaurant = await FoodRestaurant.findById(restaurantId).select('restaurantName').lean();
        const message = describe(restaurant?.restaurantName || 'A restaurant');

        try {
            const { getIO } = await import('../../../../config/socket.js');
            getIO()?.to('admin').emit('admin_notification', {
                type: 'approval',
                category: 'food_approval',
                title,
                message,
                path: FOOD_APPROVAL_PATH,
                createdAt: new Date()
            });
        } catch (e) {
            console.error('Failed to emit approval request to admin panel:', e);
        }

        const { notifyAdminsSafely } = await import('../../../../core/notifications/firebase.service.js');
        await notifyAdminsSafely({
            title,
            body: message,
            data: { type: 'approval_request', ...data, link: FOOD_APPROVAL_PATH }
        });
    } catch (e) {
        console.error('Failed to notify admins of approval request:', e);
    }
}

const RESTAURANT_MENU_PATH = '/food/restaurant/inventory';

/**
 * Tells a restaurant that its food item or add-on was approved or rejected (with the reason):
 * saved in its notification list, sent live to open apps, and sent as a push.
 * Never throws, so it cannot fail the admin's action.
 */
export async function notifyRestaurantOfApprovalResult({ restaurantId, kind, id, name, image, reason = '' }) {
    const label = kind === 'addon' ? 'Add-on' : 'Dish';
    const status = reason ? 'rejected' : 'approved';
    const title = reason ? `${label} Rejected ❌` : `${label} Approved! ✅`;
    const message = reason
        ? `Your ${label.toLowerCase()} "${name}" was rejected. Reason: ${reason}`
        : `Your ${label.toLowerCase()} "${name}" has been approved.`;
    const data = {
        type: `${kind}_${status}`,
        [kind === 'addon' ? 'addonId' : 'foodId']: String(id),
        restaurantId: String(restaurantId),
        ...(reason ? { reason } : {})
    };

    try {
        const { createInboxNotifications } = await import('../../../../core/notifications/notification.service.js');
        await createInboxNotifications({
            notifications: [{
                ownerType: 'RESTAURANT',
                ownerId: restaurantId,
                title,
                message,
                link: RESTAURANT_MENU_PATH,
                category: 'approval',
                // The unique index on (broadcastId, owner) allows only one row without an id per
                // restaurant, so every notification gets its own.
                broadcastId: new mongoose.Types.ObjectId(),
                metadata: data
            }]
        });
        const { getIO, rooms } = await import('../../../../config/socket.js');
        getIO()?.to(rooms.restaurant(String(restaurantId))).emit('admin_notification', {
            title,
            message,
            link: RESTAURANT_MENU_PATH,
            createdAt: new Date()
        });
    } catch (e) {
        console.error('Failed to save approval result for restaurant:', e);
    }

    try {
        const { notifyOwnersSafely } = await import('../../../../core/notifications/firebase.service.js');
        await notifyOwnersSafely([{ ownerType: 'RESTAURANT', ownerId: restaurantId }], {
            title,
            body: message,
            // FCM rejects the whole message if the image is not a full URL
            ...(/^https?:\/\//i.test(image || '') ? { image } : {}),
            data: { ...data, link: RESTAURANT_MENU_PATH }
        });
    } catch (e) {
        console.error('Failed to push approval result to restaurant:', e);
    }
}

const RESTAURANT_PROFILE_PATH = '/food/restaurant/outlet-info';

/**
 * Tells a restaurant that its profile edits were rejected and the approved details are back:
 * saved in its notification list, sent live to open apps, and sent as a push.
 * Never throws, so it cannot fail the admin's action.
 */
export async function notifyRestaurantOfRejectedChanges({ restaurantId, name, reason = '' }) {
    const reasonText = String(reason || '').trim();
    const title = 'Changes Not Approved';
    const message = `Your recent changes to "${name}" were not approved, so your previous details are back. Your restaurant is still live.${reasonText ? ` Reason: ${reasonText}` : ''}`;
    const link = RESTAURANT_PROFILE_PATH;
    const data = { type: 'restaurant_changes_rejected', restaurantId: String(restaurantId), reason: reasonText };

    try {
        const { createInboxNotifications } = await import('../../../../core/notifications/notification.service.js');
        await createInboxNotifications({
            notifications: [{
                ownerType: 'RESTAURANT',
                ownerId: restaurantId,
                title,
                message,
                link,
                category: 'approval',
                broadcastId: new mongoose.Types.ObjectId(), // unique per notification, see above
                metadata: data
            }]
        });
        const { getIO, rooms } = await import('../../../../config/socket.js');
        getIO()?.to(rooms.restaurant(String(restaurantId))).emit('admin_notification', { title, message, link, createdAt: new Date() });
    } catch (e) {
        console.error('Failed to save rejected changes notification:', e);
    }

    try {
        const { notifyOwnersSafely } = await import('../../../../core/notifications/firebase.service.js');
        await notifyOwnersSafely([{ ownerType: 'RESTAURANT', ownerId: restaurantId }], { title, body: message, data: { ...data, link } });
    } catch (e) {
        console.error('Failed to push rejected changes notification:', e);
    }
}
