package com.example.kabeergrocerymarket

import android.Manifest
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.location.LocationManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import coil3.compose.AsyncImage
import com.example.kabeergrocerymarket.data.ApiClient
import com.example.kabeergrocerymarket.data.CartRules
import com.razorpay.Checkout
import com.razorpay.PaymentData
import com.razorpay.PaymentResultWithDataListener
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.io.ByteArrayOutputStream

private val Green = Color(0xFF176B45)
private val DeepGreen = Color(0xFF104A32)
private val Mint = Color(0xFFE8F5E8)
private val Lime = Color(0xFFD8F49A)
private val Ink = Color(0xFF17251E)
private val Muted = Color(0xFF718078)
private val Page = Color(0xFFF5F7F2)
private val Danger = Color(0xFFB54735)

class MainActivity : ComponentActivity(), PaymentResultWithDataListener {
    var paymentResultHandler: ((Boolean, String?, String?, String?) -> Unit)? = null
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(245, 247, 242)
        window.navigationBarColor = android.graphics.Color.WHITE
        Checkout.preload(applicationContext)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Green, secondary = Color(0xFF72A94B), background = Page, surface = Color.White, onBackground = Ink, error = Danger)) {
                GroceryApp(ApiClient(applicationContext))
            }
        }
    }

    fun launchQuotaPayment(keyId: String, orderId: String, amountPaise: Int, email: String, phone: String) {
        val options = JSONObject()
            .put("name", "Kaber Grocery Market")
            .put("description", "Shop order quota reset")
            .put("order_id", orderId)
            .put("currency", "INR")
            .put("amount", amountPaise.toString())
            .put("theme.color", "#176B45")
            .put("prefill", JSONObject().put("email", email).put("contact", phone))
            .put("retry", JSONObject().put("enabled", true).put("max_count", 3))
        Checkout().apply { setKeyID(keyId) }.open(this, options)
    }

    override fun onPaymentSuccess(razorpayPaymentId: String?, paymentData: PaymentData) {
        paymentResultHandler?.invoke(true, paymentData.orderId, paymentData.paymentId ?: razorpayPaymentId, paymentData.signature)
        paymentResultHandler = null
    }

    override fun onPaymentError(errorCode: Int, response: String, paymentData: PaymentData) {
        paymentResultHandler?.invoke(false, null, null, null)
        paymentResultHandler = null
    }

}

private fun JSONObject.s(key: String, fallback: String = ""): String =
    optString(key).takeIf { it.isNotBlank() && it != "null" } ?: fallback
private fun JSONObject.rows(key: String): List<JSONObject> {
    val a = optJSONArray(key) ?: return emptyList()
    return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
}
private fun JSONObject.payload(): JSONObject = optJSONObject("data") ?: JSONObject()
private fun JSONObject.listData(): List<JSONObject> {
    val value = opt("data")
    if (value is JSONArray) return (0 until value.length()).mapNotNull { value.optJSONObject(it) }
    if (value is JSONObject) {
        for (key in listOf("items", "orders", "products", "shops", "users", "deliveryBoys", "payments", "logs", "notifications")) {
            val a = value.optJSONArray(key)
            if (a != null) return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
        }
    }
    return emptyList()
}
private fun rupees(value: Double) = "₹" + String.format("%.2f", value)
private fun label(value: String) = value.replace('_', ' ').replaceFirstChar { it.uppercase() }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun GroceryApp(api: ApiClient) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val guestPrefs = remember { context.getSharedPreferences("kaber_guest_cart", Context.MODE_PRIVATE) }
    var user by remember { mutableStateOf<JSONObject?>(null) }
    var productImageBytes by remember { mutableStateOf<ByteArray?>(null) }
    var customerLat by remember { mutableStateOf<Double?>(null) }
    var customerLng by remember { mutableStateOf<Double?>(null) }
    var locationLabel by remember { mutableStateOf("Choose delivery location") }
    var boot by remember { mutableStateOf(api.token != null) }
    var page by remember { mutableStateOf("Home") }
    var staff by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var authMode by remember { mutableStateOf("login") }
    var fullName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var otp by remember { mutableStateOf("") }
    var nextPassword by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("") }
    var products by remember { mutableStateOf(emptyList<JSONObject>()) }
    var categories by remember { mutableStateOf(emptyList<JSONObject>()) }
    var cartItems by remember { mutableStateOf(emptyList<JSONObject>()) }
    var guestJson by remember { mutableStateOf(guestPrefs.getString("items", "{}") ?: "{}") }
    var addresses by remember { mutableStateOf(emptyList<JSONObject>()) }
    var orders by remember { mutableStateOf(emptyList<JSONObject>()) }
    var rows by remember { mutableStateOf(emptyList<JSONObject>()) }
    var dashboard by remember { mutableStateOf(JSONObject()) }
    var selectedAddress by remember { mutableStateOf("") }
    var last4 by remember { mutableStateOf("") }
    var checkoutIdempotencyKey by remember {
        mutableStateOf(guestPrefs.getString("checkout_key", null) ?: UUID.randomUUID().toString().replace("-", "").also {
            guestPrefs.edit().putString("checkout_key", it).apply()
        })
    }
    var roleFilter by remember { mutableStateOf("customer") }
    var notifications by remember { mutableStateOf(emptyList<JSONObject>()) }
    var unreadCount by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var deliveryOtp by remember { mutableStateOf("") }
    var deliveryOrderId by remember { mutableStateOf("") }
    var showOtpDialog by remember { mutableStateOf(false) }
    val locationPermissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        if (grants.values.any { it }) setDeliveryPresence(context, api, true, scope, { error = it; notice = null }, { notice = it })
        else { error = "Location permission is needed to receive nearby delivery offers."; notice = null }
    }

    val customerLocationLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
        if (grants.values.any { it }) {
            val location = lastKnownAndroidLocation(context)
            if (location != null) {
                customerLat = location.latitude; customerLng = location.longitude; locationLabel = "Using your current location"
            } else { error = "Turn on device location and try again."; notice = null }
        } else { error = "Location permission was denied. You can still browse all active stores."; notice = null }
    }
    val productImageLauncher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        productImageBytes = uri?.let { selected -> runCatching {
            val original = context.contentResolver.openInputStream(selected)?.use { it.readBytes() } ?: return@runCatching null
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(original, 0, original.size, bounds)
            var sample = 1
            while (bounds.outWidth / sample > 1600 || bounds.outHeight / sample > 1600) sample *= 2
            val bitmap = BitmapFactory.decodeByteArray(original, 0, original.size, BitmapFactory.Options().apply { inSampleSize = sample })
                ?: return@runCatching null
            ByteArrayOutputStream().use { output ->
                bitmap.compress(Bitmap.CompressFormat.JPEG, 84, output)
                bitmap.recycle()
                output.toByteArray()
            }
        }.getOrNull() }
        if (productImageBytes == null) { error = "Could not read the selected image."; notice = null }
        else notice = "Product image selected."
    }
    fun setError(value: String?) { error = value; if (value != null) notice = null }
    fun guestMap(): MutableMap<String, Int> = runCatching {
        val obj = JSONObject(guestJson)
        obj.keys().asSequence().associateWith { obj.optInt(it) }.filterValues { it > 0 }.toMutableMap()
    }.getOrElse { linkedMapOf() }
    fun saveGuest(map: Map<String, Int>) {
        val obj = JSONObject()
        map.filterValues { it > 0 }.forEach { (id, qty) -> obj.put(id, qty) }
        guestJson = obj.toString()
        guestPrefs.edit().putString("items", guestJson).apply()
    }
    suspend fun loadCatalog() {
        val locationQuery = if (customerLat != null && customerLng != null) "?lat=" + customerLat + "&lng=" + customerLng + "&limit=100" else "?limit=100"
        val d = api.request("/products" + locationQuery, authenticated = false).payload()
        products = d.rows("products")
        categories = api.request("/products/categories", authenticated = false).listData()
    }
    suspend fun loadCart() { cartItems = api.request("/cart").payload().rows("items") }
    suspend fun loadAddresses() {
        addresses = api.request("/addresses").listData()
        if (selectedAddress.isBlank() || addresses.none { it.s("_id") == selectedAddress }) selectedAddress = addresses.firstOrNull { it.optBoolean("isDefault") }?.s("_id")
            ?: addresses.firstOrNull()?.s("_id").orEmpty()
    }
    suspend fun loadOrders() { orders = api.request("/orders").listData() }
    suspend fun mergeGuest() {
        val saved = guestMap()
        if (saved.isEmpty()) return
        val items = JSONArray()
        saved.forEach { (id, qty) ->
            val p = products.firstOrNull { it.s("id", it.s("_id")) == id }
            if (p != null && p.s("shopId").isNotBlank()) items.put(JSONObject().put("productId", id).put("shopId", p.s("shopId")).put("quantity", qty))
        }
        if (items.length() > 0) api.request("/cart/merge", "POST", JSONObject().put("items", items))
        saveGuest(emptyMap())
        loadCart()
    }
    suspend fun refreshPage() {
        if (page == "Notifications") {
            notifications = api.request("/notifications?limit=50").listData()
            unreadCount = api.request("/notifications/unread-count").payload().optInt("unreadCount")
            return
        }
        when (user?.s("role")) {
            "customer" -> when (page) {
                "Home", "Categories" -> loadCatalog()
                "Cart" -> loadCart()
                "Orders" -> loadOrders()
                "Addresses" -> loadAddresses()
            }
            "shop_owner" -> when (page) {
                "Overview", "Profile" -> dashboard = api.request("/owner/shop").payload()
                "Products" -> rows = api.request("/owner/products?limit=50").payload().rows("products")
                "Orders" -> rows = api.request("/owner/orders?limit=50").listData()
                "Finance" -> dashboard = api.request("/owner/quota").payload()
            }
            "delivery_boy" -> when (page) {
                "Offers", "Deliveries" -> dashboard = api.request("/delivery/dashboard").payload()
                "History" -> rows = api.request("/delivery/orders?status=completed").listData()
            }
            "admin" -> when (page) {
                "Overview" -> dashboard = api.request("/admin/overview").payload()
                "Shops" -> rows = api.request("/admin/shops?status=pending_approval&limit=50").listData()
                "Orders" -> rows = api.request("/admin/orders?limit=50").listData()
                "Products" -> rows = api.request("/admin/products?limit=50").listData()
                "Users" -> rows = api.request("/admin/users?role=" + roleFilter + "&limit=50").listData()
                "Reports" -> dashboard = api.request("/admin/reports?days=30").payload()
            }
        }
    }

    LaunchedEffect(Unit) {
        if (api.token != null) runCatching { user = api.currentUser() }.onFailure { api.clearSession() }
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            lastKnownAndroidLocation(context)?.let { customerLat = it.latitude; customerLng = it.longitude; locationLabel = "Using your current location" }
        }
        boot = false
        runCatching { loadCatalog() }.onFailure { setError(it.message) }
        if (user?.s("role") == "customer") runCatching { mergeGuest(); loadCart() }
    }
    LaunchedEffect(customerLat, customerLng) {
        if (!boot && customerLat != null && customerLng != null) {
            runCatching { loadCatalog() }.onFailure { setError(it.message) }
        }
    }
    LaunchedEffect(user?.s("role"), page, roleFilter) {
        if (user != null) {
            loading = true
            setError(null)
            runCatching { refreshPage() }.onFailure { setError(it.message ?: "Unable to load this section.") }
            loading = false
        }
    }

    val role = user?.s("role") ?: "guest"
    val tabs = when (role) {
        "shop_owner" -> listOf("Overview", "Products", "Orders", "Finance", "Profile")
        "delivery_boy" -> listOf("Offers", "Deliveries", "History", "Profile")
        "admin" -> listOf("Overview", "Shops", "Orders", "Users", "Reports")
        else -> listOf("Home", "Categories", "Orders", "Account")
    }
    fun navigate(target: String) { page = target; setError(null); notice = null }
    suspend fun addProduct(p: JSONObject) {
        val id = p.s("id", p.s("_id"))
        val shopId = p.s("shopId")
        if (id.isBlank() || shopId.isBlank()) throw IllegalStateException("Product details are incomplete. Refresh and retry.")
        if (role == "customer") cartItems = api.request("/cart/items", "POST", JSONObject().put("productId", id).put("shopId", shopId).put("quantity", 1)).payload().rows("items")
        else { val map = guestMap(); map[id] = (map[id] ?: 0) + 1; saveGuest(map) }
        notice = "Added to basket."
    }
    suspend fun changeQuantity(id: String, qty: Int) {
        if (role == "customer") {
            cartItems = if (qty <= 0) api.request("/cart/items/" + id, "DELETE").payload().rows("items")
            else api.request("/cart/items/" + id, "PATCH", JSONObject().put("quantity", qty)).payload().rows("items")
        } else {
            val map = guestMap()
            if (qty <= 0) map.remove(id) else map[id] = qty
            saveGuest(map)
        }
    }
    fun logout() { scope.launch { runCatching { api.logout() }; user = null; cartItems = emptyList(); navigate("Home") } }

    if (boot) { Box(Modifier.fillMaxSize().background(Page), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Green) }; return }
    if (user == null && authMode != "browse") {
        AuthPage(authMode, staff, email, password, fullName, phone, otp, nextPassword, busy, error,
            { authMode = it; setError(null) }, { staff = it }, { email = it }, { password = it }, { fullName = it },
            { phone = it }, { otp = it }, { nextPassword = it }) {
            scope.launch {
                busy = true; setError(null)
                try {
                    when (authMode) {
                        "login" -> {
                            user = api.login(email, password, staff)
                            page = if (user?.s("role") == "customer") "Home" else "Overview"
                            if (user?.s("role") == "customer") { loadCatalog(); mergeGuest(); loadCart() }
                        }
                        "register" -> {
                            api.request("/auth/register/request-otp", "POST", JSONObject().put("name", fullName).put("email", email).put("phone", phone).put("password", password), false)
                            authMode = "verify"; notice = "Verification code sent to your email."
                        }
                        "verify" -> { user = api.verifyRegistration(email, otp); page = "Home"; loadCatalog(); mergeGuest(); loadCart() }
                        "forgot" -> { api.request("/auth/forgot-password", "POST", JSONObject().put("email", email), false); authMode = "reset"; notice = "If the account exists, a reset code has been sent." }
                        "reset" -> { api.request("/auth/reset-password", "POST", JSONObject().put("email", email).put("otp", otp).put("newPassword", nextPassword), false); authMode = "login"; notice = "Password updated. Please sign in." }
                    }
                } catch (e: Exception) { setError(e.message ?: "Request failed.") }
                busy = false
            }
        }
        return
    }

    BackHandler(page in listOf("Cart", "Checkout", "Addresses")) { navigate(if (role == "customer") "Home" else tabs.first()) }
    BackHandler(page !in tabs && page !in listOf("Home", "Cart", "Checkout", "Addresses")) {
        navigate(if (role == "admin" && page == "Products") "Reports" else tabs.first())
    }
    Scaffold(
        containerColor = Page,
        topBar = {
            TopAppBar(
                title = { Column { Text("KABER GROCERY", fontSize = 9.sp, color = Green, letterSpacing = 1.5.sp, fontWeight = FontWeight.Bold); Text(page, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold) } },
                actions = {
                    if (role == "customer" || role == "guest") IconButton(onClick = {
                        val hasLocation = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED ||
                            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
                        if (!hasLocation) customerLocationLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                        else {
                            val location = lastKnownAndroidLocation(context)
                            if (location != null) {
                                customerLat = location.latitude; customerLng = location.longitude; locationLabel = "Using your current location"
                            } else setError("Turn on device location and try again.")
                        }
                    }) { Icon(Icons.Outlined.MyLocation, "Set delivery location", tint = Green) }
                    if (user != null) IconButton(onClick = { navigate("Notifications") }) {
                        BadgedBox(badge = { if (unreadCount > 0) Badge { Text(unreadCount.toString()) } }) {
                            Icon(Icons.Outlined.NotificationsNone, "Notifications", tint = Green)
                        }
                    }
                    if (role == "customer" || role == "guest") IconButton(onClick = { navigate("Cart") }) {
                        val count = cartItems.sumOf { it.optInt("quantity") } + guestMap().values.sum()
                        BadgedBox(badge = { if (count > 0) Badge { Text(count.toString()) } }) { Icon(Icons.Outlined.ShoppingBag, "Basket", tint = Green) }
                    }
                    IconButton(onClick = { logout() }) { Icon(Icons.Outlined.Logout, "Sign out", tint = Green) }
                    IconButton(onClick = { scope.launch { loading = true; runCatching { refreshPage() }.onFailure { setError(it.message) }; loading = false } }) { Icon(Icons.Outlined.Refresh, "Refresh", tint = Green) }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White)
            )
        },
        bottomBar = {
            if (page !in listOf("Cart", "Checkout", "Addresses")) NavigationBar(containerColor = Color.White) {
                tabs.forEach { tab ->
                    val icon = when (tab) {
                        "Home", "Overview" -> Icons.Outlined.Home
                        "Categories", "Products", "Shops" -> Icons.Outlined.GridView
                        "Orders", "Deliveries", "History" -> Icons.Outlined.ReceiptLong
                        "Finance", "Reports" -> Icons.Outlined.AccountBalanceWallet
                        "Offers" -> Icons.Outlined.LocalShipping
                        "Users" -> Icons.Outlined.Groups
                        else -> Icons.Outlined.Person
                    }
                    NavigationBarItem(page == tab, { navigate(tab) }, icon = { Icon(icon, null) }, label = { Text(tab, fontSize = 10.sp) })
                }
            }
        }
    ) { inset ->
        Column(Modifier.fillMaxSize().padding(inset)) {
            error?.let { Banner(it, true) { setError(null) } }
            notice?.let { Banner(it, false) { notice = null } }
            if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = Green)
            when {
                (role == "customer" || role == "guest") && page == "Home" -> CustomerHome(products, categories, search, category, locationLabel,
                    { search = it }, { category = it; navigate("Categories") },
                    { p -> scope.launch { runCatching { addProduct(p) }.onFailure { setError(it.message) } } })
                (role == "customer" || role == "guest") && page == "Categories" -> CategoryPage(categories, products, category, { category = it },
                    { p -> scope.launch { runCatching { addProduct(p) }.onFailure { setError(it.message) } } })
                (role == "customer" || role == "guest") && page == "Cart" -> CartPage(cartItems, guestMap(), products,
                    { navigate("Home") }, { id, qty -> scope.launch { runCatching { changeQuantity(id, qty) }.onFailure { setError(it.message) } } }) {
                    if (user == null) { authMode = "login"; setError(null) }
                    else if (user == null) { authMode = "login"; setError(null) } else scope.launch { runCatching { loadAddresses(); navigate("Checkout") }.onFailure { setError(it.message) } }
                }
                role == "customer" && page == "Checkout" -> CheckoutPage(addresses, selectedAddress, last4,
                    { selectedAddress = it }, { last4 = it }, { navigate("Addresses") }, busy) {
                    scope.launch {
                        busy = true
                        try {
                            api.request("/orders/checkout", "POST", JSONObject().put("addressId", selectedAddress)
                                .put("idempotencyKey", checkoutIdempotencyKey)
                                .put("paymentMethod", "cod").put("phoneLast4", last4))
                            loadCart(); loadOrders(); checkoutIdempotencyKey = UUID.randomUUID().toString().replace("-", ""); guestPrefs.edit().putString("checkout_key", checkoutIdempotencyKey).apply(); notice = "COD order placed successfully."; navigate("Orders")
                        } catch (e: Exception) { setError(e.message) }
                        busy = false
                    }
                }
                role == "customer" && page == "Orders" -> OrdersPage(orders) { orderId, shopOrderId ->
                    scope.launch { runCatching { api.request("/orders/" + orderId + "/shops/" + shopOrderId + "/cancel", "PATCH", JSONObject()); loadOrders(); notice = "Shop order cancelled." }.onFailure { setError(it.message) } }
                }
                role == "customer" && page == "Addresses" -> AddressPage(addresses, { navigate("Checkout") }, { payload ->
                    scope.launch { runCatching { api.request("/addresses", "POST", payload); loadAddresses(); notice = "Address saved." }.onFailure { setError(it.message) } }
                }, { id -> scope.launch { runCatching { api.request("/addresses/" + id, "DELETE"); loadAddresses() }.onFailure { setError(it.message) } } },
                    { id -> scope.launch { runCatching { api.request("/addresses/" + id, "PATCH", JSONObject().put("isDefault", true)); selectedAddress = id; loadAddresses(); notice = "Default address updated." }.onFailure { setError(it.message) } } })
                role == "guest" && page == "Account" -> Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center) {
                    Text("Sign in to manage your account", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Button(onClick = { authMode = "login" }, modifier = Modifier.fillMaxWidth()) { Text("Sign in") }
                }
                role == "customer" && page == "Account" -> AccountPage(user!!, { navigate("Addresses") }, { logout() }, { current, next ->
                    scope.launch { runCatching { api.request("/customer/password", "PATCH", JSONObject().put("currentPassword", current).put("newPassword", next)); notice = "Password updated." }.onFailure { setError(it.message) } }
                }, showPassword = true, profileSave = { payload ->
                    scope.launch { runCatching { api.request("/customer/profile", "PATCH", payload); user = api.currentUser(); notice = "Profile updated." }.onFailure { setError(it.message) } }
                })
                role == "shop_owner" && page == "Overview" -> DashboardPage("Your shop overview", dashboard)
                role == "shop_owner" && page == "Products" -> ProductPage(rows, categories, productImageBytes != null,
                    { productImageLauncher.launch("image/*") },
                    { payload ->
                        val image = productImageBytes
                        if (image == null) setError("Select a product image first.")
                        else scope.launch { runCatching {
                            api.uploadImage("/owner/products", "product.jpg", image, payload)
                            productImageBytes = null; refreshPage(); notice = "Product created successfully."
                        }.onFailure { setError(it.message) } }
                    },
                    { id, payload -> scope.launch { runCatching { api.request("/owner/products/" + id, "PATCH", payload); refreshPage(); notice = "Product updated." }.onFailure { setError(it.message) } } },
                    { scope.launch { runCatching { refreshPage() }.onFailure { setError(it.message) } } },
                    { id -> scope.launch { runCatching { api.request("/owner/products/" + id, "DELETE"); refreshPage(); notice = "Product deactivated." }.onFailure { setError(it.message) } } },
                    { id, amount -> scope.launch { runCatching { api.request("/owner/products/" + id + "/inventory", "POST", JSONObject().put("adjustment", amount).put("reason", "Stock adjustment from Android app")); refreshPage(); notice = "Stock updated." }.onFailure { setError(it.message) } } })
                role == "shop_owner" && page == "Orders" -> OwnerOrdersPage(rows,
                    { id, status -> scope.launch { runCatching { api.request("/owner/orders/" + id + "/status", "PATCH", JSONObject().put("status", status)); refreshPage() }.onFailure { setError(it.message) } } },
                    { id -> scope.launch { runCatching { api.request("/owner/orders/" + id + "/cod-collection", "PATCH", JSONObject()); refreshPage(); notice = "COD collection recorded." }.onFailure { setError(it.message) } } })
                role == "shop_owner" && page == "Finance" -> QuotaPage(dashboard) {
                    scope.launch {
                        try {
                            val order = api.request("/owner/quota/reset/order", "POST", JSONObject()).payload()
                            val keyId = order.s("keyId")
                            val orderId = order.s("orderId")
                            val amount = order.optInt("amount")
                            val activity = context as? MainActivity ?: throw IllegalStateException("Payment activity is unavailable.")
                            if (keyId.isBlank() || orderId.isBlank() || amount <= 0) throw IllegalStateException("The server returned incomplete payment details.")
                            activity.paymentResultHandler = { success, returnedOrder, paymentId, signature ->
                                if (!success) setError("Payment was cancelled or failed. You can retry from Quota & Finance.")
                                else scope.launch {
                                    runCatching {
                                        api.request("/owner/quota/reset/verify", "POST", JSONObject()
                                            .put("razorpay_order_id", returnedOrder)
                                            .put("razorpay_payment_id", paymentId)
                                            .put("razorpay_signature", signature))
                                        refreshPage(); notice = "Quota reset payment verified successfully."
                                    }.onFailure { setError(it.message) }
                                }
                            }
                            activity.launchQuotaPayment(keyId, orderId, amount, user?.s("email").orEmpty(), user?.s("phone").orEmpty())
                        } catch (e: Exception) { setError(e.message ?: "Unable to start quota payment.") }
                    }
                }
                role == "shop_owner" && page == "Profile" -> OwnerProfilePage(dashboard.optJSONObject("shop") ?: JSONObject(),
                    { payload -> scope.launch { runCatching { api.request("/owner/shop", "PATCH", payload); refreshPage(); notice = "Shop profile updated." }.onFailure { setError(it.message) } } },
                    { accepting -> scope.launch { runCatching { api.request("/owner/shop/order-acceptance", "PATCH", JSONObject().put("isAcceptingOrders", accepting)); refreshPage(); notice = "Order acceptance updated." }.onFailure { setError(it.message) } } },
                    { logout() })
                role == "delivery_boy" && page in listOf("Offers", "Deliveries") -> DeliveryPage(dashboard, page == "Offers",
                    { online ->
                        if (online && ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED &&
                            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                            locationPermissionLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                        } else setDeliveryPresence(context, api, online, scope, { setError(it) }, { notice = it })
                    },
                    { id -> scope.launch { runCatching { api.request("/delivery/offers/" + id + "/accept", "POST", JSONObject()); refreshPage(); notice = "Delivery accepted." }.onFailure { setError(it.message) } } },
                    { id -> deliveryOrderId = id; showOtpDialog = true })
                role == "delivery_boy" && page == "History" -> RecordPage("Completed deliveries", rows)
                role == "delivery_boy" && page == "Profile" -> AccountPage(user!!, {}, { logout() }, { current, next ->
                    scope.launch { runCatching { api.request("/delivery/password", "PATCH", JSONObject().put("currentPassword", current).put("newPassword", next)); notice = "Password updated." }.onFailure { setError(it.message) } }
                })
                role == "admin" && page == "Overview" -> DashboardPage("Marketplace overview", dashboard)
                role == "admin" && page == "Shops" -> ShopPage(rows,
                    { id -> scope.launch { runCatching { api.request("/admin/shops/" + id + "/approve", "PATCH", JSONObject()); refreshPage(); notice = "Shop approved." }.onFailure { setError(it.message) } } },
                    { id -> scope.launch { runCatching { api.request("/admin/shops/" + id + "/reject", "PATCH", JSONObject().put("reason", "Rejected by administrator")); refreshPage(); notice = "Shop rejected." }.onFailure { setError(it.message) } } })
                role == "admin" && page == "Orders" -> AdminOrdersPage(rows) { id, status ->
                    scope.launch { runCatching {
                        api.request("/admin/orders/" + id + "/status", "PATCH", JSONObject().put("status", status))
                        refreshPage(); notice = "Shop order status updated."
                    }.onFailure { setError(it.message) } }
                }
                role == "admin" && page == "Users" -> UserPage(rows, roleFilter, { roleFilter = it }) { id, active ->
                    scope.launch { runCatching { api.request("/admin/users/" + id + "/status", "PATCH", JSONObject().put("isActive", active)); refreshPage(); notice = "Account status updated." }.onFailure { setError(it.message) } }
                }
                role == "admin" && page == "Products" -> AdminProductsPage(rows, { navigate("Reports") }) { id, active ->
                    scope.launch { runCatching { api.request("/admin/products/" + id + "/status", "PATCH", JSONObject().put("isActive", !active)); refreshPage(); notice = "Product visibility updated." }.onFailure { setError(it.message) } }
                }
                role == "admin" && page == "Reports" -> AdminReportsPage(dashboard) { navigate("Products") }
                page == "Notifications" -> NotificationPage(notifications, unreadCount,
                    { id -> scope.launch { runCatching { api.request("/notifications/" + id + "/read", "PATCH", JSONObject()); refreshPage() }.onFailure { setError(it.message) } } },
                    { scope.launch { runCatching { api.request("/notifications/read-all", "PATCH", JSONObject()); refreshPage(); notice = "All notifications marked as read." }.onFailure { setError(it.message) } } })
                else -> EmptyState("This section is not available for this account.")
            }
        }
    }

    if (showOtpDialog) AlertDialog(
        onDismissRequest = { showOtpDialog = false; deliveryOtp = "" },
        title = { Text("Confirm delivery") },
        text = { Column { Text("Enter the customer's OTP only after handing over the complete parcel."); Spacer(Modifier.height(10.dp)); Field(deliveryOtp, { deliveryOtp = it.filter(Char::isDigit).take(6) }, "6-digit delivery OTP", keyboard = KeyboardType.Number) } },
        confirmButton = { TextButton(enabled = deliveryOtp.length == 6, onClick = {
            scope.launch { runCatching {
                api.request("/delivery/orders/" + deliveryOrderId + "/verify", "PATCH", JSONObject().put("otp", deliveryOtp))
                showOtpDialog = false; deliveryOtp = ""; refreshPage(); notice = "Delivery verified successfully."
            }.onFailure { setError(it.message) } }
        }) { Text("Verify & complete") } },
        dismissButton = { TextButton(onClick = { showOtpDialog = false }) { Text("Cancel") } }
    )
}

@Composable
private fun AuthPage(mode: String, staff: Boolean, email: String, password: String, name: String, phone: String, otp: String, next: String,
    busy: Boolean, error: String?, setMode: (String) -> Unit, setStaff: (Boolean) -> Unit, setEmail: (String) -> Unit,
    setPassword: (String) -> Unit, setName: (String) -> Unit, setPhone: (String) -> Unit, setOtp: (String) -> Unit,
    setNext: (String) -> Unit, submit: () -> Unit) {
    val heading = when (mode) { "register" -> "Create your account"; "verify" -> "Verify your email"; "forgot" -> "Reset your password"; "reset" -> "Choose a new password"; else -> "Fresh groceries.\nCloser than ever." }
    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Mint, Page, Color.White))).padding(22.dp), verticalArrangement = Arrangement.Center) {
        Box(Modifier.size(58.dp).clip(RoundedCornerShape(18.dp)).background(Green), contentAlignment = Alignment.Center) { Text("K", color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.Black) }
        Spacer(Modifier.height(18.dp))
        Text(heading, fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.ExtraBold, color = Ink)
        Text("Your neighbourhood grocery marketplace", color = Muted, modifier = Modifier.padding(vertical = 15.dp))
        Surface(shape = RoundedCornerShape(23.dp), color = Color.White, shadowElevation = 5.dp) {
            Column(Modifier.fillMaxWidth().padding(17.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
                if (mode == "login") Row(Modifier.fillMaxWidth().background(Page, RoundedCornerShape(12.dp)).padding(4.dp)) {
                    listOf(false to "Customer", true to "Staff").forEach { pair ->
                        Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(if (staff == pair.first) Green else Color.Transparent).clickable { setStaff(pair.first) }.padding(11.dp), contentAlignment = Alignment.Center) {
                            Text(pair.second, color = if (staff == pair.first) Color.White else Muted, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                if (mode == "register") Field(name, setName, "Full name")
                Field(email, setEmail, "Email address", keyboard = KeyboardType.Email)
                if (mode == "register") Field(phone, setPhone, "Mobile number", keyboard = KeyboardType.Phone)
                if (mode == "login" || mode == "register") Field(password, setPassword, "Password", password = true)
                if (mode == "verify" || mode == "reset") Field(otp, setOtp, "6-digit email OTP", keyboard = KeyboardType.Number)
                if (mode == "reset") Field(next, setNext, "New password", password = true)
                error?.let { Text(it, color = Danger, fontSize = 11.sp) }
                Button(onClick = submit, enabled = !busy && when (mode) {
                    "register" -> name.length >= 2 && email.contains("@") && password.length >= 8
                    "verify" -> otp.length == 6
                    "forgot" -> email.contains("@")
                    "reset" -> otp.length == 6 && next.length >= 8
                    else -> email.contains("@") && password.isNotBlank()
                }, modifier = Modifier.fillMaxWidth().height(50.dp), shape = RoundedCornerShape(13.dp)) {
                    if (busy) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White) else Text(when (mode) { "register" -> "Send verification code"; "verify" -> "Verify & create account"; "forgot" -> "Send reset code"; "reset" -> "Update password"; else -> "Sign in" })
                }
                if (mode == "login") {
                    TextButton(onClick = { setMode("forgot") }, modifier = Modifier.align(Alignment.End)) { Text("Forgot password?") }
                    TextButton(onClick = { setMode("register") }, modifier = Modifier.fillMaxWidth()) { Text("New customer? Create account") }
                } else TextButton(onClick = { setMode("login") }, modifier = Modifier.fillMaxWidth()) { Text("Back to sign in") }
            }
        }
    }
}

@Composable
private fun Field(value: String, onChange: (String) -> Unit, title: String, password: Boolean = false, keyboard: KeyboardType = KeyboardType.Text) {
    OutlinedTextField(value, onChange, modifier = Modifier.fillMaxWidth(), label = { Text(title) }, singleLine = true,
        shape = RoundedCornerShape(12.dp), visualTransformation = if (password) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = keyboard))
}

@Composable
private fun CustomerHome(products: List<JSONObject>, categories: List<JSONObject>, search: String, selected: String, locationLabel: String,
    onSearch: (String) -> Unit, onCategory: (String) -> Unit, onAdd: (JSONObject) -> Unit) {
    LazyColumn(contentPadding = PaddingValues(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Column(Modifier.fillMaxWidth().background(Color.White).padding(15.dp)) {
            Text("GOOD FOOD • GOOD MOOD", color = Green, fontSize = 9.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
            Text("Fresh picks from local shops", fontSize = 21.sp, fontWeight = FontWeight.ExtraBold)
            Text(locationLabel, color = Green, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
        } }
        item { OutlinedTextField(search, onSearch, modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp), placeholder = { Text("Search fruits, milk, atta...") }, leadingIcon = { Icon(Icons.Outlined.Search, null) }, singleLine = true, shape = RoundedCornerShape(14.dp)) }
        item { Box(Modifier.fillMaxWidth().padding(horizontal = 14.dp).clip(RoundedCornerShape(21.dp)).background(Brush.linearGradient(listOf(DeepGreen, Green, Color(0xFF6A9E4D)))).padding(19.dp)) {
            Column(Modifier.fillMaxWidth(.82f)) {
                Text("FRESH • LOCAL • CONVENIENT", color = Lime, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                Text("Your daily basket,\nmade simpler.", color = Color.White, fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(vertical = 7.dp))
                Text("Shop from independent stores near you.", color = Color.White, fontSize = 11.sp)
            }
            Text("🥬", modifier = Modifier.align(Alignment.BottomEnd), fontSize = 47.sp)
        } }
        item { Section("Shop by category", "Choose what you need") }
        item { Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            categories.take(4).forEach { c -> Column(Modifier.weight(1f).clip(RoundedCornerShape(13.dp)).background(Color.White).clickable { onCategory(c.s("_id")) }.padding(vertical = 11.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(emoji(c.s("name")), fontSize = 23.sp); Text(c.s("name"), fontSize = 9.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
            } }
        } }
        item { Section("Picked for your basket", "Available products from local stores") }
        val filtered = products.filter { it.s("name").contains(search, true) && (selected.isBlank() || it.optJSONObject("category")?.s("_id") == selected || it.optJSONObject("category")?.s("name") == selected) }
        if (filtered.isEmpty()) item { EmptyState("No products found. Try another search.") }
        items(filtered, key = { it.s("id", it.s("_id")) }) { ProductCard(it, onAdd) }
    }
}
private fun emoji(name: String) = when {
    name.contains("fruit", true) -> "🍎"
    name.contains("veget", true) -> "🥦"
    name.contains("dairy", true) || name.contains("milk", true) -> "🥛"
    name.contains("snack", true) -> "🍪"
    else -> "🛒"
}
@Composable
private fun ProductCard(p: JSONObject, add: (JSONObject) -> Unit) {
    val image = p.optJSONObject("image")?.s("url").orEmpty().ifBlank { p.s("image") }
    Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp).clip(RoundedCornerShape(16.dp)).background(Color.White).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
        if (image.startsWith("http")) AsyncImage(model = image, contentDescription = p.s("name"), modifier = Modifier.size(74.dp).clip(RoundedCornerShape(12.dp)))
        else Box(Modifier.size(74.dp).clip(RoundedCornerShape(12.dp)).background(Mint), contentAlignment = Alignment.Center) { Text(emoji(p.optJSONObject("category")?.s("name").orEmpty()), fontSize = 28.sp) }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(p.s("name"), fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Text(p.s("shopName", "Local shop"), color = Muted, fontSize = 10.sp)
            Text(rupees(p.optDouble("price")) + " / " + p.s("customUnit", p.s("unit", "piece")), color = Green, fontWeight = FontWeight.ExtraBold, fontSize = 12.sp)
        }
        Button(onClick = { add(p) }, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 7.dp), shape = RoundedCornerShape(10.dp)) { Text("ADD", fontSize = 10.sp) }
    }
}
@Composable
private fun CategoryPage(categories: List<JSONObject>, products: List<JSONObject>, selected: String, select: (String) -> Unit, add: (JSONObject) -> Unit) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(13.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Text("Explore categories", fontSize = 23.sp, fontWeight = FontWeight.ExtraBold) }
        item { Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            FilterChip(selected.isBlank(), { select("") }, label = { Text("All") })
            categories.forEach { c -> FilterChip(selected == c.s("_id"), { select(c.s("_id")) }, label = { Text(c.s("name")) }) }
        } }
        val filtered = products.filter { selected.isBlank() || it.optJSONObject("category")?.s("_id") == selected }
        if (filtered.isEmpty()) item { EmptyState("No products in this category.") }
        items(filtered, key = { it.s("id", it.s("_id")) }) { ProductCard(it, add) }
    }
}

@Composable
private fun CartPage(cart: List<JSONObject>, guest: Map<String, Int>, products: List<JSONObject>, back: () -> Unit,
    quantity: (String, Int) -> Unit, checkout: () -> Unit) {
    val list = if (cart.isNotEmpty()) cart else guest.mapNotNull { (id, qty) ->
        products.firstOrNull { it.s("id", it.s("_id")) == id }?.let { p ->
            JSONObject().put("productId", id).put("name", p.s("name")).put("shopName", p.s("shopName"))
                .put("quantity", qty).put("price", p.optDouble("price")).put("lineTotal", p.optDouble("price") * qty)
        }
    }
    val subtotal = CartRules.subtotal(list.map { it.optDouble("price") to it.optInt("quantity") })
    Column(Modifier.fillMaxSize().padding(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) { IconButton(onClick = back) { Icon(Icons.Outlined.ArrowBack, null) }; Column {
            Text("Your basket", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold); Text(list.size.toString() + " products", color = Muted, fontSize = 10.sp)
        } }
        if (list.isEmpty()) EmptyState("Your basket is empty. Add products from Home.")
        else {
            LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(list, key = { it.s("productId") }) { item ->
                    Row(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(13.dp)).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) { Text(item.s("name"), fontWeight = FontWeight.Bold); Text(item.s("shopName"), color = Muted, fontSize = 10.sp); Text(rupees(item.optDouble("price")), color = Green, fontWeight = FontWeight.Bold) }
                        IconButton(onClick = { quantity(item.s("productId"), CartRules.nextQuantity(item.optInt("quantity"), false)) }) { Icon(Icons.Outlined.RemoveCircleOutline, null) }
                        Text(item.optInt("quantity").toString(), fontWeight = FontWeight.Bold)
                        IconButton(onClick = { quantity(item.s("productId"), CartRules.nextQuantity(item.optInt("quantity"), true)) }) { Icon(Icons.Outlined.AddCircleOutline, null) }
                    }
                }
            }
            Surface(color = Color.White, shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(13.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text("Estimated subtotal"); Text(rupees(subtotal), fontWeight = FontWeight.Bold) }
                    Text("Server verifies final price and stock during checkout.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(vertical = 7.dp))
                    Button(onClick = checkout, modifier = Modifier.fillMaxWidth()) { Text("Continue to checkout") }
                }
            }
        }
    }
}
@Composable
private fun CheckoutPage(addresses: List<JSONObject>, selected: String, last4: String, select: (String) -> Unit,
    phoneLast4: (String) -> Unit, manage: () -> Unit, busy: Boolean, place: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(14.dp)) {
        Text("Delivery details", fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Choose a saved address", fontWeight = FontWeight.Bold); TextButton(onClick = manage) { Text("Manage / Add") }
        }
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(addresses, key = { it.s("_id") }) { a ->
                val id = a.s("_id")
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(13.dp)).background(Color.White).clickable { select(id) }.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    RadioButton(selected == id, { select(id) })
                    Column { Text(a.s("label") + if (a.optBoolean("isDefault")) " • DEFAULT" else "", fontWeight = FontWeight.Bold); Text(a.s("recipientName") + " • " + a.s("phone"), fontSize = 10.sp); Text(a.s("line1") + ", " + a.s("city") + ", " + a.s("postalCode"), color = Muted, fontSize = 10.sp) }
                }
            }
        }
        if (addresses.isEmpty()) Text("Add a delivery address first.", color = Danger)
        Field(last4, phoneLast4, "Last 4 digits of registered / delivery phone", keyboard = KeyboardType.Number)
        Text("Payment: Cash on Delivery", color = Green, fontWeight = FontWeight.Bold, modifier = Modifier.padding(vertical = 8.dp))
        Button(onClick = place, enabled = !busy && selected.isNotBlank() && CartRules.isValidPhoneLast4(last4), modifier = Modifier.fillMaxWidth()) {
            if (busy) CircularProgressIndicator(Modifier.size(18.dp), color = Color.White) else Text("Place COD order")
        }
    }
}
@Composable
private fun AddressPage(addresses: List<JSONObject>, back: () -> Unit, add: (JSONObject) -> Unit, delete: (String) -> Unit, setDefault: (String) -> Unit) {
    var label by remember { mutableStateOf("Home") }; var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }; var line1 by remember { mutableStateOf("") }
    var line2 by remember { mutableStateOf("") }; var landmark by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("Faridabad") }; var state by remember { mutableStateOf("Haryana") }
    var pin by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().padding(13.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) { IconButton(onClick = back) { Icon(Icons.Outlined.ArrowBack, null) }; Text("Delivery addresses", fontSize = 21.sp, fontWeight = FontWeight.Bold) }
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(addresses, key = { it.s("_id") }) { a ->
                Row(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp)).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(a.s("label") + if (a.optBoolean("isDefault")) " • DEFAULT" else "", fontWeight = FontWeight.Bold); Text(a.s("recipientName") + " • " + a.s("phone"), fontSize = 10.sp); Text(a.s("line1") + ", " + a.s("city") + " " + a.s("postalCode"), color = Muted, fontSize = 10.sp) }
                    Column(horizontalAlignment = Alignment.End) {
                        if (!a.optBoolean("isDefault")) TextButton(onClick = { setDefault(a.s("_id")) }) { Text("Set default", fontSize = 9.sp) }
                        IconButton(onClick = { delete(a.s("_id")) }) { Icon(Icons.Outlined.DeleteOutline, null, tint = Danger) }
                    }
                }
            }
            item {
                Text("Add a new address", fontSize = 18.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
                Field(label, { label = it }, "Label"); Field(name, { name = it }, "Recipient name")
                Field(phone, { phone = it.filter(Char::isDigit).take(10) }, "10-digit mobile", keyboard = KeyboardType.Phone)
                Field(line1, { line1 = it }, "Address line 1"); Field(line2, { line2 = it }, "Address line 2 (optional)")
                Field(landmark, { landmark = it }, "Landmark (optional)"); Field(city, { city = it }, "City"); Field(state, { state = it }, "State")
                Field(pin, { pin = it.filter(Char::isDigit).take(6) }, "6-digit PIN", keyboard = KeyboardType.Number)
                Button(onClick = {
                    add(JSONObject().put("label", label).put("recipientName", name).put("phone", phone).put("line1", line1)
                        .put("line2", line2).put("landmark", landmark).put("city", city).put("state", state).put("postalCode", pin))
                    name = ""; phone = ""; line1 = ""; line2 = ""; landmark = ""; pin = ""
                }, enabled = name.length >= 2 && CartRules.isValidIndianPhone(phone) && line1.length >= 5 && CartRules.isValidIndianPin(pin), modifier = Modifier.fillMaxWidth()) { Text("Save address") }
            }
        }
    }
}

@Composable
private fun OrdersPage(orders: List<JSONObject>, cancel: (String, String) -> Unit) {
    LazyColumn(Modifier.fillMaxSize().padding(13.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Text("Your orders", fontSize = 23.sp, fontWeight = FontWeight.ExtraBold) }
        if (orders.isEmpty()) item { EmptyState("No orders yet. Your order history will appear here.") }
        items(orders, key = { it.s("id", it.s("_id")) }) { o ->
            Card(shape = RoundedCornerShape(14.dp)) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(o.s("orderNumber", "Order"), fontWeight = FontWeight.Bold); Pill(o.s("status")) }
                    Text("Total " + rupees(o.optDouble("total")), color = Green, fontWeight = FontWeight.ExtraBold)
                    Text("COD • " + label(o.s("paymentStatus", "pending")), color = Muted, fontSize = 10.sp)
                    o.rows("shopOrders").forEach { child ->
                        Divider(); Text(child.s("shopName", "Local shop") + " • " + label(child.s("status")), fontWeight = FontWeight.SemiBold, fontSize = 11.sp)
                        Text("Subtotal " + rupees(child.optDouble("subtotal")) + " • " + label(child.s("paymentStatus")), color = Muted, fontSize = 10.sp)
                        if (child.s("status") == "pending") TextButton(onClick = { cancel(o.s("id"), child.s("id")) }) { Text("Cancel shop order", color = Danger) }
                    }
                }
            }
        }
    }
}
@Composable
private fun DashboardPage(title: String, data: JSONObject) {
    val keys = data.keys().asSequence().filter { data.opt(it) !is JSONObject && data.opt(it) !is JSONArray }.toList()
    LazyColumn(Modifier.fillMaxSize().padding(13.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Text(title, fontSize = 23.sp, fontWeight = FontWeight.ExtraBold); Text("Live information from the marketplace API", color = Muted, fontSize = 10.sp) }
        if (data.length() == 0) item { EmptyState("No dashboard data available.") }
        items(keys.chunked(2)) { pair -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            pair.forEach { key -> Column(Modifier.weight(1f).clip(RoundedCornerShape(13.dp)).background(Color.White).padding(12.dp)) {
                Text(label(key), color = Muted, fontSize = 9.sp); Text(data.opt(key).toString(), color = DeepGreen, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
            } }
            if (pair.size == 1) Spacer(Modifier.weight(1f))
        } }
        items(data.keys().asSequence().filter { data.opt(it) is JSONObject || data.opt(it) is JSONArray }.toList()) { key ->
            Column(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp)).padding(12.dp)) { Text(label(key), color = Green, fontWeight = FontWeight.Bold); Text(data.opt(key).toString(), color = Muted, fontSize = 9.sp) }
        }
    }
}
@Composable
private fun QuotaPage(data: JSONObject, reset: () -> Unit) {
    val quota = data.optJSONObject("quota") ?: JSONObject()
    val sales = data.optJSONObject("sales") ?: JSONObject()
    val usage = (quota.optDouble("usagePercent") / 100.0).coerceIn(0.0, 1.0).toFloat()
    val transactions = data.optJSONArray("transactions") ?: JSONArray()
    LazyColumn(Modifier.fillMaxSize().padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Text("Quota & finance", fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
            Text(quota.s("shopName", "Your shop"), color = Muted, fontSize = 11.sp)
        }
        item {
            Surface(color = Color.White, shape = RoundedCornerShape(17.dp)) {
                Column(Modifier.fillMaxWidth().padding(15.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Order quota usage", fontWeight = FontWeight.Bold)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(rupees(quota.optDouble("quotaConsumed")) + " used", color = Green, fontWeight = FontWeight.Bold)
                        Text("Limit " + rupees(quota.optDouble("quotaLimit")), color = Muted, fontSize = 11.sp)
                    }
                    LinearProgressIndicator(progress = { usage }, modifier = Modifier.fillMaxWidth(), color = Green)
                    Text(rupees(quota.optDouble("remainingQuota")) + " remaining • " + quota.optDouble("usagePercent") + "% used", color = Muted, fontSize = 11.sp)
                    Text("Delivered sales this period: " + rupees(sales.optDouble("eligibleSales")), fontSize = 11.sp)
                    Text("Reset becomes available at " + quota.optInt("resetThresholdPercent") + "% quota usage. Fee: " + quota.optDouble("resetPercent") + "% of eligible delivered sales.", color = Muted, fontSize = 10.sp)
                    Button(onClick = reset, enabled = quota.optBoolean("isResetEligible"), modifier = Modifier.fillMaxWidth()) {
                        Text(if (quota.optBoolean("isResetEligible")) "Pay " + rupees(quota.optDouble("resetFee")) + " & reset quota" else "Quota reset not yet eligible")
                    }
                }
            }
        }
        item { Text("Recent quota transactions", fontWeight = FontWeight.Bold) }
        if (transactions.length() == 0) item { EmptyState("No quota transactions yet.") }
        items((0 until transactions.length()).mapNotNull { transactions.optJSONObject(it) }, key = { it.s("id") }) { item ->
            Row(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp)).padding(11.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) { Text(label(item.s("type")), fontWeight = FontWeight.Bold); Text(item.s("description"), color = Muted, fontSize = 10.sp) }
                Text(rupees(item.optDouble("amount")), color = Green, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun ProductPage(
    rows: List<JSONObject>, categories: List<JSONObject>, imageSelected: Boolean,
    pickImage: () -> Unit, create: (JSONObject) -> Unit, update: (String, JSONObject) -> Unit,
    refresh: () -> Unit, deactivate: (String) -> Unit, stock: (String, Int) -> Unit
) {
    var addOpen by remember { mutableStateOf(false) }
    var editProduct by remember { mutableStateOf<JSONObject?>(null) }
    var editName by remember { mutableStateOf("") }
    var editDescription by remember { mutableStateOf("") }
    var editPrice by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var categoryId by remember { mutableStateOf("") }
    var price by remember { mutableStateOf("") }
    var stockQuantity by remember { mutableStateOf("") }
    var unit by remember { mutableStateOf("piece") }
    var customUnit by remember { mutableStateOf("") }
    var categoryMenu by remember { mutableStateOf(false) }
    var unitMenu by remember { mutableStateOf(false) }
    LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column { Text("Product inventory", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold); Text(rows.size.toString() + " active products", color = Muted, fontSize = 10.sp) }
                Row {
                    IconButton(onClick = refresh) { Icon(Icons.Outlined.Refresh, null) }
                    Button(onClick = { addOpen = true }) { Icon(Icons.Outlined.Add, null); Text("Add") }
                }
            }
        }
        if (rows.isEmpty()) item { EmptyState("No active products found. Add your first product.") }
        items(rows, key = { it.s("id", it.s("_id")) }) { p ->
            val id = p.s("id", p.s("_id"))
            Row(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(13.dp)).padding(9.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(p.s("name"), fontWeight = FontWeight.Bold)
                    Text(rupees(p.optDouble("price")) + " • Stock " + p.optDouble("stockQuantity"), color = Muted, fontSize = 10.sp)
                    Text(if (p.optBoolean("isAvailable")) "Available" else "Unavailable", color = Green, fontSize = 10.sp)
                }
                IconButton(onClick = { editProduct = p; editName = p.s("name"); editDescription = p.s("description"); editPrice = p.optDouble("price").toString() }) { Icon(Icons.Outlined.Edit, null, tint = Green) }
                IconButton(onClick = { stock(id, 1) }) { Icon(Icons.Outlined.AddCircleOutline, null, tint = Green) }
                IconButton(onClick = { stock(id, -1) }) { Icon(Icons.Outlined.RemoveCircleOutline, null, tint = Danger) }
                IconButton(onClick = { deactivate(id) }) { Icon(Icons.Outlined.DeleteOutline, null, tint = Danger) }
            }
        }
    }
    if (addOpen) AlertDialog(
        onDismissRequest = { addOpen = false },
        title = { Text("Add a grocery product") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Field(name, { name = it }, "Product name")
                Field(description, { description = it }, "Description (optional)")
                Box {
                    OutlinedButton(onClick = { categoryMenu = true }, modifier = Modifier.fillMaxWidth()) {
                        Text(categories.firstOrNull { it.s("_id") == categoryId }?.s("name") ?: "Choose category")
                    }
                    DropdownMenu(expanded = categoryMenu, onDismissRequest = { categoryMenu = false }) {
                        categories.forEach { c -> DropdownMenuItem(text = { Text(c.s("name")) }, onClick = { categoryId = c.s("_id"); categoryMenu = false }) }
                    }
                }
                Field(price, { price = it.filter { ch -> ch.isDigit() || ch == '.' }.take(10) }, "Price in ₹", keyboard = KeyboardType.Decimal)
                Field(stockQuantity, { stockQuantity = it.filter(Char::isDigit).take(8) }, "Opening stock", keyboard = KeyboardType.Number)
                Box {
                    OutlinedButton(onClick = { unitMenu = true }, modifier = Modifier.fillMaxWidth()) { Text("Unit: " + label(unit)) }
                    DropdownMenu(expanded = unitMenu, onDismissRequest = { unitMenu = false }) {
                        listOf("piece", "packet", "kg", "g", "litre", "ml", "dozen", "other").forEach { value ->
                            DropdownMenuItem(text = { Text(label(value)) }, onClick = { unit = value; unitMenu = false })
                        }
                    }
                }
                if (unit == "other") Field(customUnit, { customUnit = it }, "Custom unit")
                OutlinedButton(onClick = pickImage, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Outlined.AddPhotoAlternate, null)
                    Text(if (imageSelected) "Image selected ✓" else "Choose product image")
                }
                Text("A clear product image is required. Price and stock are validated by the server.", color = Muted, fontSize = 10.sp)
            }
        },
        confirmButton = {
            TextButton(enabled = name.length >= 2 && categoryId.isNotBlank() && (price.toDoubleOrNull() ?: 0.0) > 0
                && stockQuantity.toDoubleOrNull() != null && imageSelected && (unit != "other" || customUnit.isNotBlank()),
                onClick = {
                    create(JSONObject().put("name", name.trim()).put("description", description.trim())
                        .put("categoryId", categoryId).put("price", price).put("stockQuantity", stockQuantity)
                        .put("unit", unit).put("customUnit", customUnit))
                    addOpen = false
                    name = ""; description = ""; categoryId = ""; price = ""; stockQuantity = ""; unit = "piece"; customUnit = ""
                }) { Text("Create product") }
        },
        dismissButton = { TextButton(onClick = { addOpen = false }) { Text("Cancel") } }
    )
    editProduct?.let { selected ->
        AlertDialog(
            onDismissRequest = { editProduct = null },
            title = { Text("Edit product details") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    Field(editName, { editName = it }, "Product name")
                    Field(editDescription, { editDescription = it }, "Description")
                    Field(editPrice, { editPrice = it.filter { ch -> ch.isDigit() || ch == '.' }.take(10) }, "Price in ₹", keyboard = KeyboardType.Decimal)
                    Text("Stock is adjusted separately using the + / − controls.", color = Muted, fontSize = 10.sp)
                }
            },
            confirmButton = {
                TextButton(enabled = editName.length >= 2 && (editPrice.toDoubleOrNull() ?: 0.0) > 0, onClick = {
                    update(selected.s("id", selected.s("_id")), JSONObject().put("name", editName.trim())
                        .put("description", editDescription.trim()).put("price", editPrice))
                    editProduct = null
                }) { Text("Save changes") }
            },
            dismissButton = { TextButton(onClick = { editProduct = null }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun OwnerOrdersPage(rows: List<JSONObject>, status: (String, String) -> Unit, collected: (String) -> Unit) {
    LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Text("Shop orders", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold) }
        if (rows.isEmpty()) item { EmptyState("No shop orders found.") }
        items(rows, key = { it.s("id", it.s("_id")) }) { o ->
            val id = o.s("id", o.s("_id"))
            Card(shape = RoundedCornerShape(14.dp)) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) { Text(o.s("orderNumber", "Shop order"), fontWeight = FontWeight.Bold); Pill(o.s("status")) }
                    Text(rupees(o.optDouble("subtotal")), color = Green, fontWeight = FontWeight.Bold)
                    Text(o.rows("items").joinToString { it.s("productName") + " ×" + it.optDouble("quantity") }, fontSize = 10.sp)
                    when (o.s("status")) { "pending" -> Button(onClick = { status(id, "confirmed") }) { Text("Confirm order") }; "confirmed" -> Button(onClick = { status(id, "shipped") }) { Text("Mark shipped") } }
                    if (o.s("status") == "pending" || o.s("status") == "confirmed") TextButton(onClick = { status(id, "cancelled") }) { Text("Cancel order", color = Danger) }
                    if (o.s("status") == "delivered" && o.s("paymentStatus") != "collected") OutlinedButton(onClick = { collected(id) }) { Text("Record COD collected") }
                }
            }
        }
    }
}
@Composable
private fun DeliveryPage(data: JSONObject, offers: Boolean, presence: (Boolean) -> Unit, accept: (String) -> Unit, verify: (String) -> Unit) {
    val online = data.optJSONObject("presence")?.s("deliveryAvailability") == "available"
    val list = if (offers) data.rows("offers") else data.rows("deliveries")
    LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Text(if (offers) "Nearby delivery offers" else "My deliveries", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
            Surface(color = Color.White, shape = RoundedCornerShape(13.dp)) {
                Row(Modifier.fillMaxWidth().padding(11.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(if (online) "You are online" else "You are offline", fontWeight = FontWeight.Bold, color = if (online) Green else Danger)
                        Text("Location permission is required to receive offers.", color = Muted, fontSize = 9.sp)
                        TextButton(onClick = { presence(true) }, contentPadding = PaddingValues(0.dp)) { Text("Refresh my location", fontSize = 10.sp) }
                    }
                    Switch(online, presence)
                }
            }
            data.optJSONObject("summary")?.let { Text("Active " + it.optInt("activeDeliveries") + " • Completed " + it.optInt("completedTotal"), color = Muted, fontSize = 10.sp) }
        }
        if (list.isEmpty()) item { EmptyState(if (offers) "No nearby offers. Stay online and refresh." else "No active deliveries.") }
        items(list, key = { it.s("id") }) { o ->
            Card(shape = RoundedCornerShape(14.dp)) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text(o.s("orderNumber", "Delivery"), fontWeight = FontWeight.Bold)
                    Text(o.s("shopName", "Local shop"), color = Green, fontWeight = FontWeight.SemiBold)
                    Text(if (offers) o.s("shopAddress") else o.optJSONObject("deliveryAddress")?.s("line1").orEmpty(), fontSize = 10.sp)
                    Text(if (offers) o.s("deliveryAddress") else "Customer: " + o.optJSONObject("customer")?.s("name"), color = Muted, fontSize = 10.sp)
                    Text(rupees(o.optDouble("subtotal")) + " • " + o.optInt("itemCount", o.rows("items").size) + " items", fontWeight = FontWeight.Bold, fontSize = 11.sp)
                    if (offers) Button(onClick = { accept(o.s("id")) }, modifier = Modifier.fillMaxWidth()) { Text("Accept delivery") }
                    else if (o.s("status") == "shipped") Button(onClick = { verify(o.s("id")) }, modifier = Modifier.fillMaxWidth()) { Text("Verify customer OTP") }
                    else Pill(o.s("status"))
                }
            }
        }
    }
}
@Composable
private fun ShopPage(rows: List<JSONObject>, approve: (String) -> Unit, reject: (String) -> Unit) {
    LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Text("Shop approvals", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold) }
        if (rows.isEmpty()) item { EmptyState("No pending shop approvals.") }
        items(rows, key = { it.s("id", it.s("_id")) }) { shop ->
            val id = shop.s("id", shop.s("_id"))
            Card(shape = RoundedCornerShape(13.dp)) { Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(shop.s("name", shop.s("shopName")), fontWeight = FontWeight.Bold)
                Text(shop.s("address"), color = Muted, fontSize = 10.sp)
                Text(shop.s("ownerName") + " • " + shop.s("ownerEmail"), fontSize = 10.sp)
                Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    Button(onClick = { approve(id) }, modifier = Modifier.weight(1f)) { Text("Approve") }
                    OutlinedButton(onClick = { reject(id) }, modifier = Modifier.weight(1f)) { Text("Reject") }
                }
            } }
        }
    }
}
@Composable
private fun UserPage(rows: List<JSONObject>, role: String, select: (String) -> Unit, toggle: (String, Boolean) -> Unit) {
    Column(Modifier.fillMaxSize().padding(12.dp)) {
        Text("User management", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
        Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) { listOf("customer", "shop_owner", "delivery_boy").forEach { FilterChip(role == it, { select(it) }, label = { Text(label(it), fontSize = 9.sp) }) } }
        LazyColumn(verticalArrangement = Arrangement.spacedBy(7.dp)) {
            if (rows.isEmpty()) item { EmptyState("No users found.") }
            items(rows, key = { it.s("id", it.s("_id")) }) { u ->
                val id = u.s("id", u.s("_id"))
                Row(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp)).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text(u.s("name"), fontWeight = FontWeight.Bold); Text(u.s("email"), color = Muted, fontSize = 10.sp); Text(if (u.optBoolean("isActive")) "Active" else "Disabled", color = Green, fontSize = 9.sp) }
                    TextButton(onClick = { toggle(id, !u.optBoolean("isActive")) }) { Text(if (u.optBoolean("isActive")) "Disable" else "Enable") }
                }
            }
        }
    }
}
@Composable
private fun AdminReportsPage(data: JSONObject, manageProducts: () -> Unit) {
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Platform reports", fontSize = 21.sp, fontWeight = FontWeight.ExtraBold)
            TextButton(onClick = manageProducts) { Text("Manage products") }
        }
        DashboardPage("Marketplace reports", data)
    }
}

@Composable
private fun AdminProductsPage(rows: List<JSONObject>, back: () -> Unit, toggle: (String, Boolean) -> Unit) {
    LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Platform products", fontSize = 21.sp, fontWeight = FontWeight.ExtraBold)
                TextButton(onClick = back) { Text("Back to reports") }
            }
        }
        if (rows.isEmpty()) item { EmptyState("No products found.") }
        items(rows, key = { it.s("id", it.s("_id")) }) { product ->
            val id = product.s("id", product.s("_id"))
            Row(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp)).padding(11.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(product.s("name"), fontWeight = FontWeight.Bold)
                    Text(product.s("shopName", "Shop") + " • " + rupees(product.optDouble("price")), color = Muted, fontSize = 10.sp)
                    Text(if (product.optBoolean("isActive")) "Visible" else "Hidden", color = Green, fontSize = 9.sp)
                }
                Switch(product.optBoolean("isActive"), { toggle(id, product.optBoolean("isActive")) })
            }
        }
    }
}

@Composable
private fun AdminOrdersPage(rows: List<JSONObject>, update: (String, String) -> Unit) {
    LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Text("Marketplace orders", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold) }
        if (rows.isEmpty()) item { EmptyState("No orders found.") }
        items(rows, key = { it.s("id", it.s("_id")) }) { order ->
            Card(shape = RoundedCornerShape(14.dp)) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(order.s("orderNumber", "Order"), fontWeight = FontWeight.Bold)
                        Pill(order.s("status"))
                    }
                    Text("Customer: " + order.optJSONObject("customer")?.s("name"), color = Muted, fontSize = 10.sp)
                    Text("Total " + rupees(order.optDouble("total")) + " • COD", color = Green, fontWeight = FontWeight.Bold)
                    order.rows("shopOrders").forEach { child ->
                        Divider()
                        Text(child.s("shopName") + " • " + label(child.s("status")), fontWeight = FontWeight.SemiBold, fontSize = 11.sp)
                        Text("Owner: " + child.s("ownerName") + " • " + rupees(child.optDouble("subtotal")), color = Muted, fontSize = 10.sp)
                        when (child.s("status")) {
                            "pending" -> TextButton(onClick = { update(child.s("id"), "confirmed") }) { Text("Confirm shop order") }
                            "confirmed" -> TextButton(onClick = { update(child.s("id"), "shipped") }) { Text("Mark shipped") }
                            "shipped" -> Text("Delivery completion requires customer OTP from the assigned delivery partner.", color = Muted, fontSize = 10.sp)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NotificationPage(items: List<JSONObject>, unread: Int, markRead: (String) -> Unit, markAll: () -> Unit) {
    LazyColumn(Modifier.fillMaxSize().padding(13.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column { Text("Notifications", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold); Text(unread.toString() + " unread", color = Muted, fontSize = 10.sp) }
                if (unread > 0) TextButton(onClick = markAll) { Text("Mark all read") }
            }
        }
        if (items.isEmpty()) item { EmptyState("You're all caught up. New order and account updates will appear here.") }
        items(items, key = { it.s("id", it.s("_id")) }) { item ->
            Row(Modifier.fillMaxWidth().background(if (item.optBoolean("isRead")) Color.White else Mint, RoundedCornerShape(13.dp)).clickable {
                if (!item.optBoolean("isRead")) markRead(item.s("id", item.s("_id")))
            }.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Notifications, null, tint = Green)
                Column(Modifier.weight(1f).padding(start = 10.dp)) {
                    Text(item.s("title", "Marketplace update"), fontWeight = FontWeight.Bold, fontSize = 12.sp)
                    Text(item.s("message"), color = Muted, fontSize = 10.sp)
                    Text(label(item.s("type")), color = Green, fontSize = 9.sp)
                }
                if (!item.optBoolean("isRead")) Box(Modifier.size(8.dp).clip(CircleShape).background(Green))
            }
        }
    }
}

@Composable
private fun RecordPage(title: String, rows: List<JSONObject>) {
    LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        item { Text(title, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold) }
        if (rows.isEmpty()) item { EmptyState("No records found.") }
        items(rows, key = { it.s("id", it.s("_id")) }) { r ->
            Column(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp)).padding(11.dp)) {
                Text(r.s("orderNumber", r.s("name", r.s("title", "Marketplace record"))), fontWeight = FontWeight.Bold)
                Text(r.toString(), color = Muted, fontSize = 9.sp)
            }
        }
    }
}
@Composable
private fun OwnerProfilePage(shop: JSONObject, save: (JSONObject) -> Unit, acceptance: (Boolean) -> Unit, logout: () -> Unit) {
    var name by remember(shop.s("name")) { mutableStateOf(shop.s("name")) }
    var address by remember(shop.s("address")) { mutableStateOf(shop.s("address")) }
    var ownerName by remember(shop.s("ownerName")) { mutableStateOf(shop.s("ownerName")) }
    var ownerPhone by remember(shop.s("ownerPhone")) { mutableStateOf(shop.s("ownerPhone")) }
    var gst by remember(shop.s("gstNumber")) { mutableStateOf(shop.s("gstNumber")) }
    val canAccept = shop.optBoolean("isAcceptingOrders")
    Column(Modifier.fillMaxSize().padding(15.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
        Text("Shop profile", fontSize = 23.sp, fontWeight = FontWeight.ExtraBold)
        Text("Keep your store information up to date.", color = Muted, fontSize = 10.sp)
        Surface(color = Color.White, shape = RoundedCornerShape(15.dp)) {
            Column(Modifier.fillMaxWidth().padding(13.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                Text("Store status: " + label(shop.s("registrationStatus")), color = Green, fontWeight = FontWeight.Bold)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text("Accepting new orders", fontWeight = FontWeight.SemiBold); Text("Switch off when your store is temporarily unavailable.", color = Muted, fontSize = 9.sp) }
                    Switch(canAccept, acceptance)
                }
            }
        }
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            item {
                Field(name, { name = it }, "Shop name")
                Field(address, { address = it }, "Shop address")
                Field(ownerName, { ownerName = it }, "Owner name")
                Field(ownerPhone, { ownerPhone = it }, "Owner phone")
                Field(gst, { gst = it }, "GST number (optional)")
                Button(onClick = { save(JSONObject().put("name", name).put("address", address).put("ownerName", ownerName).put("ownerPhone", ownerPhone).put("gstNumber", gst)) },
                    enabled = name.length >= 2 && address.length >= 8 && ownerName.length >= 2 && ownerPhone.length >= 7,
                    modifier = Modifier.fillMaxWidth()) { Text("Save shop profile") }
            }
        }
        OutlinedButton(onClick = logout, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Outlined.Logout, null); Text("Sign out") }
    }
}

@Composable
private fun AccountPage(user: JSONObject, addresses: () -> Unit, logout: () -> Unit, passwordChange: (String, String) -> Unit, showPassword: Boolean = true, profileSave: ((JSONObject) -> Unit)? = null) {
    var current by remember { mutableStateOf("") }; var next by remember { mutableStateOf("") }
    var profileName by remember(user.s("name")) { mutableStateOf(user.s("name")) }
    var profilePhone by remember(user.s("phone")) { mutableStateOf(user.s("phone")) }
    Column(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
        Text("Your account", fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
        Surface(color = Color.White, shape = RoundedCornerShape(15.dp)) { Column(Modifier.fillMaxWidth().padding(14.dp)) {
            Box(Modifier.size(50.dp).clip(CircleShape).background(Mint), contentAlignment = Alignment.Center) { Text(user.s("name").take(1).uppercase(), color = Green, fontSize = 22.sp, fontWeight = FontWeight.Bold) }
            Text(user.s("name"), fontSize = 19.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 7.dp))
            Text(user.s("email"), color = Muted, fontSize = 10.sp); Text(label(user.s("role")), color = Green, fontWeight = FontWeight.Bold, fontSize = 10.sp)
        } }
        if (user.s("role") == "customer") {
            Field(profileName, { profileName = it }, "Full name")
            Field(profilePhone, { profilePhone = it.filter(Char::isDigit).take(10) }, "10-digit mobile")
            Button(onClick = { profileSave?.invoke(JSONObject().put("name", profileName).put("phone", profilePhone)) },
                enabled = profileName.length >= 2 && (profilePhone.isBlank() || profilePhone.length == 10),
                modifier = Modifier.fillMaxWidth()) { Text("Save profile") }
            OutlinedButton(onClick = addresses, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Outlined.LocationOn, null); Text("Delivery addresses") }
        }
        if (showPassword) {
            Text("Change password", fontWeight = FontWeight.Bold)
            Field(current, { current = it }, "Current password", password = true)
            Field(next, { next = it }, "New password (8+ characters)", password = true)
            Button(onClick = { passwordChange(current, next); current = ""; next = "" }, enabled = current.isNotBlank() && next.length >= 8, modifier = Modifier.fillMaxWidth()) { Text("Update password") }
        }
        Spacer(Modifier.weight(1f))
        OutlinedButton(onClick = logout, modifier = Modifier.fillMaxWidth()) { Icon(Icons.Outlined.Logout, null); Text("Sign out") }
    }
}
@Composable
private fun Section(title: String, subtitle: String) {
    Column(Modifier.padding(horizontal = 14.dp)) { Text(title, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold); Text(subtitle, color = Muted, fontSize = 10.sp) }
}
@Composable
private fun Pill(status: String) {
    Surface(color = if (status in listOf("delivered", "active", "confirmed")) Mint else Color(0xFFFFF1D6), shape = CircleShape) {
        Text(label(status), modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp), color = DeepGreen, fontSize = 9.sp, fontWeight = FontWeight.Bold)
    }
}
@Composable
private fun Banner(text: String, danger: Boolean, close: () -> Unit) {
    Row(Modifier.fillMaxWidth().background(if (danger) Color(0xFFFFE8E4) else Mint).padding(horizontal = 11.dp, vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(text, modifier = Modifier.weight(1f), color = if (danger) Danger else DeepGreen, fontSize = 10.sp)
        IconButton(onClick = close, modifier = Modifier.size(27.dp)) { Icon(Icons.Outlined.Close, null) }
    }
}
@Composable
private fun EmptyState(text: String) {
    Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text("🧺", fontSize = 32.sp); Text(text, color = Muted, fontSize = 11.sp, modifier = Modifier.padding(top = 8.dp))
    }
}
private fun lastKnownAndroidLocation(context: Context): android.location.Location? {
    val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
    val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
    if (!fine && !coarse) return null
    return try {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
            .mapNotNull { provider -> runCatching { manager.getLastKnownLocation(provider) }.getOrNull() }
            .maxByOrNull { it.time }
    } catch (_: SecurityException) { null }
}
private fun setDeliveryPresence(context: Context, api: ApiClient, online: Boolean, scope: kotlinx.coroutines.CoroutineScope, error: (String?) -> Unit, success: (String) -> Unit) {
    if (!online) {
        scope.launch { runCatching { api.request("/delivery/presence", "PATCH", JSONObject().put("latitude", 0).put("longitude", 0).put("availability", "offline")); success("You are offline.") }.onFailure { error(it.message) } }
        return
    }
    val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
    val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED
    if (!fine && !coarse) { error("Location permission is required. Enable it in Android app settings and retry."); return }
    try {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val location = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
            .mapNotNull { provider -> runCatching { manager.getLastKnownLocation(provider) }.getOrNull() }.maxByOrNull { it.time }
        if (location == null) { error("No recent location. Turn on device location and retry."); return }
        scope.launch { runCatching {
            api.request("/delivery/presence", "PATCH", JSONObject().put("latitude", location.latitude).put("longitude", location.longitude).put("availability", "available"))
            success("You are online. Refresh to check new delivery offers.")
        }.onFailure { error(it.message) } }
    } catch (_: SecurityException) { error("Location permission is required.") }
}
