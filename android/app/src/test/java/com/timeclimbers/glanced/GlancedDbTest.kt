package com.timeclimbers.glanced

import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class GlancedDbTest {
  private val context = ApplicationProvider.getApplicationContext<android.content.Context>()

  @After
  fun tearDown() {
    GlancedDb.closeForTest()
  }

  @Test
  fun schemaSetsWal() {
    val db = GlancedDb.get(context)
    db.rawQuery("PRAGMA journal_mode", null).use {
      it.moveToFirst()
      assertEquals("wal", it.getString(0).lowercase())
    }
  }

  @Test
  fun schemaCreatesTables() {
    val rows = JSONArray(SqlBridge.execute(GlancedDb.get(context), "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('cards','lines','outbox','meta') ORDER BY name", "[]"))
    assertEquals(4, rows.length())
  }

  @Test
  fun firstOpenDeletesOldTaskQueue() {
    GlancedDb.closeForTest()
    context.deleteDatabase("glanced.db")
    context.getSharedPreferences("glanced_tasks", android.content.Context.MODE_PRIVATE).edit().putString("tasks_json", "[]").commit()
    GlancedDb.get(context)
    assertTrue(context.getSharedPreferences("glanced_tasks", android.content.Context.MODE_PRIVATE).all.isEmpty())
  }

  @Test
  fun deviceIdStable() {
    val first = GlancedDb.deviceId(GlancedDb.get(context))
    GlancedDb.closeForTest()
    val second = GlancedDb.deviceId(GlancedDb.get(context))
    assertEquals(first, second)
    assertTrue(Regex("^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$").matches(first))
  }

  @Test
  fun bridgeBindsTypedParamsAndReturnsRows() {
    val db = GlancedDb.get(context)
    SqlBridge.execute(db, "INSERT INTO cards (id, kind, date, card_signal, updated_at, device_id) VALUES (?, ?, ?, ?, ?, ?)", "[\"next\",\"next\",null,2,1794480000000,\"d\"]")
    val rows = JSONArray(SqlBridge.execute(db, "SELECT id, date, card_signal, updated_at FROM cards WHERE card_signal > ?", "[1]"))
    assertEquals(1, rows.length())
    val row = rows.getJSONObject(0)
    assertEquals("next", row.getString("id"))
    assertTrue(row.isNull("date"))
    assertEquals(2, row.getInt("card_signal"))
    assertEquals(1794480000000L, row.getLong("updated_at"))
  }

  @Test
  fun endAbandonedTransactionsReleasesWriter() {
    val db = GlancedDb.get(context)
    val executor = java.util.concurrent.Executors.newSingleThreadExecutor()
    executor.submit { db.beginTransactionNonExclusive() }.get()
    executor.submit { GlancedDb.endAbandonedTransactions(db) }.get()
    executor.shutdown()
    val writer = Thread { db.execSQL("INSERT INTO meta (key, value) VALUES ('after', '1')") }
    writer.start()
    writer.join(2000)
    assertTrue("writer still blocked", !writer.isAlive)
  }

  @Test
  fun bridgeReturnsEmptyArrayForWrites() {
    val out = SqlBridge.execute(GlancedDb.get(context), "INSERT INTO meta (key, value) VALUES (?, ?)", "[\"k\",\"v\"]")
    assertEquals("[]", out)
  }
}
