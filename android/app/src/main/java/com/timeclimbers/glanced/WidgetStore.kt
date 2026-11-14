package com.timeclimbers.glanced

import android.database.sqlite.SQLiteDatabase
import java.time.LocalDate
import org.json.JSONObject

data class WidgetLine(val id: String, val position: Int, val text: String, val signal: String)

object WidgetStore {
  private val cycle = mapOf("empty" to "half", "half" to "done", "done" to "empty")

  fun todayCardId(date: LocalDate): String = "today:$date"

  fun lines(db: SQLiteDatabase, cardId: String): List<WidgetLine> =
      db.rawQuery(
              "SELECT id, position, text, signal FROM lines WHERE card_id = ? AND deleted = 0 ORDER BY position, updated_at, id",
              arrayOf(cardId),
          )
          .use { c ->
            buildList {
              while (c.moveToNext()) add(WidgetLine(c.getString(0), c.getInt(1), c.getString(2), c.getString(3)))
            }
          }

  fun ensureCard(db: SQLiteDatabase, cardId: String, now: Long, deviceId: String) {
    db.beginTransactionNonExclusive()
    try {
      val exists =
          db.rawQuery("SELECT 1 FROM cards WHERE id = ? AND deleted = 0", arrayOf(cardId)).use { it.moveToFirst() }
      if (!exists) {
        val date = cardId.removePrefix("today:").takeIf { cardId.startsWith("today:") }
        val kind = if (date != null) "today" else cardId
        db.execSQL(
            "INSERT OR REPLACE INTO cards (id, kind, date, card_signal, updated_at, device_id, deleted) VALUES (?, ?, ?, 0, ?, ?, 0)",
            arrayOf<Any?>(cardId, kind, date, now, deviceId),
        )
        val payload =
            JSONObject()
                .put("id", cardId)
                .put("kind", kind)
                .put("date", date ?: JSONObject.NULL)
                .put("card_signal", 0)
                .put("updated_at", now)
                .put("device_id", deviceId)
                .put("deleted", false)
        outbox(db, "card", cardId, payload)
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun cycleSignal(db: SQLiteDatabase, lineId: String, now: Long, deviceId: String) {
    db.beginTransactionNonExclusive()
    try {
      db.rawQuery(
              "SELECT card_id, position, text, signal, migrated_to, updated_at FROM lines WHERE id = ? AND deleted = 0",
              arrayOf(lineId),
          )
          .use { c ->
            if (!c.moveToFirst()) return@use
            val next = cycle[c.getString(3)] ?: return@use
            val updatedAt = maxOf(now, c.getLong(5) + 1)
            db.execSQL(
                "UPDATE lines SET signal = ?, updated_at = ?, device_id = ? WHERE id = ?",
                arrayOf<Any>(next, updatedAt, deviceId, lineId),
            )
            val payload =
                JSONObject()
                    .put("id", lineId)
                    .put("card_id", c.getString(0))
                    .put("position", c.getInt(1))
                    .put("text", c.getString(2))
                    .put("signal", next)
                    .put("migrated_to", if (c.isNull(4)) JSONObject.NULL else c.getString(4))
                    .put("updated_at", updatedAt)
                    .put("device_id", deviceId)
                    .put("deleted", false)
            outbox(db, "line", lineId, payload)
          }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun themeMode(db: SQLiteDatabase): String =
      db.rawQuery("SELECT value FROM meta WHERE key = 'theme'", null).use {
        if (it.moveToFirst()) it.getString(0) else "system"
      }

  fun unfinishedYesterdayCount(db: SQLiteDatabase, today: LocalDate): Int =
      db.rawQuery(
              """
              SELECT COUNT(*) FROM lines WHERE deleted = 0 AND signal IN ('empty', 'half') AND card_id = (
                SELECT id FROM cards WHERE kind = 'today' AND deleted = 0 AND date < ? ORDER BY date DESC LIMIT 1
              )
              """,
              arrayOf(today.toString()),
          )
          .use {
            it.moveToFirst()
            it.getInt(0)
          }

  private fun outbox(db: SQLiteDatabase, entity: String, id: String, payload: JSONObject) {
    db.execSQL(
        "INSERT INTO outbox (entity, entity_id, payload) VALUES (?, ?, ?)",
        arrayOf(entity, id, payload.toString()),
    )
  }
}
