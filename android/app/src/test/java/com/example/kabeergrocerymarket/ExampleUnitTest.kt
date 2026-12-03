package com.example.kabeergrocerymarket

import com.example.kabeergrocerymarket.data.CartRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ExampleUnitTest {
    @Test
    fun quantityControlsNeverGoBelowZeroOrAboveServerLimit() {
        assertEquals(0, CartRules.nextQuantity(0, false))
        assertEquals(2, CartRules.nextQuantity(1, true))
        assertEquals(1_000_000, CartRules.nextQuantity(1_000_000, true))
    }

    @Test
    fun cartSubtotalRoundsToPaiseAndIgnoresInvalidLines() {
        assertEquals(15.50, CartRules.subtotal(listOf(2.50 to 2, 3.50 to 3)), 0.001)
        assertEquals(0.0, CartRules.lineTotal(Double.NaN, 3), 0.001)
        assertEquals(0.0, CartRules.lineTotal(5.0, 0), 0.001)
    }

    @Test
    fun checkoutPhoneLastFourMustBeExactlyFourDigits() {
        assertTrue(CartRules.isValidPhoneLast4("1234"))
        assertFalse(CartRules.isValidPhoneLast4("123"))
        assertFalse(CartRules.isValidPhoneLast4("12a4"))
    }

    @Test
    fun indianPhoneAndPostalCodeValidationMatchesCheckoutRules() {
        assertTrue(CartRules.isValidIndianPhone("9876543210"))
        assertFalse(CartRules.isValidIndianPhone("5876543210"))
        assertTrue(CartRules.isValidIndianPin("121001"))
        assertFalse(CartRules.isValidIndianPin("12101"))
    }
}
