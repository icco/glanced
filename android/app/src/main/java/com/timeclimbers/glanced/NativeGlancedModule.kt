package com.timeclimbers.glanced

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import java.util.concurrent.Executors

class NativeGlancedModule(context: ReactApplicationContext) : NativeGlancedSpec(context) {
  private val executor = Executors.newSingleThreadExecutor()

  private fun db() = GlancedDb.get(reactApplicationContext)

  private fun run(promise: Promise, block: () -> Any?) {
    executor.execute {
      try {
        promise.resolve(block())
      } catch (e: Exception) {
        promise.reject("ERR_SQL", e.message ?: e.toString(), e)
      }
    }
  }

  override fun execute(sql: String, paramsJson: String, promise: Promise) =
      run(promise) { SqlBridge.execute(db(), sql, paramsJson) }

  override fun begin(promise: Promise) = run(promise) { db().beginTransactionNonExclusive(); null }

  override fun commit(promise: Promise) =
      run(promise) {
        val db = db()
        db.setTransactionSuccessful()
        db.endTransaction()
        null
      }

  override fun rollback(promise: Promise) = run(promise) { db().endTransaction(); null }

  override fun refreshWidgets() {
    WidgetUpdater.updateAll(reactApplicationContext)
  }

  override fun invalidate() {
    executor.execute { GlancedDb.endAbandonedTransactions(db()) }
    executor.shutdown()
    super.invalidate()
  }
}
