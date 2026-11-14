package com.timeclimbers.glanced

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import java.time.LocalDate
import java.time.format.DateTimeFormatter

object WidgetUpdater {
  const val ROWS = 10
  private val tabs = listOf("today", "next", "someday")
  private val tabIds = listOf(R.id.tab_today, R.id.tab_next, R.id.tab_someday)
  private val rowIds = (0 until ROWS).map { id("row_$it") }
  private val dotIds = (0 until ROWS).map { id("dot_$it") }
  private val textIds = (0 until ROWS).map { id("text_$it") }
  private val glyphs = mapOf("empty" to "○", "half" to "◐", "done" to "●", "delegated" to "→", "migrated" to "»")

  private fun id(name: String): Int = R.id::class.java.getField(name).getInt(null)

  fun updateAll(context: Context) {
    val app = context.applicationContext
    val mgr = AppWidgetManager.getInstance(app)
    for (widgetId in mgr.getAppWidgetIds(ComponentName(app, CardWidgetProvider::class.java))) {
      mgr.updateAppWidget(widgetId, render(app, widgetId, LocalDate.now()))
    }
  }

  fun cardIdFor(tab: String, today: LocalDate): String =
      if (tab == "today") WidgetStore.todayCardId(today) else tab

  fun render(context: Context, widgetId: Int, today: LocalDate): RemoteViews {
    val db = GlancedDb.get(context)
    val tab = WidgetPrefs.tab(context, widgetId)
    val cardId = cardIdFor(tab, today)
    val lines = WidgetStore.lines(db, cardId)
    val views = RemoteViews(context.packageName, R.layout.widget_card)
    val theme = WidgetTheme(context, WidgetStore.themeMode(db))
    for (id in listOf(R.id.card_signal, R.id.add, R.id.carry_over) + dotIds) theme.text(views, id, WidgetTheme.Role.INK)
    for (id in listOf(R.id.card_date, R.id.card_empty, R.id.more)) theme.text(views, id, WidgetTheme.Role.MUTED)

    views.setInt(R.id.widget_root, "setBackgroundResource", theme.background(tab))
    tabs.forEachIndexed { i, t ->
      theme.text(views, tabIds[i], if (t == tab) WidgetTheme.Role.INK else WidgetTheme.Role.MUTED)
      views.setOnClickPendingIntent(tabIds[i], WidgetActionReceiver.tabIntent(context, widgetId, t))
    }

    if (tab == "today") {
      views.setTextViewText(R.id.card_date, today.format(DateTimeFormatter.ofPattern("EEE, MMM d")))
      val signal =
          db.rawQuery("SELECT card_signal FROM cards WHERE id = ? AND deleted = 0", arrayOf(cardId)).use {
            if (it.moveToFirst()) it.getInt(0) else 0
          }
      views.setTextViewText(R.id.card_signal, "●".repeat(signal) + "○".repeat(3 - signal))
      views.setViewVisibility(R.id.card_date, View.VISIBLE)
    } else {
      views.setTextViewText(R.id.card_signal, "")
      views.setViewVisibility(R.id.card_date, View.GONE)
    }

    val shown = lines.take(ROWS)
    views.setViewVisibility(R.id.card_empty, if (shown.isEmpty()) View.VISIBLE else View.GONE)
    for (i in 0 until ROWS) {
      val line = shown.getOrNull(i)
      if (line == null) {
        views.setViewVisibility(rowIds[i], View.GONE)
        continue
      }
      views.setViewVisibility(rowIds[i], View.VISIBLE)
      views.setTextViewText(dotIds[i], glyphs[line.signal] ?: "○")
      views.setTextViewText(textIds[i], line.text)
      val muted = line.signal == "done" || line.signal == "migrated"
      theme.text(views, textIds[i], if (muted) WidgetTheme.Role.MUTED else WidgetTheme.Role.INK)
      views.setOnClickPendingIntent(dotIds[i], WidgetActionReceiver.cycleIntent(context, widgetId, i, line.id))
      views.setOnClickPendingIntent(textIds[i], openIntent(context, widgetId, 30 + i, cardId, mapOf("line" to line.id)))
    }

    val extra = lines.size - shown.size
    views.setTextViewText(R.id.more, if (extra > 0) context.getString(R.string.widget_more, extra) else "")

    val carry = if (tab == "today" && lines.isEmpty()) WidgetStore.unfinishedYesterdayCount(db, today) else 0
    if (carry > 0) {
      views.setTextViewText(R.id.carry_over, context.getString(R.string.widget_carry_over, carry))
      views.setOnClickPendingIntent(R.id.carry_over, openIntent(context, widgetId, 51, cardId, mapOf("carryover" to "1")))
    } else {
      views.setTextViewText(R.id.carry_over, "")
    }
    views.setOnClickPendingIntent(R.id.add, openIntent(context, widgetId, 50, cardId, emptyMap()))
    return views
  }

  fun deepLink(cardId: String, query: Map<String, String>): Uri =
      Uri.Builder()
          .scheme("glanced")
          .authority("card")
          .appendPath(cardId)
          .apply { query.forEach { (k, v) -> appendQueryParameter(k, v) } }
          .build()

  private fun openIntent(context: Context, widgetId: Int, slot: Int, cardId: String, query: Map<String, String>): PendingIntent {
    val intent =
        Intent(Intent.ACTION_VIEW, deepLink(cardId, query), context, MainActivity::class.java).addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP,
        )
    return PendingIntent.getActivity(
        context,
        widgetId * 100 + slot,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

}
