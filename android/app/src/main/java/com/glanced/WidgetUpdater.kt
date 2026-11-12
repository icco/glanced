package com.glanced

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews

object WidgetUpdater {
  fun updateAll(context: Context) {
    val appContext = context.applicationContext
    val mgr = AppWidgetManager.getInstance(appContext)
    val ids = mgr.getAppWidgetIds(ComponentName(appContext, TaskWidgetProvider::class.java))
    for (id in ids) {
      updateWidget(appContext, mgr, id)
    }
  }

  fun updateWidget(context: Context, mgr: AppWidgetManager, widgetId: Int) {
    val views = RemoteViews(context.packageName, R.layout.widget_task)
    views.setTextViewText(R.id.widget_title, context.getString(R.string.app_name))
    mgr.updateAppWidget(widgetId, views)
  }
}
