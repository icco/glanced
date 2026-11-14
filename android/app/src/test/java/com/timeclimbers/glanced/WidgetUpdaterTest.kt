package com.timeclimbers.glanced

import android.content.Context
import android.view.View
import android.widget.FrameLayout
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
    val parent = FrameLayout(context)
    val today = WidgetUpdater.render(context, 7, LocalDate.of(2026, 11, 12)).apply(context, parent)
    assertEquals("Carry over 1", today.findViewById<TextView>(R.id.carry_over).text.toString())
    assertEquals(View.VISIBLE, today.findViewById<View>(R.id.card_empty).visibility)
    assertEquals(View.GONE, today.findViewById<View>(R.id.row_0).visibility)

    val yesterday = WidgetUpdater.render(context, 7, LocalDate.of(2026, 11, 11)).apply(context, parent)
    assertEquals(View.VISIBLE, yesterday.findViewById<View>(R.id.row_0).visibility)
    assertEquals("Call Charles", yesterday.findViewById<TextView>(R.id.text_0).text.toString())
    assertEquals("◐", yesterday.findViewById<TextView>(R.id.dot_0).text.toString())
  }

  @Test
  fun renderShowsOverflowCount() {
    val db = GlancedDb.get(context)
    val device = GlancedDb.deviceId(db)
    WidgetPrefs.setTab(context, 9, "next")
    WidgetStore.ensureCard(db, "next", 1, device)
    for (i in 0..11) {
      db.execSQL(
          "INSERT INTO lines (id, card_id, position, text, signal, updated_at, device_id) VALUES (?, 'next', ?, 'x', 'empty', 1, ?)",
          arrayOf<Any>("n$i", i, device),
      )
    }
    val v = WidgetUpdater.render(context, 9, LocalDate.of(2026, 11, 12)).apply(context, FrameLayout(context))
    assertEquals("+2 more", v.findViewById<TextView>(R.id.more).text.toString())
    assertEquals(View.VISIBLE, v.findViewById<View>(R.id.row_9).visibility)
  }
}
