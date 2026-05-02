package com.glanced

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class TaskCompleteReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (intent?.action != ACTION_COMPLETE) return
    TaskStore.completeTop(context)
    WidgetUpdater.updateAll(context)
  }

  companion object {
    const val ACTION_COMPLETE = "com.glanced.ACTION_COMPLETE_TOP"
  }
}
