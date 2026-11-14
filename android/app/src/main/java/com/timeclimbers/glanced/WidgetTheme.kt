package com.timeclimbers.glanced

import android.content.Context
import android.content.res.Configuration
import android.os.Build
import android.widget.RemoteViews

class WidgetTheme(private val context: Context, mode: String) {
  enum class Role { INK, MUTED }

  private val explicitDark: Boolean? =
      when (mode) {
        "dark" -> true
        "light" -> false
        else -> null
      }

  private fun systemDark(): Boolean =
      (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
          Configuration.UI_MODE_NIGHT_YES

  // In system mode the host resolves night-qualified resources, so the widget
  // follows a dark mode switch without the app running. Before API 31 text
  // colors can only be baked in at render time, so the background is too.
  fun background(tab: String): Int =
      when (explicitDark ?: if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) null else systemDark()) {
        null -> autoBackgrounds.getValue(tab)
        true -> darkBackgrounds.getValue(tab)
        false -> lightBackgrounds.getValue(tab)
      }

  fun text(views: RemoteViews, viewId: Int, role: Role) {
    val dark = explicitDark
    if (dark == null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      views.setColorStateList(viewId, "setTextColor", if (role == Role.INK) R.color.ink else R.color.ink_muted)
      return
    }
    val isDark = dark ?: systemDark()
    val res =
        when (role) {
          Role.INK -> if (isDark) R.color.ink_dark else R.color.ink_light
          Role.MUTED -> if (isDark) R.color.ink_muted_dark else R.color.ink_muted_light
        }
    views.setTextColor(viewId, context.getColor(res))
  }

  companion object {
    private val autoBackgrounds =
        mapOf("today" to R.drawable.widget_bg_today, "next" to R.drawable.widget_bg_next, "someday" to R.drawable.widget_bg_someday)
    private val lightBackgrounds =
        mapOf(
            "today" to R.drawable.widget_bg_today_light,
            "next" to R.drawable.widget_bg_next_light,
            "someday" to R.drawable.widget_bg_someday_light,
        )
    private val darkBackgrounds =
        mapOf(
            "today" to R.drawable.widget_bg_today_dark,
            "next" to R.drawable.widget_bg_next_dark,
            "someday" to R.drawable.widget_bg_someday_dark,
        )
  }
}
