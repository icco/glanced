package com.glanced

import com.facebook.fbreact.specs.NativeGlancedTasksSpec
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import org.json.JSONArray

class NativeGlancedTasksModule(reactContext: ReactApplicationContext) :
    NativeGlancedTasksSpec(reactContext) {

  override fun getTasksJson(promise: Promise) {
    try {
      promise.resolve(TaskStore.readJson(reactApplicationContext))
    } catch (e: Exception) {
      promise.reject("ERR", e.message, e)
    }
  }

  override fun setTasksJson(json: String, promise: Promise) {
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
