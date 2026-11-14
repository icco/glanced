package com.timeclimbers.glanced

import android.app.AlarmManager
import android.content.Context
import java.time.ZoneId
import java.time.ZonedDateTime

object MidnightScheduler {
  fun nextMidnight(now: ZonedDateTime): Long =
      now.toLocalDate().plusDays(1).atStartOfDay(now.zone).toInstant().toEpochMilli()

  fun schedule(context: Context) {
    val alarms = context.getSystemService(AlarmManager::class.java) ?: return
    alarms.setAndAllowWhileIdle(
        AlarmManager.RTC,
        nextMidnight(ZonedDateTime.now(ZoneId.systemDefault())),
        WidgetActionReceiver.midnightIntent(context),
    )
  }

}
