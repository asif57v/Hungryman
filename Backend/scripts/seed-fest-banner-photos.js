// Sets the Home "Fest Banner" card's floating photos (landing settings festBanner.images /
// festBanner.vegImages) to hand-checked Unsplash photos. Absolute URLs, so they work on
// localhost and on the live server alike (local uploads would 404 on live).
// Only those two fields are touched; the previous values are printed before the update.
// Run: node scripts/seed-fest-banner-photos.js
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/db.js';

const u = (id) => `https://images.unsplash.com/photo-${id}?w=500&h=500&fit=crop`;

const NON_VEG = [
    u('1626074353765-517a681e40be'), // tandoori chicken
    u('1603894584373-5ac82b2ae398'), // butter chicken
    u('1631515243349-e0cb75fb8d3a'), // chicken biryani
    u('1599487488170-d11ec9c172f0'), // kebab skewers
    u('1617692855027-33b14f061079'), // tandoori platter with naan
    u('1565557623262-b51c2513a641'), // chicken curry with naan
    u('1628294895950-9805252327bc'), // chicken tikka
    u('1610057099443-fde8c4d50f91'), // roast chicken
];

const VEG = [
    u('1567188040759-fb8a883dc6d8'), // paneer tikka
    u('1606491956689-2ea866880c84'), // pav bhaji
    u('1601050690597-df0568f70950'), // samosa
    u('1630383249896-424e482df921'), // idli vada sambar
    u('1610192244261-3f33de3f55e4'), // chaat
    u('1505253716362-afaea1d3d1af'), // salad
    u('1599020792689-9fde458e7e17'), // veg bowl
    u('1589301760014-d929f3979dbc'), // idli
];

const run = async () => {
    await connectDB();
    const col = mongoose.connection.collection('food_landing_settings');
    const before = await col.findOne({}, { projection: { festBanner: 1 } });
    console.log('Before:', JSON.stringify(before?.festBanner ?? null));
    const res = await col.updateOne(
        {},
        { $set: { 'festBanner.images': NON_VEG, 'festBanner.vegImages': VEG } },
        { upsert: true }
    );
    console.log('Matched', res.matchedCount, 'modified', res.modifiedCount, 'upserted', res.upsertedCount);
    const after = await col.findOne({}, { projection: { festBanner: 1 } });
    console.log('After: images', after.festBanner.images.length, 'vegImages', after.festBanner.vegImages.length);
    await disconnectDB();
};

run().catch(async (err) => {
    console.error(err);
    try { await disconnectDB(); } catch { /* ignore */ }
    process.exit(1);
});
