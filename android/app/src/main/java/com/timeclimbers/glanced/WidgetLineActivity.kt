package com.timeclimbers.glanced

import android.app.Activity
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle

// Rows in a widget list share one PendingIntent, so this routes a tap to the receiver or the app.
class WidgetLineActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val link = intent.data
    val lineId = intent.getStringExtra(WidgetActionReceiver.EXTRA_LINE_ID)
    if (link != null) {
      startActivity(WidgetUpdater.viewIntent(this, link))
    } else if (lineId != null) {
      sendBroadcast(WidgetActionReceiver.cycleIntent(this, lineId))
    }
    finish()
  }

  companion object {
    // Mutable so that each row can fill in its own line.
    fun template(context: Context, requestCode: Int): PendingIntent =
        PendingIntent.getActivity(
            context,
            requestCode,
            Intent(context, WidgetLineActivity::class.java)
                .addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_MULTIPLE_TASK or
                        Intent.FLAG_ACTIVITY_NO_ANIMATION,
                ),
            PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0),
        )

    fun cycleFillIn(lineId: String): Intent = Intent().putExtra(WidgetActionReceiver.EXTRA_LINE_ID, lineId)

    fun openFillIn(link: Uri): Intent = Intent().setData(link)
  }
}
