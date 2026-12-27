package com.tierdrop.app

import org.junit.Assert.assertEquals
import org.junit.Test

class DraftTest {
    @Test
    fun namesPicturesAfterTheirFile() {
        val names = listOf("tom-hanks.jpg", "pedro_pascal_1200x800.jpeg", "firefox-logo.png", "Beyoncé (1).webp", "IMG_4032.jpg", "1000012345.jpg", "Screenshot_2026-01-02.png", "3f2a9c81d0b4.jpg", "").map(Draft::nameFrom)
        assertEquals(listOf("Tom Hanks", "Pedro Pascal", "Firefox", "Beyoncé", "", "", "", "", ""), names)
    }
}
