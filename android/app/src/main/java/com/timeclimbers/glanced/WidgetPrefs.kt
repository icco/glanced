package com.timeclimbers.glanced

import android.content.Context

object WidgetPrefs {
  private const val FILE = "glanced_widget"
  private val valid = setOf("today", "next", "someday")

  private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun tab(context: Context, widgetId: Int): String =
      prefs(context).getString("tab_$widgetId", "today")?.takeIf { it in valid } ?: "today"

  fun setTab(context: Context, widgetId: Int, tab: String) {
    require(tab in valid) { "unknown tab $tab" }
    prefs(context).edit().putString("tab_$widgetId", tab).apply()
  }

  fun remove(context: Context, widgetId: Int) {
    prefs(context).edit().remove("tab_$widgetId").apply()
  }
}
