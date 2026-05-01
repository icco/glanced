package com.glanced

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray

class GlancedTasksModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "GlancedTasks"

  @ReactMethod
  fun getTasksJson(promise: Promise) {
    try {
      promise.resolve(TaskStore.readJson(reactApplicationContext))
    } catch (e: Exception) {
      promise.reject("ERR", e.message, e)
    }
  }

  @ReactMethod
  fun setTasksJson(json: String, promise: Promise) {
    try {
      JSONArray(json)
      TaskStore.writeJson(reactApplicationContext, json)
      WidgetUpdater.updateAll(reactApplicationContext)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("ERR", e.message ?: "invalid json", e)
    }
  }
}
