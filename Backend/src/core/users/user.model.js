import mongoose from 'mongoose';

const userAddressSchema = new mongoose.Schema(
    {
        label: {
            type: String,
            enum: ['Home', 'Office', 'Other'],
            default: 'Home',
            index: true
        },
        street: {
            type: String,
            required: true,
            trim: true
        },
        additionalDetails: {
            type: String,
            default: '',
            trim: true
        },
        city: {
            type: String,
            required: true,
            trim: true
        },
        state: {
            type: String,
            required: true,
            trim: true
        },
        zipCode: {
            type: String,
            default: '',
            trim: true
        },
        phone: {
            type: String,
            default: '',
            trim: true
        },
        location: {
            type: {
                type: String,
                enum: ['Point'],
                default: 'Point'
            },
            coordinates: {
                // [lng, lat]
                type: [Number],
                default: undefined,
                validate: {
                    validator: (v) =>
                        v === undefined ||
                        (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n))),
                    message: 'location.coordinates must be [lng, lat]'
                }
            }
        },
        isDefault: {
            type: Boolean,
            default: false,
            index: true
        }
    },
    { _id: true, timestamps: true }
);

// Favourites keep a small snapshot of what the card showed, so the Favourites screen
// renders without extra lookups (same shape the apps used to keep in local storage).
const favoriteRestaurantSchema = new mongoose.Schema(
    {
        slug: { type: String, required: true, trim: true },
        name: { type: String, default: '', trim: true },
        cuisine: { type: String, default: '', trim: true },
        rating: { type: Number, default: 0 },
        deliveryTime: { type: String, default: '', trim: true },
        distance: { type: String, default: '', trim: true },
        priceRange: { type: String, default: '', trim: true },
        image: { type: String, default: '', trim: true },
        addedAt: { type: Date, default: Date.now }
    },
    { _id: false }
);

const favoriteDishSchema = new mongoose.Schema(
    {
        id: { type: String, required: true, trim: true },
        restaurantId: { type: String, required: true, trim: true },
        name: { type: String, default: '', trim: true },
        description: { type: String, default: '', trim: true },
        price: { type: Number, default: 0 },
        originalPrice: { type: Number, default: null },
        image: { type: String, default: '', trim: true },
        restaurantName: { type: String, default: '', trim: true },
        restaurantSlug: { type: String, default: '', trim: true },
        foodType: { type: String, default: '', trim: true },
        isSpicy: { type: Boolean, default: false },
        customisable: { type: Boolean, default: false },
        addedAt: { type: Date, default: Date.now }
    },
    { _id: false }
);

const userSchema = new mongoose.Schema(
    {
        phone: {
            type: String,
            required: true,
            trim: true
        },
        countryCode: {
            type: String,
            default: '+91'
        },
        name: {
            type: String
        },
        email: {
            type: String
        },
        profileImage: {
            type: String,
            default: ''
        },
        fcmTokens: {
            type: [String],
            default: []
        },
        fcmTokenMobile: {
            type: [String],
            default: []
        },
        pushDevices: {
            type: [{
                fcmToken: { type: String, trim: true },
                voipToken: { type: String, trim: true },
                pushPlatform: { type: String, enum: ["web", "mobile"], default: "mobile" },
                devicePlatform: { type: String, enum: ["ios", "android", "web", "unknown"], default: "unknown" },
                appRole: { type: String, trim: true },
                deviceId: { type: String, trim: true },
                lastSeenAt: { type: Date, default: Date.now }
            }],
            default: []
        },
        dateOfBirth: {
            type: Date,
            default: null
        },
        anniversary: {
            type: Date,
            default: null
        },
        gender: {
            type: String,
            enum: ['male', 'female', 'other', 'prefer-not-to-say', ''],
            default: ''
        },
        referralCode: {
            type: String
        },
        referredBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'FoodUser',
            default: null,
            index: true
        },
        referralCount: {
            type: Number,
            default: 0,
            min: 0
        },
        isVerified: {
            type: Boolean,
            default: false
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true
        },
        flag: {
            type: String,
            enum: ['red', 'green'],
            default: 'green',
            index: true
        },
        codEnabled: {
            type: Boolean,
            default: true,
            index: true
        },
        role: {
            type: String,
            default: 'USER'
        },
        /** Service zone the customer picked at login; admins filter customers by it. */
        zoneId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'FoodZone',
            default: null,
            index: true
        },
        addresses: {
            type: [userAddressSchema],
            default: []
        },
        favoriteRestaurants: {
            type: [favoriteRestaurantSchema],
            default: [],
            select: false
        },
        favoriteDishes: {
            type: [favoriteDishSchema],
            default: [],
            select: false
        },
        lastKnownLocation: {
            type: {
                type: String,
                enum: ['Point'],
                default: 'Point'
            },
            coordinates: {
                type: [Number],
                default: undefined
            },
            latitude: { type: Number },
            longitude: { type: Number },
            address: { type: String, trim: true, default: '' },
            formattedAddress: { type: String, trim: true, default: '' },
            city: { type: String, trim: true, default: '' },
            state: { type: String, trim: true, default: '' },
            area: { type: String, trim: true, default: '' },
            accuracy: { type: Number },
            updatedAt: { type: Date }
        }
    },
    {
        collection: 'food_users',
        timestamps: true
    }
);

userSchema.index({ phone: 1 }, { unique: true });
userSchema.index({ 'addresses.location': '2dsphere' });

export const FoodUser = mongoose.model('FoodUser', userSchema);

