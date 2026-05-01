package com.glanced

import android.content.Context
import org.json.JSONArray

object TaskStore {
  private const val PREFS = "glanced_tasks"
  private const val KEY = "tasks_json"

  fun readJson(context: Context): String {
    val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    return prefs.getString(KEY, "[]") ?: "[]"
  }

  fun writeJson(context: Context, json: String) {
    context.applicationContext
        .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .edit()
        .putString(KEY, json)
        .apply()
  }

  /** @return true if a task was removed */
  fun completeTop(context: Context): Boolean {
    return try {
      val arr = JSONArray(readJson(context))
      if (arr.length() == 0) return false
      val newArr = JSONArray()
      for (i in 1 until arr.length()) {
        newArr.put(arr.getJSONObject(i))
      }
      writeJson(context, newArr.toString())
      true
    } catch (_: Exception) {
      false
    }
  }

  fun topTitle(context: Context): String? {
    return try {
      val arr = JSONArray(readJson(context))
      if (arr.length() == 0) return null
      arr.getJSONObject(0).getString("title")
    } catch (_: Exception) {
      null
    }
  }
}
