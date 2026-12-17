import { sendResponse } from '../../../../utils/response.js';
import {
    listFavorites,
    addFavoriteRestaurant,
    removeFavoriteRestaurant,
    addFavoriteDish,
    removeFavoriteDish,
    mergeFavorites
} from '../services/userFavorites.service.js';

const handle = (message, fn, status = 200) => async (req, res, next) => {
    try {
        const result = await fn(req);
        return sendResponse(res, status, message, result);
    } catch (err) {
        next(err);
    }
};

export const listFavoritesController = handle('Favorites retrieved successfully', (req) =>
    listFavorites(req.user.userId)
);

export const addFavoriteRestaurantController = handle('Restaurant added to favorites', (req) =>
    addFavoriteRestaurant(req.user.userId, req.body)
);

export const removeFavoriteRestaurantController = handle('Restaurant removed from favorites', (req) =>
    removeFavoriteRestaurant(req.user.userId, req.params.slug)
);

export const addFavoriteDishController = handle('Dish added to favorites', (req) =>
    addFavoriteDish(req.user.userId, req.body)
);

export const removeFavoriteDishController = handle('Dish removed from favorites', (req) =>
    removeFavoriteDish(req.user.userId, req.params.restaurantId, req.params.dishId)
);

export const mergeFavoritesController = handle('Favorites synced successfully', (req) =>
    mergeFavorites(req.user.userId, req.body)
);
