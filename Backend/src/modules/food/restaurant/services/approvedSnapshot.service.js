import { FoodRestaurant } from '../models/restaurant.model.js';

/**
 * Edits by an approved restaurant are written straight onto its live record and wait for
 * admin review. `approvedSnapshot` keeps the last approved value of every edited field,
 * so a rejection can put them back instead of blocking the restaurant.
 */

const REVIEW_FIELDS = new Set(['status', 'pendingUpdateReason', 'previousZoneId', 'approvedSnapshot']);

/**
 * Snapshot to save together with `update`, or null when there is no approved version
 * to go back to (a new registration, or a rejected one being corrected).
 */
export async function buildApprovedSnapshot(restaurantId, update) {
    const fields = Object.keys(update).filter((field) => !REVIEW_FIELDS.has(field));
    const current = await FoodRestaurant.findById(restaurantId)
        .select(['status', '+approvedSnapshot', ...fields].join(' '))
        .lean();
    if (!current) return null;

    let snapshot;
    if (current.status === 'approved') snapshot = {};
    else if (current.status === 'pending' && current.approvedSnapshot) snapshot = { ...current.approvedSnapshot };
    else return null;

    for (const field of fields) {
        // A second edit before review must not replace the approved value. null = was not set.
        if (!(field in snapshot)) snapshot[field] = current[field] ?? null;
    }
    return snapshot;
}

/** Mongo update that restores the approved values and makes the restaurant live again. */
export function buildSnapshotRestore(snapshot) {
    const $set = { status: 'approved' };
    const $unset = {
        approvedSnapshot: '',
        pendingUpdateReason: '',
        previousZoneId: '',
        rejectedAt: '',
        rejectionReason: ''
    };
    for (const [field, value] of Object.entries(snapshot)) {
        if (value === null) $unset[field] = '';
        else $set[field] = value;
    }
    return { $set, $unset };
}
