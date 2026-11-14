package com.timeclimbers.glanced

import android.database.Cursor
import android.database.sqlite.SQLiteCursor
import android.database.sqlite.SQLiteDatabase
import org.json.JSONArray
import org.json.JSONObject

object SqlBridge {
  private val readPrefixes = listOf("SELECT", "PRAGMA", "WITH")

  fun execute(db: SQLiteDatabase, sql: String, paramsJson: String): String {
    val params = JSONArray(paramsJson)
    val head = sql.trimStart().take(6).uppercase()
    if (readPrefixes.none { head.startsWith(it) }) {
      db.execSQL(sql, Array(params.length()) { i -> if (params.isNull(i)) null else params.get(i) })
      return "[]"
    }
    val factory =
        SQLiteDatabase.CursorFactory { _, driver, editTable, query ->
          for (i in 0 until params.length()) {
            val idx = i + 1
            when (val v = params.get(i)) {
              JSONObject.NULL -> query.bindNull(idx)
              is Int -> query.bindLong(idx, v.toLong())
              is Long -> query.bindLong(idx, v)
              is Double -> query.bindDouble(idx, v)
              is Number -> query.bindDouble(idx, v.toDouble())
              is Boolean -> query.bindLong(idx, if (v) 1 else 0)
              else -> query.bindString(idx, v.toString())
            }
          }
          SQLiteCursor(driver, editTable, query)
        }
    return db.rawQueryWithFactory(factory, sql, null, "").use(::toJson)
  }

  private fun toJson(c: Cursor): String {
    val out = JSONArray()
    while (c.moveToNext()) {
      val row = JSONObject()
      for (i in 0 until c.columnCount) {
        val name = c.getColumnName(i)
        when (c.getType(i)) {
          Cursor.FIELD_TYPE_NULL -> row.put(name, JSONObject.NULL)
          Cursor.FIELD_TYPE_INTEGER -> row.put(name, c.getLong(i))
          Cursor.FIELD_TYPE_FLOAT -> row.put(name, c.getDouble(i))
          else -> row.put(name, c.getString(i))
        }
      }
      out.put(row)
    }
    return out.toString()
  }
}
