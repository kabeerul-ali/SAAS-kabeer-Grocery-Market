# Kaber Grocery Market — Android

Native Android client for the existing Kaber Grocery Market MERN marketplace.

- Kotlin + Jetpack Compose + Material 3.
- Uses the existing Express/MongoDB API; no second backend.
- Separate customer and staff login audiences.
- Backend remains authoritative for prices, inventory, quotas, COD and permissions.
- No server credentials or payment secrets are embedded in the APK.

## Configure API URL (PowerShell, from android/)
    .\gradlew.bat assembleDebug -PAPI_BASE_URL=https://saas-kabeer-grocery-market-1.onrender.com/api

The Android client is configured for the deployed Render API. Override API_BASE_URL only when building against another environment. Release builds require HTTPS; cleartext traffic is disabled.

## Build and test (from android/)
    .\gradlew.bat test
    .\gradlew.bat assembleDebug -PAPI_BASE_URL=https://saas-kabeer-grocery-market-1.onrender.com/api
    .\gradlew.bat assembleRelease -PAPI_BASE_URL=https://saas-kabeer-grocery-market-1.onrender.com/api

## Current implementation scope
Compose-native customer/staff login, product/category browsing, quick-add basket, profile and role-aware API workspaces are in place. Checkout, address CRUD, signup/OTP recovery, shop registration/payment, interactive staff operations, delivery presence/offer/OTP workflows, push notifications, offline support and device regression tests are not yet complete. Do not treat this build as production-ready until those workflows are implemented and verified.
