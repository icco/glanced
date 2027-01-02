package com.timeclimbers.glanced

import android.content.Context
import android.text.Spanned
import android.text.style.StrikethroughSpan
import android.view.View
import android.widget.ListView
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class WidgetUpdaterTest {
  private val context = ApplicationProvider.getApplicationContext<Context>()

  @After
  fun tearDown() {
    GlancedDb.closeForTest()
    context.deleteDatabase("glanced.db")
  }

  @Test
  fun deepLinkEncodesCardId() {
    assertEquals(
        "glanced://card/today%3A2026-11-12?line=abc",
        WidgetUpdater.deepLink("today:2026-11-12", mapOf("line" to "abc")).toString(),
    )
  }

  @Test
  fun nextMidnightIsLocal() {
    val now = ZonedDateTime.of(2026, 11, 12, 23, 30, 0, 0, ZoneId.of("Pacific/Auckland"))
    val expected = ZonedDateTime.of(2026, 11, 13, 0, 0, 0, 0, ZoneId.of("Pacific/Auckland")).toInstant().toEpochMilli()
    assertEquals(expected, MidnightScheduler.nextMidnight(now))
  }

  @Test
  fun renderShowsLinesAndCarryOver() {
    val db = GlancedDb.get(context)
    val device = GlancedDb.deviceId(db)
    WidgetStore.ensureCard(db, "today:2026-11-11", 1, device)
    db.execSQL(
        "INSERT INTO lines (id, card_id, position, text, signal, updated_at, device_id) VALUES ('y1', 'today:2026-11-11', 0, 'Call Charles', 'half', 1, ?)",
        arrayOf(device),
    )
    val today = applyWidget(context, 7, LocalDate.of(2026, 11, 12))
    assertEquals("Carry over 1", today.findViewById<TextView>(R.id.carry_over).text.toString())
    assertEquals(View.VISIBLE, today.findViewById<View>(R.id.card_empty).visibility)
    assertEquals(View.GONE, today.findViewById<View>(R.id.lines).visibility)

    val yesterday = applyWidget(context, 7, LocalDate.of(2026, 11, 11))
    assertEquals(View.VISIBLE, yesterday.findViewById<View>(R.id.lines).visibility)
    assertEquals(View.GONE, yesterday.findViewById<View>(R.id.carry_over).visibility)
    val row = widgetRow(yesterday, 0)
    assertEquals("Call Charles", row.findViewById<TextView>(R.id.text).text.toString())
    assertEquals("◐", row.findViewById<TextView>(R.id.dot).text.toString())
  }

  @Test
  fun doneAndCarriedOverLinesAreStruckThrough() {
    val db = GlancedDb.get(context)
    val device = GlancedDb.deviceId(db)
    WidgetPrefs.setTab(context, 8, "next")
    WidgetStore.ensureCard(db, "next", 1, device)
    listOf("empty", "done", "migrated").forEachIndexed { i, signal ->
      db.execSQL(
          "INSERT INTO lines (id, card_id, position, text, signal, updated_at, device_id) VALUES (?, 'next', ?, 'Call Ada', ?, 1, ?)",
          arrayOf<Any>("s$i", i, signal, device),
      )
    }
    val v = applyWidget(context, 8, LocalDate.of(2026, 11, 12))
    val struck = (0..2).map { i ->
      val text = widgetRow(v, i).findViewById<TextView>(R.id.text).text
      text is Spanned && text.getSpans(0, text.length, StrikethroughSpan::class.java).isNotEmpty()
    }
    assertEquals(listOf(false, true, true), struck)
  }

  @Test
  fun everyLineIsInTheScrollableList() {
    val db = GlancedDb.get(context)
    val device = GlancedDb.deviceId(db)
    WidgetPrefs.setTab(context, 9, "next")
    WidgetStore.ensureCard(db, "next", 1, device)
    for (i in 0..11) {
      db.execSQL(
          "INSERT INTO lines (id, card_id, position, text, signal, updated_at, device_id) VALUES (?, 'next', ?, 'line ' || ?, 'empty', 1, ?)",
          arrayOf<Any>("n$i", i, i, device),
      )
    }
    val v = applyWidget(context, 9, LocalDate.of(2026, 11, 12))
    assertEquals(12, v.findViewById<ListView>(R.id.lines).adapter.count)
    assertEquals("line 11", widgetRow(v, 11).findViewById<TextView>(R.id.text).text.toString())
  }
}
