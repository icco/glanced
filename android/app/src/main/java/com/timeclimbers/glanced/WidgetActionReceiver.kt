package com.timeclimbers.glanced

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import expo.modules.notifications.service.delegates.ExpoSchedulingDelegate

class WidgetActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (!accepts(intent)) return
    val pending = goAsync()
    Thread {
          try {
            handle(context.applicationContext, intent)
          } catch (e: Exception) {
            Log.e(TAG, "widget action ${intent.action} failed", e)
          } finally {
            pending.finish()
          }
        }
        .start()
  }

  internal fun accepts(intent: Intent): Boolean = intent.action in ACTIONS

  internal fun handle(context: Context, intent: Intent) {
    when (intent.action) {
      ACTION_TAB -> {
        val widgetId = intent.getIntExtra(EXTRA_WIDGET_ID, -1)
        val tab = intent.getStringExtra(EXTRA_TAB) ?: return
        WidgetPrefs.setTab(context, widgetId, tab)
      }
      ACTION_CYCLE -> {
        val lineId = intent.getStringExtra(EXTRA_LINE_ID) ?: return
        val db = GlancedDb.get(context)
        WidgetStore.cycleSignal(db, lineId, System.currentTimeMillis(), GlancedDb.deviceId(db))
      }
      else -> {
        if (intent.action == Intent.ACTION_TIMEZONE_CHANGED) {
          // expo-notifications sets each daily alarm at a fixed instant and only works out the next one after it fires.
          ExpoSchedulingDelegate(context).setupScheduledNotifications()
        }
        MidnightScheduler.schedule(context)
      }
    }
    WidgetUpdater.updateAll(context)
  }

  companion object {
    private const val TAG = "GlancedWidget"
    const val ACTION_TAB = "com.timeclimbers.glanced.ACTION_TAB"
    const val ACTION_CYCLE = "com.timeclimbers.glanced.ACTION_CYCLE"
    const val ACTION_MIDNIGHT = "com.timeclimbers.glanced.ACTION_MIDNIGHT"
    const val EXTRA_WIDGET_ID = "widget_id"
    const val EXTRA_TAB = "tab"
    const val EXTRA_LINE_ID = "line_id"
    private val ACTIONS =
        setOf(
            ACTION_TAB,
            ACTION_CYCLE,
            ACTION_MIDNIGHT,
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_DATE_CHANGED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
        )

    private fun broadcast(context: Context, code: Int, intent: Intent): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            code,
            intent.setClass(context, WidgetActionReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    fun tabIntent(context: Context, widgetId: Int, tab: String): PendingIntent =
        broadcast(
            context,
            widgetId * 100 + listOf("today", "next", "someday").indexOf(tab),
            Intent(ACTION_TAB).putExtra(EXTRA_WIDGET_ID, widgetId).putExtra(EXTRA_TAB, tab),
        )

    fun cycleIntent(context: Context, lineId: String): Intent =
        Intent(ACTION_CYCLE)
            .setClass(context, WidgetActionReceiver::class.java)
            .addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
            .putExtra(EXTRA_LINE_ID, lineId)

    fun midnightIntent(context: Context): PendingIntent = broadcast(context, -1, Intent(ACTION_MIDNIGHT))
  }
}
