# Kaber Grocery Market — Native Android

Native Kotlin + Jetpack Compose client for the existing Kaber Grocery Market MERN marketplace. It uses the same production Express API; no duplicate backend or client-side authority for prices, stock, order permissions, delivery verification, or quota rules.

## Implemented modules

- Customer and staff authentication, customer registration email OTP, forgot/reset password.
- Guest marketplace browsing with a locally persisted guest basket; guest items merge into the authenticated server cart.
- Hyperlocal product catalogue using Android location permission and the API's latitude/longitude filters; manual refresh of location.
- Search, categories, product images, add-to-cart, quantity updates and server-backed cart.
- Customer address creation, deletion and default-address selection; COD checkout, order history and pending shop-order cancellation.
- Shop-owner dashboard, product creation and editing with compressed image upload, stock adjustment/deactivation, order status actions, COD collection, shop profile editing and order-acceptance control.
- Delivery partner dashboard, online/offline presence, GPS refresh, offer acceptance, assigned deliveries, OTP handover verification, history and password change.
- Admin overview, shop approval/rejection, order status controls, product visibility moderation, user activation/deactivation and reports.
- In-app notifications, unread badge, mark-read and mark-all-read.
- Android Keystore AES-GCM encryption for the saved session token. Guest cart data contains only product IDs and quantities.
- Razorpay Android Standard Checkout for shop quota reset. The app receives the public Key ID and payment order from the backend; payment signature and capture are verified by the backend. No Razorpay secret is packaged in the APK.

## Production API

Default API base URL:

    https://saas-kabeer-grocery-market-1.onrender.com/api

Override only for another environment:

    .\gradlew.bat assembleDebug -PAPI_BASE_URL=https://your-api.example.com/api

The app requires HTTPS; cleartext traffic is disabled. The Render service must have its production database, Cloudinary, email and Razorpay environment variables configured on the server.

## Build and test (run from android/)

    .\gradlew.bat test
    .\gradlew.bat assembleDebug -PAPI_BASE_URL=https://saas-kabeer-grocery-market-1.onrender.com/api

The GitHub Actions workflow runs JVM unit-test tasks and builds the debug APK. Debug APK artifacts are downloadable from the Actions run and expire after 30 days.

## Release signing

A debug APK is suitable for device QA. A Play Store / production release still requires a private signing keystore and securely configured signing credentials. Never commit the keystore, passwords, Razorpay secret, or backend environment file.

## QA status and limitations

The Android debug APK is CI-buildable and the JVM test task covers cart quantity bounds, paise rounding, phone-last-four, Indian mobile and PIN validation. Backend-backed screens and interactions are implemented against the repository's current API contracts, but a real-device end-to-end pass with valid customer, owner, delivery and admin accounts is still required. Customer and delivery location currently use the last known Android location and a manual refresh; continuous background GPS tracking, push-notification delivery, offline order submission, full product editing, and Android emulator/device regression automation remain follow-up work. A successful APK compile does not prove Render credentials, email OTP, Cloudinary uploads, or live Razorpay payments are configured correctly.
