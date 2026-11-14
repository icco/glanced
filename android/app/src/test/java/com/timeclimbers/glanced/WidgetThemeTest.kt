package com.timeclimbers.glanced

import android.content.Context
import android.widget.FrameLayout
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import java.time.LocalDate
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
class WidgetThemeTest {
  private val context = ApplicationProvider.getApplicationContext<Context>()
  private val darkInk = 0xFFEDE6D6.toInt()
  private val lightInk = 0xFF2B2B2B.toInt()

  @Before
  fun setUp() {
    val db = GlancedDb.get(context)
    val device = GlancedDb.deviceId(db)
    WidgetStore.ensureCard(db, "next", 1, device)
    db.execSQL(
        "INSERT INTO lines (id, card_id, position, text, signal, updated_at, device_id) VALUES ('n0', 'next', 0, 'Book the dentist', 'empty', 1, ?)",
        arrayOf(device),
    )
    WidgetPrefs.setTab(context, 3, "next")
  }

  @After
  fun tearDown() {
    GlancedDb.closeForTest()
    context.deleteDatabase("glanced.db")
  }

  private fun setTheme(mode: String) {
    GlancedDb.get(context).execSQL("INSERT OR REPLACE INTO meta (key, value) VALUES ('theme', ?)", arrayOf(mode))
  }

  private fun inkOfFirstLine(): Int {
    val v = WidgetUpdater.render(context, 3, LocalDate.of(2026, 11, 13)).apply(context, FrameLayout(context))
    return v.findViewById<TextView>(R.id.text_0).currentTextColor
  }

  @Test
  fun darkOverrideUsesDarkInk() {
    setTheme("dark")
    assertEquals(darkInk, inkOfFirstLine())
  }

  @Test
  @Config(qualifiers = "night")
  fun lightOverrideBeatsNightMode() {
    setTheme("light")
    assertEquals(lightInk, inkOfFirstLine())
  }

  @Test
  @Config(qualifiers = "night")
  fun systemModeFollowsNight() {
    assertEquals(darkInk, inkOfFirstLine())
  }

  @Test
  @Config(qualifiers = "notnight")
  fun systemModeFollowsDay() {
    assertEquals(lightInk, inkOfFirstLine())
  }
}
