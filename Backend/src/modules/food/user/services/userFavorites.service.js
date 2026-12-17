import { FoodUser } from '../../../../core/users/user.model.js';
import { ValidationError } from '../../../../core/auth/errors.js';

// Caps keep one user document from growing without bound.
const MAX_RESTAURANTS = 200;
const MAX_DISHES = 300;

const str = (v, max = 300) => (v === undefined || v === null ? '' : String(v).trim().slice(0, max));
const num = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

export const sanitizeRestaurant = (input) => {
    if (!input || typeof input !== 'object') return null;
    const slug = str(input.slug, 200);
    if (!slug) return null;
    return {
        slug,
        name: str(input.name, 200),
        cuisine: str(input.cuisine, 200),
        rating: num(input.rating, 0),
        deliveryTime: str(input.deliveryTime, 50),
        distance: str(input.distance, 50),
        priceRange: str(input.priceRange, 50),
        image: str(input.image, 1000)
    };
};

export const sanitizeDish = (input) => {
    if (!input || typeof input !== 'object') return null;
    const id = str(input.id, 100);
    const restaurantId = str(input.restaurantId, 100);
    if (!id || !restaurantId) return null;
    return {
        id,
        restaurantId,
        name: str(input.name, 200),
        description: str(input.description, 1000),
        price: num(input.price, 0),
        originalPrice: input.originalPrice === undefined || input.originalPrice === null || input.originalPrice === ''
            ? null
            : num(input.originalPrice, null),
        image: str(input.image, 1000),
        restaurantName: str(input.restaurantName, 200),
        restaurantSlug: str(input.restaurantSlug, 200),
        foodType: str(input.foodType, 30),
        isSpicy: input.isSpicy === true,
        customisable: input.customisable === true
    };
};

const strip = (list = []) => list.map(({ addedAt, ...rest }) => rest);

export const listFavorites = async (userId) => {
    const user = await FoodUser.findById(userId).select('+favoriteRestaurants +favoriteDishes').lean();
    if (!user) throw new ValidationError('User not found');
    return {
        restaurants: strip(user.favoriteRestaurants || []),
        dishes: strip(user.favoriteDishes || [])
    };
};

export const addFavoriteRestaurant = async (userId, body) => {
    const restaurant = sanitizeRestaurant(body);
    if (!restaurant) throw new ValidationError('Restaurant slug is required');
    // Only pushes when the slug is not already saved, so double taps never duplicate.
    await FoodUser.updateOne(
        { _id: userId, 'favoriteRestaurants.slug': { $ne: restaurant.slug } },
        { $push: { favoriteRestaurants: { $each: [{ ...restaurant, addedAt: new Date() }], $slice: -MAX_RESTAURANTS } } }
    );
    return listFavorites(userId);
};

export const removeFavoriteRestaurant = async (userId, slug) => {
    const key = str(slug, 200);
    if (!key) throw new ValidationError('Restaurant slug is required');
    await FoodUser.updateOne({ _id: userId }, { $pull: { favoriteRestaurants: { slug: key } } });
    return listFavorites(userId);
};

export const addFavoriteDish = async (userId, body) => {
    const dish = sanitizeDish(body);
    if (!dish) throw new ValidationError('Dish id and restaurantId are required');
    await FoodUser.updateOne(
        {
            _id: userId,
            favoriteDishes: { $not: { $elemMatch: { id: dish.id, restaurantId: dish.restaurantId } } }
        },
        { $push: { favoriteDishes: { $each: [{ ...dish, addedAt: new Date() }], $slice: -MAX_DISHES } } }
    );
    return listFavorites(userId);
};

export const removeFavoriteDish = async (userId, restaurantId, dishId) => {
    const rid = str(restaurantId, 100);
    const did = str(dishId, 100);
    if (!rid || !did) throw new ValidationError('Dish id and restaurantId are required');
    await FoodUser.updateOne({ _id: userId }, { $pull: { favoriteDishes: { id: did, restaurantId: rid } } });
    return listFavorites(userId);
};

// One-time upload of favourites a device kept locally (guest use, or app versions before
// favourites were server-side). Adds what is missing; never removes saved entries.
export const mergeFavorites = async (userId, body) => {
    const current = await listFavorites(userId);

    const incomingRestaurants = Array.isArray(body?.restaurants) ? body.restaurants.slice(0, MAX_RESTAURANTS) : [];
    const incomingDishes = Array.isArray(body?.dishes) ? body.dishes.slice(0, MAX_DISHES) : [];
    const now = new Date();

    const slugs = new Set(current.restaurants.map((r) => r.slug));
    const newRestaurants = [];
    for (const raw of incomingRestaurants) {
        const r = sanitizeRestaurant(raw);
        if (!r || slugs.has(r.slug)) continue;
        slugs.add(r.slug);
        newRestaurants.push({ ...r, addedAt: now });
    }

    const dishKey = (d) => `${d.restaurantId}::${d.id}`;
    const dishKeys = new Set(current.dishes.map(dishKey));
    const newDishes = [];
    for (const raw of incomingDishes) {
        const d = sanitizeDish(raw);
        if (!d || dishKeys.has(dishKey(d))) continue;
        dishKeys.add(dishKey(d));
        newDishes.push({ ...d, addedAt: now });
    }

    if (newRestaurants.length === 0 && newDishes.length === 0) return current;

    // updateOne instead of save(): avoids re-validating the whole user (old addresses etc.).
    const push = {};
    if (newRestaurants.length) push.favoriteRestaurants = { $each: newRestaurants, $slice: -MAX_RESTAURANTS };
    if (newDishes.length) push.favoriteDishes = { $each: newDishes, $slice: -MAX_DISHES };
    await FoodUser.updateOne({ _id: userId }, { $push: push });
    return listFavorites(userId);
};
