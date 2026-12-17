import { connectDB, disconnectDB } from '../src/config/db.js';
import mongoose from 'mongoose';
await connectDB();
const s = await mongoose.connection.db.collection('payment_fee_settings').find({isActive:true}).sort({createdAt:-1}).limit(1).toArray();
const x=s[0]||{}; console.log('FEE', JSON.stringify({deliveryFee:x.deliveryFee,ranges:x.deliveryFeeRanges,freeUpTo:x.freeDeliveryUpTo,threshold:x.freeDeliveryThreshold,platform:x.platformFee,packaging:x.packagingFee}));
await disconnectDB();
