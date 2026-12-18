# Mobile apps: bugs found during phone testing

Device: realme 6 (Android 11). Backend: local server against the production database.
Testing done on 2026-12-04 (several sessions). Live test order: FOD-1566343 (Butter Naan ₹45, Cash on Delivery).

**Live order result:** FOD-1566343 went through the whole flow on phones: placed, accepted, ready, rider offer accepted, reached pickup, pickup OTP, picked up, reached drop, drop OTP (2998, pushed to customer), cash ₹45 collected, delivered. All backend calls returned 200, and push notifications reached customer and rider at each step. At the drop the cash amount was shown correctly (₹45.00), so D4 only affects the incoming offer popup.

Status key: FIXED = changed in code and checked on the phone, OPEN = not fixed yet, CHECK = seen once, needs confirming, DATA = wrong or missing data in admin, not a code bug.

## User app (com.hungryman.user)

| # | Status | Bug | Where seen |
|---|---|---|---|
| U9 | FIXED | Login impossible: the app asked for a 6-digit OTP but the backend sends 4 digits, so Verify never worked. OTP length set to 4 in `LoginScreen.js`. | Login |
| U10 | FIXED | Category page search box: typed text was cut off at the top (Android TextInput default padding). Fixed in `components/browse/CategoryParts.js`. | Category page |
| U1 | FIXED (2026-12-17, checked on phone) | Restaurant menu content goes under the Android navigation bar. The ADD button of the last visible item sits on top of the system Back button, so tapping ADD can press Back. | Restaurant menu page |
| U7 | OPEN | Orders tab: "Rate restaurant & delivery" link at the bottom of the card is half hidden behind the bottom tab bar (same safe-area/padding issue as U1). | Your Orders |
| U11 | FIXED (2026-12-17, checked on phone) | When scrolling, content shows behind the status bar (the clock/battery strip at the top). | Restaurant page |
| U3 | FIXED (2026-12-17, needs phone check) | Search screen: search box text clipped at the top (input text not vertically centred). Same cause as U10, but on the main search screen. | Search screen |
| U2 | OPEN | Distance differs between screens for the same restaurant: 0.2 km in search results, 1.4 km on the restaurant page. | Search, then Corporate Kitchen |
| U12 | FIXED (2026-12-17, checked on phone) | Rating (4.8) is shown twice on the restaurant page. Might be intentional design; needs a decision. | Restaurant page |
| U6 | CHECK | After the order was already delivered, opening the app showed an old in-app banner "Delivery partner assigned … FOD-1566343". Old notifications seem to replay on app start. | App start |
| U4 | CHECK | Cart shows only "Total ₹45" with no bill breakdown (delivery fee / taxes). Probably a result of B1. | Cart |
| U13 | OPEN | Restaurant page first requests the restaurant by name (`the-royal-maratha`), gets 404, then loads it by ID. Works, but every visit makes one wasted request. | Backend log |
| U15 | FIXED (2026-12-17, checked on phone) | Home banner carousel: a portrait banner filled only the middle third of the slot, grey bars both sides (`contentFit="contain"` in a fixed 180 dp slot). Now `cover`, `components/home/HeroBanner.js`. Found on the Play Store build vc2. | Home banner |
| U16 | FIXED (2026-12-17, needs phone check) | "Recommended for you" tiles: a blank white pill next to the rating. It was the carousel's active dot: 32 dp per dot overflowed the narrow tile. Dots now shrink to fit (`RestaurantImageCarousel.js`). | Home, Recommended |
| U17 | FIXED (2026-12-17, checked on phone) | Gourmet card: the rating badge, the carousel's veg/non-veg mark and the dish tag ("Hyderabadi Chicken D…") all sat top-left on top of each other. New `hideDishTag` prop on the carousel, used by Gourmet and Recommended tiles. | Home, Gourmet |
| U18 | FIXED (2026-12-17, checked on phone) | Restaurant page showed "New" under a 4.6 rating (rating set, review count 0). Now no caption in that case. | Restaurant page |
| U19 | FIXED (2026-12-17, checked on phone) | Restaurant page: a large empty gap above the first menu section (an empty 24 dp block rendered even when the menu had dishes). | Restaurant page |
| U20 | FIXED (2026-12-17, checked on phone) | "NEAR & FAST" shown on 5.6 km and 6.8 km restaurants. Now only up to 3 km; farther tiles show "6.8 KM AWAY". | Home, Recommended |
| U22 | FIXED (2026-12-17, needs phone check) | Login OTP: after 4 digits nothing happens and "Verify & Login" sits behind the keyboard. Keyboard now closes when the 4th digit is typed; keyboard ✓ also verifies (`LoginScreen.js`). | Login |
| U24 | FIXED (2026-12-17, needs phone check; web too) | Orders: raw payment code "cod_pending" shown to the user. Now "Pay on delivery" / "Not charged" (cancelled) / "Payment pending" / "Payment failed" / "Refunded". | Your Orders |
| U25 | FIXED (2026-12-17, needs phone check; web too) | Home active-order card shows "Restaurant" instead of the restaurant name (name was read from the wrong field for API orders). | Home |
| U26 | FIXED (2026-12-17, needs phone check; web too) | Cancelled order card shows "Restaurant Cancelled" + reason twice. Kept only the footer one. | Order History |
| U27 | FIXED (2026-12-17, needs phone check; web too) | A cancelled Cash on Delivery order says "Refund will be processed in 24-48 hours". Now only for online payments. | Order History |
| U28 | OPEN | Home: the last restaurant card's prices are hidden behind the floating active-order / cart card (list has no bottom space for them). | Home |
| U29 | FIXED (2026-12-17, needs phone check; web too) | With an active order AND items in cart, the order card covered the cart pill, so Checkout could not be tapped. The order card now moves above the cart pill. | Home |
| U30 | CLOSED (2026-12-17: FOD-6462658 cancelled_by_restaurant via API, user OK) | Test user 6261387233 has order FOD-6462658 (09 Dec) stuck in "Preparing"; it shows in "Today's Orders" and as "Arriving in 1 min" on Home. Close it from admin/restaurant. | Orders, Home |
| U31 | FIXED in code (2026-12-17, not deployed) | Cart delivers to the saved default address, not the location shown on Home. Home showed "South Tukoganj, Indore" but test order FOD-4326329 went to the saved Jammu address (337/1 Preet Nagar). `CartScreen.js` picks `selectedAddress \|\| savedAddress \|\| currentLocation` in the default mode. Backend accepted an Indore restaurant delivering ~1000 km away (no distance/zone check).  Fix: cart now delivers to the Home location; a saved address is preselected only if it is within 300 m of it (app `CartScreen.js` + web `Cart.jsx`). Backend `createOrder` now rejects an address outside the restaurant zone (`ADDRESS_OUT_OF_ZONE`, helper `zoneServesPoint` in `utils/geo.js`). | Cart, checkout |
| U32 | CHECK | Corporate Kitchen cart showed Platform fee, Packaging and GST all ₹0 (Sarafa showed ₹5 / ₹10 / GST). Probably because fees follow the Jammu delivery zone (U31); recheck after U31. | Cart bill |
| U33 | FIXED (app + web) | Distance differs: search card says "0.2 KM", restaurant page says "1.4 km" for Corporate Kitchen.  Restaurant page shows road distance from the API, search showed straight-line distance. Search now shows the API road distance (`distanceText`) first. | Search vs restaurant page |
| U34 | FIXED (app + web) | Adding an item from another restaurant only shows a red error "Cart already contains items from ..."; no "Replace cart" option.  Now asks "Replace cart items?" and starts a new cart on Replace (app `CartContext.js` Alert, web `window.confirm`). | Restaurant page |
| U35 | FIXED (app only) | Active-order card on Home was see-through: the "What's on your mind" heading showed through it. The card used the web's `bg-white/95`, but RN has no backdrop-blur; now solid white (`OrderTrackingCard.js`). Web is fine because of `backdrop-blur-xl`. Verified on phone 2026-12-17. | Home |
| U36 | FIXED (app, build pending) | Under ₹250 tab reloaded on every visit: 2.2 s scan animation replayed on each focus, and the first visit fetched everything from scratch. Now `prefetchUnder250` (called from `(tabs)/_layout.js` once the zone is known) loads categories, banners, price limit, restaurants and the first 5 menus at app open into the session cache; the tab shows the cache instantly, waits for a running prefetch instead of refetching, and the scan intro plays at most once per session and never when cached. | Under ₹250 |
| ALL-SPLASH | DONE (all 3 apps, build pending) | Splash redesign: rounded logo on each app's brand gradient (user plum, restaurant crimson, delivery blue), role line + partner badge, slim progress bar, hungrymen.in footer; native splash uses the same `splash-logo.png` (padded for the Android 12 circle mask) and middle colour. | Launch |
| U4 | FIXED (checked 2026-12-17) | Cart now shows the full bill: item total, delivery fee (free over ₹90), platform fee ₹5, packaging ₹10, GST. | Cart |
| U7 | FIXED (checked 2026-12-17, no code change) | "Rate restaurant & delivery" link is fully visible on Play Store build vc2. | Your Orders |
| U21 | DATA | Veg Burger photo is a screenshot of a web page about enzymes. The Royal Maratha's gourmet image is a photo of a man. | Home |
| U5 | DATA | Butter Naan uses a samosa photo. | Corporate Kitchen menu |
| U8 | DATA | Categories "Panner Kolhapuri" and "South Indian" have no image (grey placeholder), and "Panner" is misspelled (should be "Paneer"). Pizza and Paneer Kolhapuri categories have no restaurants, so they show empty. | Home, categories |
| U14 | DATA | "Under ₹250" page: top banner is an empty pink box because no banner is uploaded for this page in admin. | Under ₹250 |

## Restaurant app (com.hungryman.restaurant)

| # | Status | Bug | Where seen |
|---|---|---|---|
| R5 | FIXED | Login asked for a 6-digit OTP; backend sends 4 digits. Fixed to 4. | Login |
| R4 | FIXED | Active order card: the action buttons (NO RIDER / Resend / MARK READY) took all the width and squeezed "ETA 24 mins" and the date into a one-letter-wide column (text broke letter by letter). `OrderCard.js` bottomRow now wraps the buttons to a second line. | Orders list |
| R1 | NOT REPRODUCED (2026-12-17) | Retested with new order FOD-4326329: slide-to-accept in the popup, Orders list showed PREPARING at once. Old note: After sliding to accept, the order card stays "PENDING" although the database has `orderStatus: preparing`. Shows "PREPARING" only after the app reloads. "Mark Ready" updates the card immediately, so only the accept flow fails to refresh the list. | Orders list |
| R2 | BY DESIGN (user, 2026-12-17: floating tab bar with list showing below is intentional) | Floating bottom tab bar leaves a gap above the system navigation bar; list content shows through that gap. Cosmetic. | All tabs |
| R3 | FIXED (app + web, 2026-12-17, checked on phone) | Feedback, Reviews tab: no "No reviews" empty state; search box and filter button do nothing (same as the web version). Now: search filters by customer, text and order number; filter opens a "Sort reviews" sheet (Newest / Oldest / Best / Worst rated); empty states added. Web: Reset also called an undefined `setIsFilterApply()`, fixed. | Feedback tab |
| R6 | DATA | Order list shows grey boxes instead of some photos (images missing on server, see B3). "Hot Gulab Jamun" uses a crepe/strawberry photo. | Orders list |
| R7 | NOT A BUG | Chef-hat icon under the status bar on Login: only happens because the keyboard scrolls the page up. | Login |
| R8 | FIXED (app + web) | Login button said "Get Start"; now "Get Started". | Login |
| R9 | FIXED (checked on phone) | Keyboard stayed open on the Orders screen after OTP login. `OtpScreen.js` now calls `Keyboard.dismiss()`. | After login |
| R10 | FIXED (checked on phone) | Back right after login went to the Login screen. `OtpScreen.js` now clears the auth stack (`dismissAll`) before `replace`. | After login |
| R11 | FIXED (app + web) | Complaints date chip showed raw "last5days"; now "Last 5 Days". | Feedback, Complaints |
| R12 | FIXED (app + web) | Inventory category chip said "1 ITEMS"; now "1 ITEM". | Inventory |
| R13 | CHECK | Once, Android "Display over other apps" settings opened after pressing Back. That screen opens only from the "Allow" banner; not reproduced. | Orders |
| R15 | FIXED (app; web guard) | Inventory item card: "● Live" was squeezed and broke letter by letter (looked like a green ":"). `InventoryParts.js` itemActions now wraps. Checked on phone. | Inventory |
| R16 | NOT A BUG | Floating "Menu" button on Inventory covers the item's toggle / thumbs-up while scrolling (like U28).  The list has 128 px extra bottom padding, so every row can be scrolled clear of the button. | Inventory |
| R17 | FIXED (app + web; app checked on phone 2026-12-17, card ~780 px -> ~315 px; web Inventory.jsx not deployed) | Sticky "Search and manage menu inventory" card took ~40% of the screen. Removed title + summary; search, Filters (icon) and "+ Add" in one 40 px row; smaller chips; "Clear" moved into the chip row (`InventoryParts.js`). | Inventory |
| R14 | CLOSED (2026-12-17: FOD-6462658 cancelled; FOD-4326329 too) | Order FOD-6462658 shows "ETA 0 mins" and is still "Preparing" since Dec 9/10 (same as U30). | Orders list |

## Delivery app (com.hungryman.delivery)

| # | Status | Bug | Where seen |
|---|---|---|---|
| D7 | FIXED | Login asked for a 6-digit OTP; backend sends 4 digits. Fixed to 4. | Login |
| D1 | FIXED | Red error after login: "expo-notifications: Custom sound 'default' not found". The "Trip updates" channel set `sound: "default"`. Removed in `src/lib/push.js`. | After login |
| D4 | FIXED (2026-12-09, needs phone check) | The new order offer for COD order FOD-1566343 (₹45) showed **₹0.00, "PAID, Pre-paid Online, Do NOT collect cash"**, restaurant "Address not available", customer "Location not available", "?? KM / ?? MINS". A real rider would not collect the cash. Cause: with the app in the foreground, the FCM handler (`DeliveryContext.js` setForegroundPushHandler, `type === "new_order"`) queues a placeholder offer that has only the order id, then relies on `recoverDeliveryState()` to fill it in, which did not happen here. `getOrderPaymentInfo()` (`lib/delivery/orderLocation.js`) treats missing payment data as PAID. Fix: never default unknown payment to PAID (show "loading payment…" and block accept until known), and fetch the order before showing the offer. **Fix:** the foreground FCM handler now keeps the push data (payment method, total, addresses, earning; `offerFromPushData` in `lib/delivery/orders.js`); unknown payment shows "CHECKING, loading payment details" and Slide to Accept stays locked (`getOrderPaymentInfo` returns `isUnknown`); offers missing payment re-read `/orders/available` without the 2.5 s cache, up to 4 times; the over-other-apps card is not shown until payment is known. | Incoming offer popup |
| D3 | FIXED (2026-12-09, needs phone check) | Going online on a low-RAM phone fails in a loop: the shift selfie opens the external camera app (`ImagePicker.launchCameraAsync` in `src/lib/shift.js`). Android kills the delivery app in the background, it restarts from scratch, and the photo is lost. The app never calls `ImagePicker.getPendingResultAsync()` to recover it. Real riders on cheap phones will hit this. Fix: recover the pending result on start, or use an in-app camera (`expo-camera`). **Fix:** a marker is saved before the camera opens; after a restart FeedScreen calls `recoverPendingShiftSelfie()` (`lib/shift.js`, `ImagePicker.getPendingResultAsync`) and reopens Verify Identity with the photo already taken. The app can still be killed by Android, but the photo is no longer lost. | Feed, Go Online, selfie |
| D5 | CHECK | Right after accepting, before reaching the restaurant or picking up, the trip screen already shows a "MARK AS DELIVERED" button next to "Slide to reach". Check whether it can skip pickup and OTP. | Trip screen |
| D6 | OPEN | Collect Payment sheet uses a dollar "$" icon for an INR cash amount. Use a rupee icon. Cosmetic. | Drop, Collect Payment |
| D2 | CHECK | Profile shows "Shift started at 04:30 pm" while the phone clock was 4:05 pm. Either an old shift with no date shown, or a timezone error. | Profile tab |
| D8 | DATA | Shift selfie in Profile is blank (image missing on server, see B3). | Profile tab |

## Website (Frontend, localhost:5173)

| # | Status | Bug | Where seen |
|---|---|---|---|
| W1 | FIXED (2026-12-05) | Website login failed with "Invalid OTP" although 1234 is correct (restaurant seen; user and delivery had the same code). The OTP pages take 4 digits, but `services/api/auth.js` rejected anything shorter than 6 digits before calling the backend, and the page shows its generic "Invalid OTP" message for any error. Changed to 4 digits (`OTP_LENGTH`). | Restaurant login (web) |
| W2 | FIXED (2026-12-05) | Restaurant OTP page: the 4 boxes sat on the left of the card with empty space on the right (grid was still 6 columns). Now 4 columns, centred. User and delivery OTP pages were already fine. | Restaurant login (web) |
| W3 | CHECK | Restaurant website: Logout is only inside the profile icon of the "Explore more" header, and that header did not show (only the red top bar), so the user could not find Logout. | Restaurant Explore (web) |
| W4 | FIXED (2026-12-05) | Socket server (port 5001) was not running, so rider offers and new orders never reached the screens in real time (order FOD-5754382 was offered in the database but not shown). Started it. | Backend |
| B4 cause | INFO | Riders with no saved GPS location ("Rider Punjab / Mumbai / Bangalore") get every order's offer from any city: `order-dispatch.service.js` lines 159-167 treat "no location" as eligible. "Corporate Delivery Express" also stayed online since 2026-12-04 with an old location. | Dispatch |

## All apps

| # | Status | Bug | Where seen |
|---|---|---|---|
| A1 | OPEN | Warning on every start: `unstable_settings.initialRouteName` is deprecated, use `unstable_settings.anchor`. Developer warning only. | Metro log |

## Backend / admin settings

| # | Status | Bug | Where seen |
|---|---|---|---|
| B7 | FIXED | Push notifications reached Android phones with no title and no text (Android notification block had no text). Affected order updates for users and all rider alerts. Fixed in `Backend/src/core/notifications/firebase.service.js`. | All push notifications |
| B8 | FIXED | Saving the push token right after login gave a 500 error (`VersionError`) because the app sends the token twice at once. Backend now re-reads and retries. Same file. | Login |
| B9 | FIXED | "SenderId mismatch": the apps and the backend used different Firebase projects. All now use `hungryman-a464c`. | Push notifications |
| B10 | FIXED (needs restart + phone check) | New orders reached the restaurant, and offers reached the rider, only after a refresh or app reopen. Cause: the API (`server.js`) does not run Socket.IO; it sends events through a Redis emitter to `socket-server.js`. With `REDIS_ENABLED=false`, `getIO()` returned a do-nothing mock, so every real-time event (new_order, order_status_update, new_order_available, OTPs) was dropped silently. The apps stayed connected to port 5001, so the restaurant app's fallback poll (runs only while the socket is down) never started. Firebase RTDB, the rider's other channel, is also off (B2). Fix: without Redis, `getIO()` now forwards emits over localhost to `POST /internal/emit` on the socket server (loopback only, key derived from the JWT secret). `src/config/socket.js`, `socket-server.js`. Tested with a test socket on port 5099. | All apps |
| B1 | OPEN | `POST /food/orders/calculate` fails with 400 "Base delivery fee is not configured by admin", but the order is still placed. FOD-1566343 was saved with `deliveryFee: 0`, total ₹45. Admin needs to set the base delivery fee, and the app should stop checkout when pricing fails instead of placing the order. | User app checkout |
| B6 | CHECK | Rider was credited ₹35 earnings for FOD-1566343, while the order's delivery fee was ₹0 (see B1). The platform pays the rider out of its own margin on a ₹45 order. Check rider commission rules and fix B1. | Delivery completion |
| B4 | OPEN | Dispatch offered the Indore order to riders named "Hungryman Rider Punjab / Mumbai / Bangalore" as well as the Indore rider (`dispatch.offeredTo`, attempt 2). Either their saved locations are near Indore (test data) or the radius filter is not applied. Check rider locations and `listNearbyOnlineDeliveryPartners`. | Backend dispatch |
| B2 | OPEN | Firebase init error on backend start: "Can't determine Firebase Database URL" (`VITE_FIREBASE_DATABASE_URL` empty in Admin, Environment). Needed for live rider tracking. | Backend log |
| B3 | OPEN | Uploaded images missing on server (404): `img_1a27adad02.webp`, `img_287a413eb5.webp`, `img_fd0635adbd.webp`, `img_a4d9b0daba.webp`, and the main logo `img_360b596cca.webp`. Re-upload from admin. | All apps |
| B5 | INFO | BullMQ/Redis not available locally, so dispatch timeouts use the `setTimeout` fallback. Fine for local testing; production needs Redis. | Backend log |
