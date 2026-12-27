package com.timeclimbers.glanced

import android.app.Application
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class WidgetLineActivityTest {
  private val app = ApplicationProvider.getApplicationContext<Application>()

  private fun tap(fillIn: Intent) {
    val intent = Intent(app, WidgetLineActivity::class.java).apply { fillIn(fillIn, 0) }
    assertTrue(Robolectric.buildActivity(WidgetLineActivity::class.java, intent).create().get().isFinishing)
  }

  @Test
  fun dotTapCyclesTheLineWithoutOpeningTheApp() {
    tap(WidgetLineActivity.cycleFillIn("n1"))
    val sent = shadowOf(app).broadcastIntents.single { it.action == WidgetActionReceiver.ACTION_CYCLE }
    assertEquals("n1", sent.getStringExtra(WidgetActionReceiver.EXTRA_LINE_ID))
    assertNull(shadowOf(app).nextStartedActivity)
  }

  @Test
  fun textTapOpensTheLine() {
    val link = WidgetUpdater.deepLink("next", mapOf("line" to "n1"))
    tap(WidgetLineActivity.openFillIn(link))
    val started = shadowOf(app).nextStartedActivity
    assertEquals(link, started.data)
    assertEquals(MainActivity::class.java.name, started.component?.className)
  }
}
