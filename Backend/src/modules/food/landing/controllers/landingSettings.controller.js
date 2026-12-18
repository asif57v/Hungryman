import { getLandingSettings, updateLandingSettings } from '../services/landingSettings.service.js';
import { getPublicAppSplash, validateAppSplashPayload } from '../services/appSplash.service.js';
import { sendResponse } from '../../../../utils/response.js';
import { ValidationError } from '../../../../core/auth/errors.js';

export const getAdminLandingSettingsController = async (req, res, next) => {
    try {
        const settings = await getLandingSettings();
        return sendResponse(res, 200, 'Landing settings fetched successfully', settings);
    } catch (error) {
        next(error);
    }
};

export const updateAdminLandingSettingsController = async (req, res, next) => {
    try {
        const payload = req.body || {};
        if (typeof payload !== 'object') {
            throw new ValidationError('Invalid settings payload');
        }

        if (payload.appSplash !== undefined) {
            const current = await getLandingSettings();
            try {
                payload.appSplash = validateAppSplashPayload(payload.appSplash, current?.appSplash);
            } catch (err) {
                throw new ValidationError(err.message);
            }
        }

        const updated = await updateLandingSettings(payload);
        return sendResponse(res, 200, 'Landing settings updated successfully', updated);
    } catch (error) {
        next(error);
    }
};

/** Public (no auth): launch-splash colours for the user / restaurant / delivery apps. */
export const getPublicAppSplashController = async (req, res, next) => {
    try {
        const appSplash = await getPublicAppSplash();
        return sendResponse(res, 200, 'App splash colours fetched', appSplash);
    } catch (error) {
        next(error);
    }
};
