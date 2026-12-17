// Favourites / wishlist, saved on the user's account (Bearer USER).
// Every call resolves to data: { restaurants: [], dishes: [] } with the full saved lists.
import { api } from "./client";

export function getFavorites() {
  return api.get("/food/user/favorites");
}

// One-time upload of favourites kept on this device; the server adds only missing ones.
export function mergeFavorites(restaurants, dishes) {
  return api.post("/food/user/favorites/merge", { restaurants: restaurants ?? [], dishes: dishes ?? [] });
}

// Body: {slug*, name, cuisine, rating, deliveryTime, distance, priceRange, image}
export function addRestaurant(restaurant) {
  return api.post("/food/user/favorites/restaurants", restaurant ?? {});
}

export function removeRestaurant(slug) {
  return api.delete(`/food/user/favorites/restaurants/${encodeURIComponent(String(slug))}`);
}

// Body: {id*, restaurantId*, name, description, price, originalPrice, image, restaurantName,
// restaurantSlug, foodType, isSpicy, customisable}
export function addDish(dish) {
  return api.post("/food/user/favorites/dishes", dish ?? {});
}

export function removeDish(dishId, restaurantId) {
  return api.delete(
    `/food/user/favorites/dishes/${encodeURIComponent(String(restaurantId))}/${encodeURIComponent(String(dishId))}`,
  );
}
