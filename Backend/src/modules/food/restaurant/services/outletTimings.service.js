import mongoose from 'mongoose';
import { ValidationError } from '../../../../core/auth/errors.js';
import { invalidateCache } from '../../../../middleware/cache.js';
import { FoodRestaurantOutletTimings } from '../models/outletTimings.model.js';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const normalizeDay = (value) => {
    const v = String(value || '').trim();
    if (!v) return null;
    const exact = DAY_NAMES.find((d) => d.toLowerCase() === v.toLowerCase());
    if (exact) return exact;
    const abbr = v.slice(0, 3).toLowerCase();
    const match = DAY_NAMES.find((d) => d.toLowerCase().startsWith(abbr));
    return match || null;
};

const normalizeTime = (value, fallback) => {
    const raw = String(value || '').trim();
    if (!raw) return fallback;
    // Accept "HH:mm", "H:mm" or "h:mm AM/PM"
    const m = raw.match(/^(\d{1,2}):(\d{2})\s*([ap]m)?$/i);
    if (!m) return fallback;
    let h = Number(m[1]);
    const period = (m[3] || '').toLowerCase();
    if (period === 'pm' && h < 12) h += 12;
    if (period === 'am' && h === 12) h = 0;
    const min = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) return fallback;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
};

const defaultTimings = () =>
    DAY_NAMES.map((day) => ({
        day,
        isOpen: true,
        openingTime: '09:00',
        closingTime: '22:00'
    }));

const toClientShape = (doc) => {
    const timings = Array.isArray(doc?.timings) ? doc.timings : [];
    const map = {};
    for (const day of DAY_NAMES) {
        const found = timings.find((t) => normalizeDay(t?.day) === day);
        const isOpen = found ? found.isOpen !== false : true;
        map[day] = {
            isOpen,
            openingTime: isOpen ? normalizeTime(found?.openingTime, '09:00') : '',
            closingTime: isOpen ? normalizeTime(found?.closingTime, '22:00') : ''
        };
    }
    return map;
};

/** Weekly timings from the saved document, else from the restaurant's onboarding details. */
export function resolveOutletTimings(doc, restaurant) {
    if (doc?.timings?.length > 0) return toClientShape(doc);
    if (!restaurant) return toClientShape({ timings: defaultTimings() });

    const { openDays, openingTime, closingTime } = restaurant;
    const openDayNames = new Set((Array.isArray(openDays) ? openDays : []).map(normalizeDay).filter(Boolean));
    return toClientShape({
        timings: DAY_NAMES.map((day) => ({
            day,
            isOpen: openDayNames.size === 0 || openDayNames.has(day),
            openingTime,
            closingTime
        }))
    });
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const toMinutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Whether the weekly timings (keyed by day name) are open at a moment, in Indian time.
 * Same rule as the apps' getRestaurantAvailabilityStatus, so both sides agree.
 */
export function isOpenByTimings(timings, at = new Date()) {
    const ist = new Date(at.getTime() + IST_OFFSET_MS);
    const today = timings?.[DAY_NAMES[(ist.getUTCDay() + 6) % 7]];
    if (!today) return true;
    if (today.isOpen === false) return false;
    const now = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    const open = toMinutes(today.openingTime);
    const close = toMinutes(today.closingTime);
    if (open === close) return true;
    return close > open ? now >= open && now <= close : now >= open || now <= close;
}

/** Forget cached public responses that say whether a restaurant is open. */
export async function invalidateAvailabilityCaches() {
    await Promise.all(
        ['restaurants:*', 'restaurant_detail:*', 'restaurant_timings:*', 'foods:*'].map((pattern) => invalidateCache(pattern))
    );
}

export async function getOutletTimingsForRestaurant(restaurantId) {
    if (!restaurantId || !mongoose.Types.ObjectId.isValid(String(restaurantId))) {
        throw new ValidationError('Invalid restaurant id');
    }
    const doc = await FoodRestaurantOutletTimings.findOne({ restaurantId }).select('timings updatedAt').lean();
    if (!doc || !doc.timings || doc.timings.length === 0) {
        // Fallback to onboarding details
        const { FoodRestaurant } = await import('../models/restaurant.model.js');
        const restaurant = await FoodRestaurant.findById(restaurantId).select('openDays openingTime closingTime').lean();
        return { outletTimings: resolveOutletTimings(null, restaurant) };
    }
    return { outletTimings: resolveOutletTimings(doc) };
}

export async function upsertOutletTimingsForRestaurant(restaurantId, outletTimings) {
    if (!restaurantId || !mongoose.Types.ObjectId.isValid(String(restaurantId))) {
        throw new ValidationError('Invalid restaurant id');
    }
    if (!outletTimings || typeof outletTimings !== 'object' || Array.isArray(outletTimings)) {
        throw new ValidationError('outletTimings must be an object keyed by day name');
    }

    const timings = DAY_NAMES.map((day) => {
        const src = outletTimings[day] && typeof outletTimings[day] === 'object' ? outletTimings[day] : {};
        const isOpen = src.isOpen !== false;
        return {
            day,
            isOpen,
            openingTime: isOpen ? normalizeTime(src.openingTime, '09:00') : '',
            closingTime: isOpen ? normalizeTime(src.closingTime, '22:00') : ''
        };
    });

    const doc = await FoodRestaurantOutletTimings.findOneAndUpdate(
        { restaurantId },
        { $set: { timings } },
        { upsert: true, new: true, setDefaultsOnInsert: true, projection: 'timings updatedAt' }
    ).lean();
    await invalidateAvailabilityCaches();

    return { outletTimings: toClientShape(doc) };
}

