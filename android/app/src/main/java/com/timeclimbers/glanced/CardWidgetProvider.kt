package com.timeclimbers.glanced

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import java.time.LocalDate

class CardWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    val today = LocalDate.now()
    for (id in appWidgetIds) {
      appWidgetManager.updateAppWidget(id, WidgetUpdater.render(context, id, today))
    }
    MidnightScheduler.schedule(context)
  }

  override fun onEnabled(context: Context) {
    MidnightScheduler.schedule(context)
  }

  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    appWidgetIds.forEach { WidgetPrefs.remove(context, it) }
  }
}
