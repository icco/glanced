package com.glanced

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context

class TaskWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(
      context: Context,
      appWidgetManager: AppWidgetManager,
      appWidgetIds: IntArray,
  ) {
    val top = TaskStore.topTitle(context)
    for (id in appWidgetIds) {
      WidgetUpdater.updateWidget(context, appWidgetManager, id, top)
    }
  }
}
