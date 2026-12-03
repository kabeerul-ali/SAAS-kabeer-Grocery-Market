package com.example.kabeergrocerymarket.data

import com.example.kabeergrocerymarket.BuildConfig
import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class ApiClient(context: Context) {
    private val prefs = context.getSharedPreferences("kaber_session", Context.MODE_PRIVATE)
    var token: String?
        get() = prefs.getString("access_token", null)
        private set(value) { prefs.edit().putString("access_token", value).apply() }
    fun clearSession() { token = null }

    suspend fun request(path: String, method: String = "GET", body: JSONObject? = null, authenticated: Boolean = true): JSONObject =
        withContext(Dispatchers.IO) {
            val connection = (URL(BuildConfig.API_BASE_URL.trimEnd('/') + path).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 15000
                readTimeout = 20000
                setRequestProperty("Accept", "application/json")
                if (body != null) { doOutput = true; setRequestProperty("Content-Type", "application/json; charset=utf-8") }
                if (authenticated) token?.let { setRequestProperty("Authorization", "Bearer $it") }
            }
            try {
                if (body != null) connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val raw = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
                val json = if (raw.isBlank()) JSONObject() else JSONObject(raw)
                if (code !in 200..299) throw IllegalStateException(json.optJSONObject("error")?.optString("message") ?: json.optString("message", "Request failed (" + code + ")"))
                json
            } finally { connection.disconnect() }
        }

    suspend fun login(email: String, password: String, staff: Boolean): JSONObject {
        val response = request(if (staff) "/auth/staff/login" else "/auth/login", "POST", JSONObject().put("email", email.trim()).put("password", password), false)
        val data = response.optJSONObject("data") ?: JSONObject()
        val value = data.optString("token")
        if (value.isBlank()) throw IllegalStateException("The API did not return a session token.")
        token = value
        return data.optJSONObject("user") ?: JSONObject()
    }
    suspend fun currentUser(): JSONObject = request("/auth/me").optJSONObject("data")?.optJSONObject("user") ?: JSONObject()
    suspend fun logout() { runCatching { request("/auth/logout", "POST", JSONObject()) }; clearSession() }
}
