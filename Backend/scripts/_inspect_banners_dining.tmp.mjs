import { connectDB, disconnectDB } from '../src/config/db.js';
import mongoose from 'mongoose';
await connectDB();
const db = mongoose.connection.db;
for (const c of ['food_hero_banners','food_dining_banners','food_under250_banners','food_dining_categories','food_dining_restaurants','food_dining_requests','food_dining_bookings']) {
  const docs = await db.collection(c).find({}).toArray();
  console.log('\n==', c, docs.length);
  for (const d of docs) console.log(JSON.stringify({_id:d._id,title:d.title,name:d.name,slug:d.slug,imageUrl:d.imageUrl,zoneId:d.zoneId,isActive:d.isActive,isEnabled:d.isEnabled,restaurantId:d.restaurantId,categoryIds:d.categoryIds,linked:d.linkedRestaurantIds,status:d.status}));
}
const zones = await db.collection('food_zones').find({}).project({name:1,isActive:1}).toArray();
console.log('\nzones', JSON.stringify(zones));
const rs = await db.collection('food_restaurants').find({status:'approved'}).project({restaurantName:1,zoneId:1,city:1,'location.city':1,pureVegRestaurant:1,diningSettings:1}).toArray();
console.log('\napproved restaurants', rs.length); for (const r of rs) console.log(JSON.stringify(r));
await disconnectDB();
