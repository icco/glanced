package com.timeclimbers.glanced

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.core.app.ApplicationProvider
import java.time.LocalDate
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class WidgetStoreTest {
  private val context = ApplicationProvider.getApplicationContext<Context>()
  private lateinit var db: SQLiteDatabase
  private lateinit var device: String

  @Before
  fun setUp() {
    db = GlancedDb.get(context)
    device = GlancedDb.deviceId(db)
  }

  @After
  fun tearDown() {
    GlancedDb.closeForTest()
    context.deleteDatabase("glanced.db")
  }

  private fun insertLine(id: String, cardId: String, position: Int, signal: String = "empty", updatedAt: Long = 100) {
    WidgetStore.ensureCard(db, cardId, 1, device)
    db.execSQL(
        "INSERT INTO lines (id, card_id, position, text, signal, updated_at, device_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
        arrayOf<Any>(id, cardId, position, "task $id", signal, updatedAt, device),
    )
  }

  private fun lastOutbox(entityId: String): JSONObject =
      db.rawQuery("SELECT payload FROM outbox WHERE entity_id = ? ORDER BY seq DESC LIMIT 1", arrayOf(entityId)).use {
        assertTrue("no outbox row for $entityId", it.moveToFirst())
        JSONObject(it.getString(0))
      }

  @Test
  fun cycleSignalWritesOutboxPayloadMatchingWireFormat() {
    insertLine("l1", "next", 0)
    WidgetStore.cycleSignal(db, "l1", 5000, device)
    val p = lastOutbox("l1")
    val keys = p.keys().asSequence().toSet()
    assertEquals(setOf("id", "card_id", "position", "text", "signal", "migrated_to", "updated_at", "device_id", "deleted"), keys)
    assertEquals("half", p.getString("signal"))
    assertEquals(5000L, p.getLong("updated_at"))
    assertEquals(false, p.getBoolean("deleted"))
    assertTrue(p.isNull("migrated_to"))
    assertEquals("half", WidgetStore.lines(db, "next").single().signal)
  }

  @Test
  fun cycleSignalOrder() {
    insertLine("l1", "next", 0)
    val seen = (1..3).map {
      WidgetStore.cycleSignal(db, "l1", 1000L + it, device)
      WidgetStore.lines(db, "next").single().signal
    }
    assertEquals(listOf("half", "done", "empty"), seen)
  }

  @Test
  fun cycleSignalBumpsClockPastStoredValue() {
    insertLine("l1", "next", 0, updatedAt = 9000)
    WidgetStore.cycleSignal(db, "l1", 5000, device)
    assertEquals(9001L, lastOutbox("l1").getLong("updated_at"))
  }

  @Test
  fun cycleSignalSkipsMigrated() {
    insertLine("l1", "next", 0, signal = "migrated")
    WidgetStore.cycleSignal(db, "l1", 5000, device)
    assertEquals("migrated", WidgetStore.lines(db, "next").single().signal)
    db.rawQuery("SELECT COUNT(*) FROM outbox WHERE entity_id = 'l1'", null).use {
      it.moveToFirst()
      assertEquals(0, it.getInt(0))
    }
  }

  @Test
  fun todayCardIdUsesLocalDate() {
    assertEquals("today:2026-11-12", WidgetStore.todayCardId(LocalDate.of(2026, 11, 12)))
  }

  @Test
  fun ensureCardCreatesOnceWithOutbox() {
    WidgetStore.ensureCard(db, "today:2026-11-12", 7, device)
    WidgetStore.ensureCard(db, "today:2026-11-12", 8, device)
    val p = lastOutbox("today:2026-11-12")
    assertEquals("today", p.getString("kind"))
    assertEquals("2026-11-12", p.getString("date"))
    assertEquals(7L, p.getLong("updated_at"))
    db.rawQuery("SELECT COUNT(*) FROM cards", null).use {
      it.moveToFirst()
      assertEquals(1, it.getInt(0))
    }
  }

  @Test
  fun unfinishedYesterdayCountCountsEmptyAndHalf() {
    insertLine("a", "today:2026-11-10", 0, "empty")
    insertLine("b", "today:2026-11-10", 1, "half")
    insertLine("c", "today:2026-11-10", 2, "done")
    insertLine("d", "today:2026-11-10", 3, "migrated")
    insertLine("e", "today:2026-11-08", 0, "empty")
    assertEquals(2, WidgetStore.unfinishedYesterdayCount(db, LocalDate.of(2026, 11, 12)))
    assertEquals(1, WidgetStore.unfinishedYesterdayCount(db, LocalDate.of(2026, 11, 10)))
  }

  @Test
  fun linesExcludeDeletedAndOrderByPosition() {
    insertLine("b", "next", 1)
    insertLine("a", "next", 0)
    insertLine("z", "next", 2)
    db.execSQL("UPDATE lines SET deleted = 1 WHERE id = 'z'")
    assertEquals(listOf("a", "b"), WidgetStore.lines(db, "next").map { it.id })
  }

  @Test
  fun cycleSignalConcurrentWithAppWrite() {
    insertLine("l1", "next", 0)
    val started = CountDownLatch(1)
    val writer = Thread {
      db.beginTransactionNonExclusive()
      try {
        db.execSQL("INSERT INTO meta (key, value) VALUES ('busy', '1')")
        started.countDown()
        Thread.sleep(200)
        db.setTransactionSuccessful()
      } finally {
        db.endTransaction()
      }
    }
    writer.start()
    assertTrue(started.await(2, TimeUnit.SECONDS))
    WidgetStore.cycleSignal(db, "l1", 5000, device)
    writer.join()
    assertEquals("half", WidgetStore.lines(db, "next").single().signal)
    db.rawQuery("SELECT value FROM meta WHERE key = 'busy'", null).use { assertTrue(it.moveToFirst()) }
  }
}
