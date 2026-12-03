package com.example.kabeergrocerymarket.data

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.example.kabeergrocerymarket.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class ApiClient(context: Context) {
    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences("kaber_session", Context.MODE_PRIVATE)
    private val keyAlias = "kaber_android_session_key"

    private fun secretKey(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(keyAlias, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        ).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build())
        return generator.generateKey()
    }

    var token: String?
        get() = runCatching {
            val cipherText = prefs.getString("token_cipher", null) ?: return null
            val iv = Base64.decode(prefs.getString("token_iv", null), Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(Base64.decode(cipherText, Base64.NO_WRAP)), Charsets.UTF_8)
        }.getOrNull()
        private set(value) {
            if (value.isNullOrBlank()) {
                prefs.edit().remove("token_cipher").remove("token_iv").apply()
            } else runCatching {
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.ENCRYPT_MODE, secretKey())
                val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
                prefs.edit()
                    .putString("token_cipher", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                    .putString("token_iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
                    .apply()
            }.onFailure { clearSession() }
        }

    fun clearSession() {
        prefs.edit().remove("token_cipher").remove("token_iv").apply()
    }

    suspend fun request(
        path: String,
        method: String = "GET",
        body: JSONObject? = null,
        authenticated: Boolean = true
    ): JSONObject = withContext(Dispatchers.IO) {
        val url = URL(BuildConfig.API_BASE_URL.trimEnd('/') + "/" + path.trimStart('/'))
        val connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 18000
            readTimeout = 25000
            useCaches = false
            setRequestProperty("Accept", "application/json")
            setRequestProperty("X-Client-Platform", "android")
            if (body != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
            }
            if (authenticated) token?.let { setRequestProperty("Authorization", "Bearer $it") }
        }
        try {
            if (body != null) connection.outputStream.use {
                it.write(body.toString().toByteArray(Charsets.UTF_8))
            }
            val code = connection.responseCode
            val raw = (if (code in 200..299) connection.inputStream else connection.errorStream)
                ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val json = if (raw.isBlank()) JSONObject() else runCatching { JSONObject(raw) }
                .getOrElse { JSONObject().put("message", raw.take(300)) }
            if (code !in 200..299) {
                if (code == 401) clearSession()
                val message = json.optJSONObject("error")?.optString("message")
                    ?.takeIf { !it.isNullOrBlank() }
                    ?: json.optString("message").takeIf { it.isNotBlank() }
                    ?: "Request failed ($code)"
                throw ApiException(code, message)
            }
            json
        } finally {
            connection.disconnect()
        }
    }

    suspend fun login(email: String, password: String, staff: Boolean): JSONObject {
        val response = request(
            if (staff) "/auth/staff/login" else "/auth/login",
            "POST",
            JSONObject().put("email", email.trim()).put("password", password),
            false
        )
        val data = response.optJSONObject("data") ?: JSONObject()
        val value = data.optString("token")
        if (value.isBlank()) throw IllegalStateException("The API did not return a session token.")
        token = value
        return data.optJSONObject("user") ?: JSONObject()
    }

    suspend fun verifyRegistration(email: String, otp: String): JSONObject {
        val response = request(
            "/auth/register/verify-otp", "POST",
            JSONObject().put("email", email.trim()).put("otp", otp), false
        )
        val data = response.optJSONObject("data") ?: JSONObject()
        val value = data.optString("token")
        if (value.isBlank()) throw IllegalStateException("Account created but session token was missing. Please sign in.")
        token = value
        return data.optJSONObject("user") ?: JSONObject()
    }

    suspend fun currentUser(): JSONObject =
        request("/auth/me").optJSONObject("data")?.optJSONObject("user") ?: JSONObject()

    suspend fun logout() {
        runCatching { request("/auth/logout", "POST", JSONObject()) }
        clearSession()
    }

    suspend fun uploadImage(path: String, fileName: String, bytes: ByteArray, fields: JSONObject = JSONObject()): JSONObject =
        withContext(Dispatchers.IO) {
            val boundary = "KaberBoundary" + System.currentTimeMillis()
            val connection = (URL(BuildConfig.API_BASE_URL.trimEnd('/') + "/" + path.trimStart('/'))
                .openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 20000
                readTimeout = 30000
                doOutput = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Content-Type", "multipart/form-data; boundary=$boundary")
                token?.let { setRequestProperty("Authorization", "Bearer $it") }
            }
            try {
                connection.outputStream.buffered().use { out ->
                    for (key in fields.keys()) {
                        out.write("--$boundary\r\nContent-Disposition: form-data; name=\"$key\"\r\n\r\n".toByteArray())
                        out.write(fields.get(key).toString().toByteArray())
                        out.write("\r\n".toByteArray())
                    }
                    out.write("--$boundary\r\nContent-Disposition: form-data; name=\"image\"; filename=\"$fileName\"\r\nContent-Type: image/jpeg\r\n\r\n".toByteArray())
                    out.write(bytes)
                    out.write("\r\n--$boundary--\r\n".toByteArray())
                }
                val code = connection.responseCode
                val raw = (if (code in 200..299) connection.inputStream else connection.errorStream)
                    ?.bufferedReader()?.use { it.readText() }.orEmpty()
                val json = if (raw.isBlank()) JSONObject() else JSONObject(raw)
                if (code !in 200..299) throw ApiException(code, json.optJSONObject("error")?.optString("message") ?: json.optString("message", "Upload failed ($code)"))
                json
            } finally { connection.disconnect() }
        }
}

class ApiException(val statusCode: Int, message: String) : IllegalStateException(message)
