package com.example.kabeergrocerymarket

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.example.kabeergrocerymarket.data.ApiClient
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

private val Green = Color(0xFF176B45)
private val Mint = Color(0xFFE5F6C9)
private val Ink = Color(0xFF18251F)
private val Muted = Color(0xFF77847D)
private val Page = Color(0xFFF6F8F4)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(246, 248, 244)
        setContent {
            MaterialTheme(colorScheme = lightColorScheme(primary = Green, secondary = Color(0xFF2DA66D), background = Page, surface = Color.White, onBackground = Ink)) {
                GroceryApp(ApiClient(applicationContext))
            }
        }
    }
}

@Composable
private fun GroceryApp(api: ApiClient) {
    val scope = rememberCoroutineScope()
    var user by remember { mutableStateOf<JSONObject?>(null) }
    var loading by remember { mutableStateOf(api.token != null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var staff by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var page by remember { mutableStateOf("Home") }
    var search by remember { mutableStateOf("") }
    var products by remember { mutableStateOf(listOf<JSONObject>()) }
    var categories by remember { mutableStateOf(listOf<JSONObject>()) }
    var cart by remember { mutableStateOf<MutableMap<String, Int>>(linkedMapOf()) }

    suspend fun loadCatalog() {
        val payload = api.request("/products?limit=100", authenticated = false).optJSONObject("data") ?: JSONObject()
        val items = payload.optJSONArray("products") ?: JSONArray()
        products = (0 until items.length()).mapNotNull { items.optJSONObject(it) }
        val raw = api.request("/products/categories", authenticated = false).opt("data") as? JSONArray ?: JSONArray()
        categories = (0 until raw.length()).mapNotNull { raw.optJSONObject(it) }
    }

    LaunchedEffect(Unit) {
        if (api.token != null) runCatching { user = api.currentUser() }.onFailure { api.clearSession() }
        loading = false
        runCatching { loadCatalog() }.onFailure { error = it.message }
    }

    if (loading) {
        Box(Modifier.fillMaxSize().background(Page), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        return
    }
    if (user == null) {
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFFE7F6E9), Page, Color.White)))) {
            Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center) {
                Box(Modifier.size(64.dp).clip(RoundedCornerShape(20.dp)).background(Green), contentAlignment = Alignment.Center) { Text("K", color = Color.White, fontSize = 34.sp, fontWeight = FontWeight.Black) }
                Spacer(Modifier.height(22.dp))
                Text("Fresh groceries.\nCloser than ever.", fontSize = 33.sp, lineHeight = 38.sp, fontWeight = FontWeight.ExtraBold, color = Ink)
                Text("Your neighbourhood marketplace, delivered with care.", color = Muted, modifier = Modifier.padding(top = 8.dp, bottom = 22.dp))
                Surface(color = Color.White, shape = RoundedCornerShape(24.dp), shadowElevation = 5.dp) {
                    Column(Modifier.padding(18.dp)) {
                        Row(Modifier.fillMaxWidth().background(Page, RoundedCornerShape(12.dp)).padding(4.dp)) {
                            listOf(false to "Customer", true to "Staff & Admin").forEach { pair ->
                                Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(if (staff == pair.first) Green else Color.Transparent).clickable { staff = pair.first }.padding(12.dp), contentAlignment = Alignment.Center) {
                                    Text(pair.second, color = if (staff == pair.first) Color.White else Muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                        Spacer(Modifier.height(18.dp))
                        OutlinedTextField(email, { email = it }, Modifier.fillMaxWidth(), label = { Text("Email address") }, singleLine = true, shape = RoundedCornerShape(13.dp))
                        Spacer(Modifier.height(9.dp))
                        OutlinedTextField(password, { password = it }, Modifier.fillMaxWidth(), label = { Text("Password") }, singleLine = true, visualTransformation = PasswordVisualTransformation(), shape = RoundedCornerShape(13.dp))
                        error?.let { Text(it, color = Color(0xFFB54735), fontSize = 11.sp, modifier = Modifier.padding(top = 8.dp)) }
                        Spacer(Modifier.height(14.dp))
                        Button(onClick = {
                            scope.launch {
                                busy = true
                                try { user = api.login(email, password, staff); error = null; loadCatalog() }
                                catch (e: Exception) { error = e.message }
                                busy = false
                            }
                        }, enabled = !busy && email.isNotBlank() && password.isNotBlank(), modifier = Modifier.fillMaxWidth().height(52.dp), shape = RoundedCornerShape(13.dp)) {
                            if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = Color.White) else Text("Continue")
                        }
                        Text(if (staff) "Staff accounts are provisioned by an administrator." else "New customers can register on the marketplace website.", color = Muted, fontSize = 10.sp, modifier = Modifier.padding(top = 12.dp))
                    }
                }
            }
        }
        return
    }

    val role = user!!.optString("role")
    val tabs = when (role) {
        "shop_owner" -> listOf("Overview", "Products", "Orders", "Finance", "Profile")
        "delivery_boy" -> listOf("Offers", "Deliveries", "History", "Profile")
        "admin" -> listOf("Overview", "Shops", "Orders", "Users", "Reports")
        else -> listOf("Home", "Categories", "Orders", "Account")
    }
    if (page !in tabs && page != "Cart") page = tabs.first()
    Scaffold(containerColor = Page, bottomBar = {
        NavigationBar(containerColor = Color.White) {
            tabs.forEach { tab ->
                val icon = when (tab) {
                    "Home", "Overview" -> Icons.Outlined.Home
                    "Categories", "Products", "Shops" -> Icons.Outlined.GridView
                    "Orders", "Deliveries", "History" -> Icons.Outlined.ReceiptLong
                    "Finance", "Reports" -> Icons.Outlined.AccountBalanceWallet
                    "Offers" -> Icons.Outlined.LocalShipping
                    else -> Icons.Outlined.Person
                }
                NavigationBarItem(selected = page == tab, onClick = { page = tab }, icon = { Icon(icon, null) }, label = { Text(tab, fontSize = 10.sp) })
            }
        }
    }) { inset ->
        when {
            page == "Cart" -> CartPage(cart, products, { page = "Home" }, { id, qty -> cart = cart.toMutableMap().apply { if (qty <= 0) remove(id) else put(id, qty) } })
            role == "customer" && page == "Home" -> Column(Modifier.fillMaxSize()) {
                Row(Modifier.fillMaxWidth().background(Color.White).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) { Text("DELIVER TO", color = Green, fontSize = 9.sp, fontWeight = FontWeight.Bold); Text("Choose your delivery location", fontWeight = FontWeight.SemiBold, fontSize = 12.sp) }
                    IconButton(onClick = { page = "Cart" }) { Icon(Icons.Outlined.ShoppingBag, null, tint = Green) }
                }
                OutlinedTextField(search, { search = it }, Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), placeholder = { Text("Search atta, fruits, milk and more") }, leadingIcon = { Icon(Icons.Outlined.Search, null) }, singleLine = true, shape = RoundedCornerShape(14.dp))
                LazyColumn(contentPadding = PaddingValues(bottom = 15.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    item {
                        Box(Modifier.fillMaxWidth().padding(horizontal = 16.dp).clip(RoundedCornerShape(22.dp)).background(Brush.linearGradient(listOf(Color(0xFF14583B), Color(0xFF2B9A62)))).padding(20.dp)) {
                            Column(Modifier.fillMaxWidth(.8f)) {
                                Text("GOOD FOOD, GOOD MOOD", color = Mint, fontSize = 9.sp, fontWeight = FontWeight.Bold)
                                Text("Fresh from\nshops around you.", color = Color.White, fontSize = 25.sp, lineHeight = 29.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 9.dp))
                                Text("Discover neighbourhood favourites.", color = Color.White, fontSize = 11.sp)
                            }
                            Text("🥬", Modifier.align(Alignment.BottomEnd), fontSize = 55.sp)
                        }
                    }
                    item { Section("Shop by category", "Fresh picks for every day") }
                    item {
                        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Vegetables" to "🥦", "Fruits" to "🍎", "Dairy" to "🥛", "Staples" to "🌾").forEach { c ->
                                Column(Modifier.weight(1f).background(Color.White, RoundedCornerShape(14.dp)).clickable { search = c.first; page = "Categories" }.padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text(c.second, fontSize = 24.sp); Text(c.first, fontSize = 9.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }
                    item { Section("Picked near you", "Fresh products from local stores") }
                    items(products.filter { it.optString("name").contains(search, true) }.take(30), key = { it.optString("id") }) { product ->
                        ProductRow(product) {
                            val id = product.optString("id")
                            cart = cart.toMutableMap().apply { put(id, (get(id) ?: 0) + 1) }
                        }
                    }
                }
            }
            role == "customer" && page == "Categories" -> Column(Modifier.fillMaxSize().padding(inset)) {
                Text("Explore categories", Modifier.padding(16.dp), fontSize = 24.sp, fontWeight = FontWeight.Bold)
                categories.forEach { Text(it.optString("name"), Modifier.fillMaxWidth().clickable { search = it.optString("name") }.padding(14.dp)) }
                products.filter { it.optString("name").contains(search, true) }.forEach { ProductRow(it) { val id=it.optString("id"); cart=cart.toMutableMap().apply { put(id,(get(id)?:0)+1) } } }
            }
            role == "customer" && page == "Orders" -> ApiPage(api, "/orders", "Your orders")
            role == "customer" && page == "Account" -> ProfilePage(user!!, { scope.launch { api.logout(); user = null } })
            role == "shop_owner" && page == "Overview" -> ApiPage(api, "/owner/shop", "Your store")
            role == "shop_owner" && page == "Products" -> ApiPage(api, "/owner/products", "Products & stock")
            role == "shop_owner" && page == "Orders" -> ApiPage(api, "/owner/orders", "Shop orders")
            role == "shop_owner" && page == "Finance" -> ApiPage(api, "/owner/quota", "Shop finances")
            role == "shop_owner" && page == "Profile" -> ProfilePage(user!!, { scope.launch { api.logout(); user = null } })
            role == "delivery_boy" && page == "Offers" -> ApiPage(api, "/delivery/dashboard", "Nearby offers")
            role == "delivery_boy" && page == "Deliveries" -> ApiPage(api, "/delivery/dashboard", "My deliveries")
            role == "delivery_boy" && page == "History" -> ApiPage(api, "/delivery/orders?status=completed", "Delivery history")
            role == "delivery_boy" && page == "Profile" -> ProfilePage(user!!, { scope.launch { api.logout(); user = null } })
            role == "admin" && page == "Overview" -> ApiPage(api, "/admin/overview", "Marketplace overview")
            role == "admin" && page == "Shops" -> ApiPage(api, "/admin/shops", "Shop approvals")
            role == "admin" && page == "Orders" -> ApiPage(api, "/admin/orders", "All shop orders")
            role == "admin" && page == "Users" -> ApiPage(api, "/admin/users", "Marketplace users")
            role == "admin" && page == "Reports" -> ApiPage(api, "/admin/reports", "Reports & audit")
        }
    }
}

@Composable
private fun ProductRow(product: JSONObject, onAdd: () -> Unit) {
    val image = product.optJSONObject("image")?.optString("url").orEmpty().ifBlank { product.optString("image") }
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp).clip(RoundedCornerShape(16.dp)).background(Color.White).padding(11.dp), verticalAlignment = Alignment.CenterVertically) {
        if (image.startsWith("http")) AsyncImage(model = image, contentDescription = product.optString("name"), modifier = Modifier.size(70.dp).clip(RoundedCornerShape(12.dp)))
        else Box(Modifier.size(70.dp).background(Mint, RoundedCornerShape(12.dp)), contentAlignment = Alignment.Center) { Text("🥑", fontSize = 27.sp) }
        Spacer(Modifier.width(11.dp))
        Column(Modifier.weight(1f)) {
            Text(product.optString("name"), fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Text(product.optString("shopName", "Local grocery shop"), color = Muted, fontSize = 10.sp)
            Text("₹" + product.optDouble("price").toInt() + " / " + product.optString("unit", "piece"), color = Green, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
        }
        Button(onClick = onAdd, shape = RoundedCornerShape(10.dp), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 7.dp)) { Text("ADD", fontSize = 10.sp) }
    }
}

@Composable
private fun CartPage(cart: Map<String, Int>, products: List<JSONObject>, onBack: () -> Unit, onQuantity: (String, Int) -> Unit) {
    val selected = products.filter { (cart[it.optString("id")] ?: 0) > 0 }
    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) { IconButton(onClick = onBack) { Icon(Icons.Outlined.ArrowBack, null) }; Text("Your basket", fontSize = 23.sp, fontWeight = FontWeight.Bold) }
        if (selected.isEmpty()) Text("Your basket is waiting — add products from Home.", Modifier.padding(20.dp), color = Muted)
        else LazyColumn(verticalArrangement = Arrangement.spacedBy(9.dp)) {
            items(selected) { product ->
                val id = product.optString("id")
                Row(Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(14.dp)).padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(product.optString("name"), Modifier.weight(1f), fontWeight = FontWeight.Bold)
                    IconButton(onClick = { onQuantity(id, (cart[id] ?: 0) - 1) }) { Icon(Icons.Outlined.RemoveCircleOutline, null) }
                    Text((cart[id] ?: 0).toString())
                    IconButton(onClick = { onQuantity(id, (cart[id] ?: 0) + 1) }) { Icon(Icons.Outlined.AddCircleOutline, null) }
                }
            }
        }
    }
}

@Composable
private fun ApiPage(api: ApiClient, path: String, title: String) {
    var result by remember(path) { mutableStateOf<JSONObject?>(null) }
    var error by remember(path) { mutableStateOf<String?>(null) }
    LaunchedEffect(path) { runCatching { api.request(path) }.onSuccess { result = it.optJSONObject("data") }.onFailure { error = it.message } }
    Column(Modifier.fillMaxSize().padding(17.dp)) {
        Text(title, fontSize = 24.sp, fontWeight = FontWeight.ExtraBold)
        error?.let { Text(it, color = Color.Red, fontSize = 12.sp) }
        result?.let { data ->
            LazyColumn {
                items(data.keys().asSequence().toList()) { key ->
                    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp).background(Color.White, RoundedCornerShape(12.dp)).padding(13.dp)) {
                        Text(key, color = Green, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                        Text(data.opt(key).toString(), fontSize = 10.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun ProfilePage(user: JSONObject, logout: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(18.dp)) {
        Text("Your account", fontSize = 24.sp, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(16.dp))
        Text(user.optString("name"), fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Text(user.optString("email"), color = Muted)
        Text(user.optString("role").replace('_', ' ').uppercase(), color = Green, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 5.dp))
        Spacer(Modifier.weight(1f))
        OutlinedButton(onClick = logout, Modifier.fillMaxWidth()) { Icon(Icons.Outlined.Logout, null); Text("Sign out", Modifier.padding(start = 8.dp)) }
    }
}

@Composable
private fun Section(title: String, subtitle: String) {
    Column(Modifier.padding(horizontal = 16.dp)) { Text(title, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold); Text(subtitle, color = Muted, fontSize = 10.sp) }
}
