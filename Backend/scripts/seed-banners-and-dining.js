// Adds test content the admin panel would normally create, so the user app can be checked:
//   - Home hero banners (Banner Management)       -> food_hero_banners
//   - Dining banners (shown on the Dining page)    -> food_dining_banners
//   - Under-250 banners (Under ₹250 page)          -> food_under250_banners
//   - Dining categories + dining-enabled restaurants (Dining Management)
//
// Images are public Unsplash URLs (checked by eye), so they work on hungrymen.in too.
// Uploading from a localhost admin panel would save files on the laptop and 404 on live.
//
// Never deletes anything. Safe to re-run: records are matched by title / slug / restaurant and updated.
//
//   node scripts/seed-banners-and-dining.js           -> dry run, prints the plan only
//   node scripts/seed-banners-and-dining.js --apply   -> writes to the database in .env (MONGODB_URI)
//   add --hero-only to change only the home hero banners

import { connectDB, disconnectDB } from '../src/config/db.js';
import { FoodHeroBanner } from '../src/modules/food/landing/models/heroBanner.model.js';
import { FoodDiningBanner } from '../src/modules/food/landing/models/diningBanner.model.js';
import { FoodUnder250Banner } from '../src/modules/food/landing/models/under250Banner.model.js';
import { FoodDiningCategory } from '../src/modules/food/dining/models/diningCategory.model.js';
import { FoodRestaurant } from '../src/modules/food/restaurant/models/restaurant.model.js';
import {
    createDiningCategory,
    updateDiningCategory,
    updateDiningRestaurant
} from '../src/modules/food/dining/services/dining.service.js';

const APPLY = process.argv.includes('--apply');
// --hero-only: touch only the home hero banners (leaves dining / under-250 edits made in admin alone).
const HERO_ONLY = process.argv.includes('--hero-only');
const img = (id, w = 1200) => `https://images.unsplash.com/photo-${id}?w=${w}&q=80&auto=format&fit=crop`;

// Home hero banners. All global (no zoneId) so the 4 existing global banners keep showing.
// A banner linked to a restaurant is only shown in that restaurant's zone, and opens it on tap.
// restaurant: null = not linked, so it shows in every zone (tap does nothing).
const HERO_BANNERS = [
    { title: 'Biryani that hits the spot', ctaText: 'Order now', image: '1563379091339-03b21ab4a4f8', restaurant: null, sortOrder: 0 },
    { title: 'Tandoori Chicken, straight from the tandoor', ctaText: 'Order now', image: '1626074353765-517a681e40be', restaurant: 'Hungryman Kitchen', sortOrder: 10 },
    { title: 'Kashmiri Rogan Josh in Jammu', ctaText: 'Order now', image: '1596797038530-2c107229654b', restaurant: 'Hungryman Kitchen', sortOrder: 11 },
    { title: 'Hot curries and rice at Food Zone', ctaText: 'Order now', image: '1585937421612-70a008356fbe', restaurant: 'Food Zone', sortOrder: 12 },
    // Indore (added 2026-12-16): linked to Indore restaurants, so they show in Indore only.
    { title: 'Full thali, Maharashtrian style', ctaText: 'Order now', image: '1546833999-b9f581a1996d', restaurant: 'The Royal Maratha', sortOrder: 5 },
    { title: 'Hot samosas from Sarafa Street', ctaText: 'Order now', image: '1601050690597-df0568f70950', restaurant: 'Sarafa Street Bites', sortOrder: 6 },
    { title: 'Pav Bhaji loaded with butter', ctaText: 'Order now', image: '1606491956689-2ea866880c84', restaurant: 'Sarafa Street Bites', sortOrder: 7 },
    { title: 'Chicken curry with fresh naan', ctaText: 'Order now', image: '1565557623262-b51c2513a641', restaurant: 'Corporate Kitchen', sortOrder: 8 },
    { title: 'Chicken Biryani, slow cooked', ctaText: 'Order now', image: '1631515243349-e0cb75fb8d3a', restaurant: 'Corporate Kitchen', sortOrder: 9 },
];

// Dining page banners: title = tagline, ctaText = badge. Global so every city sees them
// (the Dining page asks for them without a zone).
const DINING_BANNERS = [
    { title: 'Book a table for the whole family', ctaText: 'DINE-IN', diningType: 'family-dining', image: '1517248135467-4c7edcad34c4', sortOrder: 1 },
    { title: 'Coffee, snacks and good company', ctaText: 'CAFE', diningType: 'cafe', image: '1544148103-0773bf10d330', sortOrder: 2 },
    { title: 'Dinner with friends, no waiting', ctaText: 'TABLE BOOKING', diningType: 'fine-dining', image: '1600891964599-f61ba0e24092', sortOrder: 3 },
];

const UNDER_250_BANNERS = [
    { title: 'Snacks under ₹250', ctaText: 'Explore', image: '1601050690597-df0568f70950', sortOrder: 1 },
    { title: 'Pav Bhaji and street food favourites', ctaText: 'Explore', image: '1606491956689-2ea866880c84', sortOrder: 2 },
    { title: 'Burgers that fit your budget', ctaText: 'Explore', image: '1568901346375-23c9450c58cd', sortOrder: 3 },
];

const DINING_CATEGORIES = [
    { name: 'Family Dining', slug: 'family-dining', image: '1552566626-52f8b828add9', sortOrder: 1 },
    { name: 'Fine Dining', slug: 'fine-dining', image: '1414235077428-338989a2e8c0', sortOrder: 2 },
    { name: 'Cafe', slug: 'cafe', image: '1554118811-1e0d58224f24', sortOrder: 3 },
    { name: 'Rooftop & Outdoor', slug: 'rooftop-outdoor', image: '1559339352-11d035aa65de', sortOrder: 4 },
    { name: 'Buffet', slug: 'buffet', image: '1555244162-803834f70033', sortOrder: 5 },
];

// Restaurants switched on for table booking (all approved, one per test city).
const DINING_RESTAURANTS = [
    { restaurant: 'Hungryman Kitchen', categories: ['family-dining', 'fine-dining'], maxGuests: 10 },
    { restaurant: 'Food Zone', categories: ['family-dining', 'cafe'], maxGuests: 8 },
    { restaurant: 'Corporate Kitchen', categories: ['family-dining', 'buffet'], maxGuests: 8 },
];

const restaurantCache = new Map();
async function findRestaurant(name) {
    if (restaurantCache.has(name)) return restaurantCache.get(name);
    const matches = await FoodRestaurant.find({ restaurantName: name, status: 'approved' })
        .select('_id restaurantName zoneId city')
        .lean();
    if (matches.length !== 1) {
        throw new Error(`Expected exactly 1 approved restaurant named "${name}", found ${matches.length}`);
    }
    restaurantCache.set(name, matches[0]);
    return matches[0];
}

async function upsertBanner(Model, label, key, fields) {
    const existing = await Model.findOne({ title: key }).lean();
    console.log(`  ${existing ? 'update' : 'create'} ${label}: "${key}"`);
    if (!APPLY) return;
    if (existing) {
        await Model.updateOne({ _id: existing._id }, { $set: fields });
    } else {
        await Model.create({ ...fields, isActive: true });
    }
}

async function main() {
    await connectDB();
    console.log(APPLY ? '\nAPPLY mode: writing to the database\n' : '\nDRY RUN: nothing is written (pass --apply)\n');

    console.log('Home hero banners');
    for (const b of HERO_BANNERS) {
        const r = b.restaurant ? await findRestaurant(b.restaurant) : null;
        const label = r ? `hero banner -> ${r.restaurantName} (${r.city})` : 'hero banner (all zones, not linked)';
        await upsertBanner(FoodHeroBanner, label, b.title, {
            title: b.title,
            ctaText: b.ctaText,
            imageUrl: img(b.image),
            linkedRestaurantIds: r ? [r._id] : [],
            zoneId: null,
            sortOrder: b.sortOrder,
        });
    }

    if (HERO_ONLY) {
        console.log(APPLY ? '\nDone (hero banners only).' : '\nDry run finished (hero banners only).');
        return;
    }

    console.log('Dining banners');
    for (const b of DINING_BANNERS) {
        await upsertBanner(FoodDiningBanner, 'dining banner', b.title, {
            title: b.title,
            ctaText: b.ctaText,
            diningType: b.diningType,
            imageUrl: img(b.image),
            zoneId: null,
            sortOrder: b.sortOrder,
        });
    }

    console.log('Under-250 banners');
    for (const b of UNDER_250_BANNERS) {
        await upsertBanner(FoodUnder250Banner, 'under-250 banner', b.title, {
            title: b.title,
            ctaText: b.ctaText,
            imageUrl: img(b.image),
            zoneId: null,
            sortOrder: b.sortOrder,
        });
    }

    console.log('Dining categories');
    for (const c of DINING_CATEGORIES) {
        const existing = await FoodDiningCategory.findOne({ slug: c.slug }).lean();
        console.log(`  ${existing ? 'update' : 'create'} category: ${c.name} (${c.slug})`);
        if (!APPLY) continue;
        const body = { name: c.name, slug: c.slug, imageUrl: img(c.image, 600), isActive: true, sortOrder: c.sortOrder };
        if (existing) await updateDiningCategory(String(existing._id), body);
        else await createDiningCategory(body);
    }

    console.log('Dining restaurants (table booking ON)');
    for (const d of DINING_RESTAURANTS) {
        const r = await findRestaurant(d.restaurant);
        console.log(`  enable ${r.restaurantName} (${r.city}): ${d.categories.join(', ')}, up to ${d.maxGuests} guests`);
        if (!APPLY) continue;
        const cats = await FoodDiningCategory.find({ slug: { $in: d.categories } }).select('_id slug').lean();
        const ordered = d.categories.map((s) => cats.find((c) => c.slug === s)).filter(Boolean);
        await updateDiningRestaurant(String(r._id), {
            isEnabled: true,
            maxGuests: d.maxGuests,
            categoryIds: ordered.map((c) => String(c._id)),
            primaryCategoryId: ordered[0] ? String(ordered[0]._id) : null,
        });
    }

    console.log(APPLY ? '\nDone.' : '\nDry run finished. Re-run with --apply to write.');
}

main()
    .catch((err) => {
        console.error('FAILED:', err.message);
        process.exitCode = 1;
    })
    .finally(() => disconnectDB());
