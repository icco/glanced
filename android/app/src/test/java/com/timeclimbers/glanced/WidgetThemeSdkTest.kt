package com.timeclimbers.glanced

import android.content.Context
import android.widget.RemoteViews
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
class WidgetThemeSdkTest {
  private val context = ApplicationProvider.getApplicationContext<Context>()

  @Test
  @Config(sdk = [30], qualifiers = "night")
  fun systemModeBakesBackgroundBeforeApi31() {
    assertEquals(R.drawable.widget_bg_next_dark, WidgetTheme(context, "system").background("next"))
  }

  @Test
  @Config(qualifiers = "night")
  fun systemModeLeavesBackgroundToHostOnApi31Plus() {
    assertEquals(R.drawable.widget_bg_next, WidgetTheme(context, "system").background("next"))
  }

  @Test
  fun widgetMutedColorsMatchApp() {
    assertEquals(0xFF4C4640.toInt(), context.getColor(R.color.ink_muted_light))
    assertEquals(0xFFBBB3A5.toInt(), context.getColor(R.color.ink_muted_dark))
  }
}
