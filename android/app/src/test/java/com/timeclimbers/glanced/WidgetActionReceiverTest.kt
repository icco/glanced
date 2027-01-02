package com.timeclimbers.glanced

import android.content.Intent
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class WidgetActionReceiverTest {
  private val receiver = WidgetActionReceiver()

  @Test
  fun acceptsWidgetAndManifestActions() {
    for (action in
        listOf(
            "com.timeclimbers.glanced.ACTION_TAB",
            "com.timeclimbers.glanced.ACTION_CYCLE",
            "com.timeclimbers.glanced.ACTION_MIDNIGHT",
            "android.intent.action.BOOT_COMPLETED",
            "android.intent.action.DATE_CHANGED",
            "android.intent.action.TIME_SET",
            "android.intent.action.TIMEZONE_CHANGED",
        )) {
      assertTrue(action, receiver.accepts(Intent(action)))
    }
  }

  @Test
  fun rejectsOtherActions() {
    assertFalse(receiver.accepts(Intent()))
    assertFalse(receiver.accepts(Intent("com.example.OTHER")))
  }
}
