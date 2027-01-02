package com.timeclimbers.glanced

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.text.SpannableString
import android.text.Spanned
import android.text.style.StrikethroughSpan
import android.view.View
import android.widget.RemoteViews
import androidx.core.widget.RemoteViewsCompat
import java.time.LocalDate
import java.time.format.DateTimeFormatter

object WidgetUpdater {
  private val tabs = listOf("today", "next", "someday")
  private val tabIds = listOf(R.id.tab_today, R.id.tab_next, R.id.tab_someday)
  private val glyphs = mapOf("empty" to "○", "half" to "◐", "done" to "●", "delegated" to "→", "migrated" to "»")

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
    for (id in listOf(R.id.card_signal, R.id.carry_over)) theme.text(views, id, WidgetTheme.Role.INK)
    for (id in listOf(R.id.card_date, R.id.card_empty)) theme.text(views, id, WidgetTheme.Role.MUTED)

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

    views.setViewVisibility(R.id.card_empty, if (lines.isEmpty()) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.lines, if (lines.isEmpty()) View.GONE else View.VISIBLE)
    val items = RemoteViewsCompat.RemoteCollectionItems.Builder().setViewTypeCount(1)
    lines.forEachIndexed { i, line -> items.addItem(i.toLong(), lineViews(context, theme, cardId, line)) }
    RemoteViewsCompat.setRemoteAdapter(context, views, widgetId, R.id.lines, items.build())
    views.setPendingIntentTemplate(R.id.lines, WidgetLineActivity.template(context, widgetId * 100 + 10))

    val carry = if (tab == "today" && lines.isEmpty()) WidgetStore.unfinishedYesterdayCount(db, today) else 0
    views.setViewVisibility(R.id.carry_over, if (carry > 0) View.VISIBLE else View.GONE)
    if (carry > 0) {
      views.setTextViewText(R.id.carry_over, context.getString(R.string.widget_carry_over, carry))
      views.setOnClickPendingIntent(R.id.carry_over, openIntent(context, widgetId, 51, cardId, mapOf("carryover" to "1")))
    }
    return views
  }

  private fun lineViews(context: Context, theme: WidgetTheme, cardId: String, line: WidgetLine): RemoteViews {
    val row = RemoteViews(context.packageName, R.layout.widget_line)
    val muted = line.signal == "done" || line.signal == "migrated"
    theme.text(row, R.id.dot, WidgetTheme.Role.INK)
    theme.text(row, R.id.text, if (muted) WidgetTheme.Role.MUTED else WidgetTheme.Role.INK)
    row.setTextViewText(R.id.dot, glyphs[line.signal] ?: "○")
    row.setTextViewText(R.id.text, if (muted) struck(line.text) else line.text)
    row.setOnClickFillInIntent(R.id.dot, WidgetLineActivity.cycleFillIn(line.id))
    row.setOnClickFillInIntent(R.id.text, WidgetLineActivity.openFillIn(deepLink(cardId, mapOf("line" to line.id))))
    return row
  }

  private fun struck(text: String): CharSequence =
      SpannableString(text).apply { setSpan(StrikethroughSpan(), 0, length, Spanned.SPAN_INCLUSIVE_INCLUSIVE) }

  fun viewIntent(context: Context, link: Uri): Intent =
      Intent(Intent.ACTION_VIEW, link, context, MainActivity::class.java)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

  fun deepLink(cardId: String, query: Map<String, String>): Uri =
      Uri.Builder()
          .scheme("glanced")
          .authority("card")
          .appendPath(cardId)
          .apply { query.forEach { (k, v) -> appendQueryParameter(k, v) } }
          .build()

  private fun openIntent(context: Context, widgetId: Int, slot: Int, cardId: String, query: Map<String, String>): PendingIntent {
    return PendingIntent.getActivity(
        context,
        widgetId * 100 + slot,
        viewIntent(context, deepLink(cardId, query)),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

}
