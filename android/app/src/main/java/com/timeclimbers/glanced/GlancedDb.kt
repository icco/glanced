package com.timeclimbers.glanced

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.security.SecureRandom

object GlancedDb {
  private const val NAME = "glanced.db"
  private const val VERSION = 1
  private var helper: Helper? = null

  @Synchronized
  fun get(context: Context): SQLiteDatabase {
    val h = helper ?: Helper(context.applicationContext).also { helper = it }
    return h.writableDatabase
  }

  @Synchronized
  fun closeForTest() {
    helper?.close()
    helper = null
  }

  fun endAbandonedTransactions(db: SQLiteDatabase) {
    while (db.inTransaction()) {
      db.endTransaction()
    }
  }

  fun deviceId(db: SQLiteDatabase): String =
      db.rawQuery("SELECT value FROM meta WHERE key = 'device_id'", null).use {
        check(it.moveToFirst()) { "device_id missing" }
        it.getString(0)
      }

  private class Helper(private val context: Context) :
      SQLiteOpenHelper(context, NAME, null, VERSION) {
    init {
      setWriteAheadLoggingEnabled(true)
    }

    override fun onCreate(db: SQLiteDatabase) {
      val schema = context.assets.open("schema.sql").bufferedReader().use { it.readText() }
      schema.split(';').map { it.trim() }.filter { it.isNotEmpty() }.forEach(db::execSQL)
      context.deleteSharedPreferences("glanced_tasks")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    override fun onOpen(db: SQLiteDatabase) {
      db.execSQL(
          "INSERT OR IGNORE INTO meta (key, value) VALUES ('device_id', ?)",
          arrayOf(Uuid7.next()),
      )
    }
  }
}

object Uuid7 {
  private val random = SecureRandom()

  fun next(now: Long = System.currentTimeMillis()): String {
    val b = ByteArray(16)
    random.nextBytes(b)
    for (i in 0 until 6) {
      b[i] = (now ushr (8 * (5 - i))).toByte()
    }
    b[6] = ((b[6].toInt() and 0x0f) or 0x70).toByte()
    b[8] = ((b[8].toInt() and 0x3f) or 0x80).toByte()
    val hex = b.joinToString("") { "%02x".format(it) }
    return "${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}"
  }
}
