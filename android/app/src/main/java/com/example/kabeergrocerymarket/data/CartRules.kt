package com.example.kabeergrocerymarket.data

import kotlin.math.round

object CartRules {
    fun nextQuantity(current: Int, increase: Boolean): Int =
        if (increase) (current + 1).coerceAtMost(1_000_000) else (current - 1).coerceAtLeast(0)

    fun lineTotal(price: Double, quantity: Int): Double {
        if (!price.isFinite() || price < 0 || quantity <= 0) return 0.0
        return round(price * quantity * 100.0) / 100.0
    }

    fun subtotal(lines: List<Pair<Double, Int>>): Double =
        round(lines.sumOf { lineTotal(it.first, it.second) } * 100.0) / 100.0

    fun isValidPhoneLast4(value: String): Boolean = Regex("^\\d{4}$").matches(value)
    fun isValidIndianPhone(value: String): Boolean = Regex("^[6-9]\\d{9}$").matches(value)
    fun isValidIndianPin(value: String): Boolean = Regex("^\\d{6}$").matches(value)
}
