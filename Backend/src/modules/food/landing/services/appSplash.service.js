// Launch-splash colours of the three mobile apps (stored in landing settings `appSplash`).
import { getLandingSettings } from './landingSettings.service.js';

export const APP_SPLASH_APPS = ['user', 'restaurant', 'delivery'];
export const APP_SPLASH_STOPS = ['top', 'middle', 'bottom'];

export const APP_SPLASH_DEFAULTS = {
    user: { top: '#4B1A41', middle: '#3A1133', bottom: '#22081C' },
    restaurant: { top: '#C8104A', middle: '#A00B37', bottom: '#5E001B' },
    delivery: { top: '#1F5DAA', middle: '#15498B', bottom: '#081E3B' }
};

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export const isHexColor = (value) => typeof value === 'string' && HEX_COLOR_RE.test(value.trim());

/** Stored value merged over the defaults; anything that is not a valid hex colour falls back. */
export const resolveAppSplash = (raw) => {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    for (const app of APP_SPLASH_APPS) {
        const given = src[app] && typeof src[app] === 'object' ? src[app] : {};
        out[app] = {};
        for (const stop of APP_SPLASH_STOPS) {
            out[app][stop] = isHexColor(given[stop]) ? given[stop].trim().toUpperCase() : APP_SPLASH_DEFAULTS[app][stop];
        }
    }
    return out;
};

/**
 * Checks an admin `appSplash` payload. Returns a clean object, or throws a message naming the
 * first bad field. Apps that are left out keep their stored colours (merged by the caller).
 */
export const validateAppSplashPayload = (raw, current) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw new Error('appSplash must be an object');
    }
    const base = resolveAppSplash(current);
    for (const app of Object.keys(raw)) {
        if (!APP_SPLASH_APPS.includes(app)) throw new Error(`appSplash.${app} is not a known app`);
        const given = raw[app];
        if (!given || typeof given !== 'object') throw new Error(`appSplash.${app} must be an object`);
        for (const stop of APP_SPLASH_STOPS) {
            if (given[stop] === undefined) continue;
            if (!isHexColor(given[stop])) throw new Error(`appSplash.${app}.${stop} must be a colour like #3A1133`);
            base[app][stop] = given[stop].trim().toUpperCase();
        }
    }
    return base;
};

export const getPublicAppSplash = async () => {
    const settings = await getLandingSettings();
    return resolveAppSplash(settings?.appSplash);
};
