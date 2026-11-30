package com.timeclimbers.glanced

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import expo.modules.notifications.notifications.model.NotificationContent
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.triggers.DailyTrigger
import expo.modules.notifications.service.delegates.ExpoSchedulingDelegate
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import java.util.TimeZone
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class ReminderTimeZoneTest {
  private val context = ApplicationProvider.getApplicationContext<Context>()
  private val original = TimeZone.getDefault()
  private val nine = LocalTime.of(9, 0)

  @After
  fun tearDown() {
    TimeZone.setDefault(original)
  }

  private fun alarmTimes(zone: String): List<LocalTime> =
      shadowOf(context.getSystemService(AlarmManager::class.java)).scheduledAlarms.map {
        Instant.ofEpochMilli(it.triggerAtMs).atZone(ZoneId.of(zone)).toLocalTime()
      }

  @Test
  fun timeZoneChangeMovesDailyReminderToTheNewLocalTime() {
    TimeZone.setDefault(TimeZone.getTimeZone("America/New_York"))
    ExpoSchedulingDelegate(context)
        .scheduleNotification(
            NotificationRequest(
                "reminder:a",
                NotificationContent.Builder().setTitle("Write a post").build(),
                DailyTrigger("reminders", 9, 0),
            ),
        )
    assertTrue(alarmTimes("America/New_York").contains(nine))

    TimeZone.setDefault(TimeZone.getTimeZone("America/Los_Angeles"))
    assertFalse(alarmTimes("America/Los_Angeles").contains(nine))
    WidgetActionReceiver().handle(context, Intent(Intent.ACTION_TIMEZONE_CHANGED))

    assertTrue(alarmTimes("America/Los_Angeles").contains(nine))
    assertFalse(alarmTimes("America/New_York").contains(nine))
  }
}
