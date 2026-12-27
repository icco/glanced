package com.timeclimbers.glanced

import android.appwidget.AppWidgetHostView
import android.content.Context
import android.view.View
import android.widget.ListView
import java.time.LocalDate

// List adapters only bind inside an AppWidgetHostView.
fun applyWidget(context: Context, widgetId: Int, today: LocalDate): View =
    WidgetUpdater.render(context, widgetId, today).apply(context, AppWidgetHostView(context))

fun widgetRow(widget: View, position: Int): View {
  val list = widget.findViewById<ListView>(R.id.lines)
  return list.adapter.getView(position, null, list)
}
