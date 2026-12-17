import fs from 'fs';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { FoodExploreIcon } from '../src/modules/food/landing/models/exploreIcon.model.js';
await connectDB();
const u = (id) => `https://images.unsplash.com/photo-${id}?w=300&h=300&fit=crop&q=80`;
const MAP = { Offers: u('1568901346375-23c9450c58cd'), Gourmet: u('1414235077428-338989a2e8c0'), Collections: u('1424847651672-bf20a4b0982b') };
const docs = await FoodExploreIcon.find({ zoneId: null, label: { $in: Object.keys(MAP) } }).lean();
fs.writeFileSync(`scripts/_explore-icon-backup-${new Date().toISOString().replace(/[:.]/g,'-')}.json`, JSON.stringify(docs, null, 2));
for (const d of docs) { await FoodExploreIcon.updateOne({ _id: d._id }, { $set: { iconUrl: MAP[d.label] } }); console.log('updated', d.label, '->', MAP[d.label]); }
await disconnectDB(); process.exit(0);
