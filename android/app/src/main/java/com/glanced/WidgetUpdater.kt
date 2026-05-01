package com.glanced

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

object WidgetUpdater {
  fun updateAll(context: Context) {
    val appContext = context.applicationContext
    val mgr = AppWidgetManager.getInstance(appContext)
    val ids = mgr.getAppWidgetIds(ComponentName(appContext, TaskWidgetProvider::class.java))
    val top = TaskStore.topTitle(appContext)
    for (id in ids) {
      updateWidget(appContext, mgr, id, top)
    }
  }

  fun updateWidget(context: Context, mgr: AppWidgetManager, widgetId: Int, topTitle: String?) {
    val views = RemoteViews(context.packageName, R.layout.widget_task)
    val hasTask = !topTitle.isNullOrBlank()
    if (hasTask) {
      views.setTextViewText(R.id.widget_title, topTitle)
    } else {
      views.setTextViewText(R.id.widget_title, context.getString(R.string.widget_empty))
    }
    val clickPending: PendingIntent =
        if (hasTask) {
          PendingIntent.getBroadcast(
              context,
              widgetId,
              Intent(context, TaskCompleteReceiver::class.java)
                  .setAction(TaskCompleteReceiver.ACTION_COMPLETE),
              PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
          )
        } else {
          PendingIntent.getActivity(
              context,
              widgetId + 10_000,
              Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
              },
              PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
          )
        }
    views.setOnClickPendingIntent(R.id.widget_root, clickPending)
    mgr.updateAppWidget(widgetId, views)
  }
}
