package com.heavener.inktune

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Base64
import android.view.KeyEvent
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.core.app.NotificationManagerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream

class MainActivity : TauriActivity() {
  private var attachedWebView: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    // Uniform edge-to-edge + deterministic native insets padding across Android 7–16
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val contentView = findViewById<View>(android.R.id.content)
    applySystemBarColors(isDark = false, bgHex = "#F4EFE5")

    ViewCompat.setOnApplyWindowInsetsListener(contentView) { view, windowInsets ->
      val mask = WindowInsetsCompat.Type.systemBars() or
        WindowInsetsCompat.Type.displayCutout() or
        WindowInsetsCompat.Type.ime()
      val bars = windowInsets.getInsets(mask)
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(contentView)

    // Route Android hardware / gesture back button to InkTune's in-app back stack
    onBackPressedDispatcher.addCallback(
      this,
      object : OnBackPressedCallback(true) {
        override fun handleOnBackPressed() {
          val wv = attachedWebView
          if (wv == null) {
            finish()
            return
          }
          wv.evaluateJavascript(
            "(function(){ return window.__inktuneHandleAndroidBack ? !!window.__inktuneHandleAndroidBack() : false; })()"
          ) { result ->
            if (result != "true") {
              finish()
            }
          }
        }
      }
    )
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    attachedWebView = webView
    webView.addJavascriptInterface(AndroidBridge(), "InkTuneAndroid")

    val contentView = findViewById<View>(android.R.id.content)
    ViewCompat.requestApplyInsets(contentView)

    webView.post {
      webView.evaluateJavascript(
        "window.dispatchEvent(new Event('inktune-android-ready'));",
        null
      )
    }
  }

  override fun onResume() {
    super.onResume()
    attachedWebView?.post {
      attachedWebView?.evaluateJavascript(
        "window.dispatchEvent(new Event('inktune-android-resume'));",
        null
      )
    }
  }

  private fun applySystemBarColors(isDark: Boolean, bgHex: String) {
    val parsedColor = try {
      Color.parseColor(bgHex)
    } catch (_: Exception) {
      if (isDark) Color.parseColor("#15171C") else Color.parseColor("#F4EFE5")
    }

    window.decorView.setBackgroundColor(parsedColor)
    findViewById<View>(android.R.id.content)?.setBackgroundColor(parsedColor)

    @Suppress("DEPRECATION")
    if (Build.VERSION.SDK_INT < 35) {
      window.statusBarColor = parsedColor
      window.navigationBarColor = parsedColor
    }

    WindowInsetsControllerCompat(window, window.decorView).apply {
      isAppearanceLightStatusBars = !isDark
      isAppearanceLightNavigationBars = !isDark
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
    }
  }

  private fun hasNotificationListenerAccess(): Boolean {
    return try {
      val enabled = NotificationManagerCompat.getEnabledListenerPackages(this)
      if (enabled.contains(packageName)) {
        true
      } else {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners")
        flat?.contains(packageName) == true
      }
    } catch (_: Exception) {
      false
    }
  }

  private fun friendlyAndroidAppName(pkg: String): String {
    val lower = pkg.lowercase()
    return when {
      lower.contains("netease.cloudmusic") -> "网易云音乐"
      lower.contains("tencent.qqmusic") -> "QQ 音乐"
      lower.contains("luna.music") -> "汽水音乐"
      lower.contains("kugou") -> "酷狗音乐"
      lower.contains("kuwo") -> "酷我音乐"
      lower.contains("spotify") -> "Spotify"
      lower.contains("apple.android.music") -> "Apple Music"
      lower.contains("danmaku.bili") -> "哔哩哔哩"
      lower.contains("ugc.aweme") -> "抖音"
      lower.contains("ximalaya") -> "喜马拉雅"
      lower.contains("miui.player") -> "小米音乐"
      lower.contains("heytap.music") -> "OPPO 音乐"
      lower.contains("bbkmusic") -> "i音乐"
      lower.contains("huawei.music") -> "华为音乐"
      lower.contains("salt.music") -> "椒盐音乐"
      lower.contains("foobar2000") -> "foobar2000"
      lower.contains("poweramp") -> "Poweramp"
      lower.contains("youtube.music") -> "YouTube Music"
      lower.contains("youtube") -> "YouTube"
      lower.contains("chrome") -> "Chrome 浏览器"
      lower.contains("emmx") -> "Edge 浏览器"
      lower.contains("firefox") -> "Firefox"
      lower.contains("quark") -> "夸克浏览器"
      else -> {
        try {
          val appInfo = packageManager.getApplicationInfo(pkg, 0)
          packageManager.getApplicationLabel(appInfo).toString().ifBlank { pkg }
        } catch (_: Exception) {
          pkg.substringAfterLast('.')
        }
      }
    }
  }

  private fun mapPlaybackStatus(state: Int?): String {
    return when (state) {
      PlaybackState.STATE_PLAYING,
      PlaybackState.STATE_BUFFERING,
      PlaybackState.STATE_FAST_FORWARDING,
      PlaybackState.STATE_REWINDING -> "playing"
      PlaybackState.STATE_PAUSED -> "paused"
      PlaybackState.STATE_STOPPED,
      PlaybackState.STATE_NONE -> "stopped"
      else -> "unknown"
    }
  }

  private fun encodeThumbnail(bitmap: Bitmap?): String? {
    if (bitmap == null) return null
    return try {
      val maxDim = 160
      val scaled = if (bitmap.width > maxDim || bitmap.height > maxDim) {
        val ratio = minOf(maxDim.toFloat() / bitmap.width, maxDim.toFloat() / bitmap.height)
        val w = (bitmap.width * ratio).toInt().coerceAtLeast(1)
        val h = (bitmap.height * ratio).toInt().coerceAtLeast(1)
        Bitmap.createScaledBitmap(bitmap, w, h, true)
      } else {
        bitmap
      }
      val out = ByteArrayOutputStream()
      scaled.compress(Bitmap.CompressFormat.JPEG, 78, out)
      if (scaled !== bitmap) {
        scaled.recycle()
      }
      val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
      "data:image/jpeg;base64,$b64"
    } catch (_: Exception) {
      null
    }
  }

  private fun getActiveExternalControllers(): List<MediaController> {
    val msm = getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager ?: return emptyList()
    val component = ComponentName(this, MediaNotificationListenerService::class.java)
    return try {
      msm.getActiveSessions(component).filter { it.packageName != packageName }
    } catch (_: Exception) {
      emptyList()
    }
  }

  inner class AndroidBridge {
    @JavascriptInterface
    fun setSystemBarTheme(isDark: Boolean, bgHex: String) {
      runOnUiThread {
        applySystemBarColors(isDark, bgHex)
      }
    }

    @JavascriptInterface
    fun hasNotificationAccess(): Boolean {
      return hasNotificationListenerAccess()
    }

    @JavascriptInterface
    fun openNotificationAccessSettings(): Boolean {
      return try {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }

    @JavascriptInterface
    fun getSystemMediaState(preferredSessionId: String?): String {
      val root = JSONObject()
      root.put("supported", true)
      root.put("platform", "android")

      val granted = hasNotificationListenerAccess()
      val sessionsArray = JSONArray()
      var activeSessionId: String? = null

      if (granted) {
        root.put("needsPermission", false)
        root.put("reason", JSONObject.NULL)

        val controllers = getActiveExternalControllers()
        val chosenPkg = preferredSessionId?.takeIf { pref ->
          controllers.any { it.packageName == pref }
        } ?: controllers.firstOrNull {
          mapPlaybackStatus(it.playbackState?.state) == "playing"
        }?.packageName ?: controllers.firstOrNull()?.packageName

        activeSessionId = chosenPkg

        for (ctrl in controllers) {
          val pkg = ctrl.packageName ?: continue
          val meta = ctrl.metadata
          val pb = ctrl.playbackState
          val actions = pb?.actions ?: 0L
          val status = mapPlaybackStatus(pb?.state)
          val isTarget = pkg == chosenPkg

          val title = meta?.getString(MediaMetadata.METADATA_KEY_TITLE)
            ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
            ?: ""
          val artist = meta?.getString(MediaMetadata.METADATA_KEY_ARTIST)
            ?: meta?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
            ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)
            ?: ""
          val album = meta?.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: ""

          val thumb = if (isTarget && meta != null) {
            val bmp = meta.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
              ?: meta.getBitmap(MediaMetadata.METADATA_KEY_ART)
              ?: meta.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
            encodeThumbnail(bmp)
          } else {
            null
          }

          val obj = JSONObject().apply {
            put("id", pkg)
            put("appName", friendlyAndroidAppName(pkg))
            put("title", title)
            put("artist", artist)
            put("album", album)
            put("status", status)
            put("isCurrent", isTarget)
            put("thumbnailDataUrl", thumb ?: JSONObject.NULL)
            put("canPlay", actions == 0L || (actions and (PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PLAY_PAUSE)) != 0L)
            put("canPause", actions == 0L || (actions and (PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE)) != 0L)
            put("canNext", actions == 0L || (actions and PlaybackState.ACTION_SKIP_TO_NEXT) != 0L)
            put("canPrevious", actions == 0L || (actions and PlaybackState.ACTION_SKIP_TO_PREVIOUS) != 0L)
          }
          sessionsArray.put(obj)
        }
      } else {
        root.put("needsPermission", true)
        root.put(
          "reason",
          "开启「通知使用权」后即可实时显示手机上网易云 / QQ音乐 / 汽水音乐 / Spotify / B站等的歌名、封面并在多个 App 间切换；未授权前仍可使用基础播放/切歌控制。"
        )
        val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val isActive = audioManager?.isMusicActive == true
        val fallbackId = "__android_audio_manager__"
        activeSessionId = fallbackId

        val fallbackSession = JSONObject().apply {
          put("id", fallbackId)
          put("appName", "手机系统音频")
          put("title", if (isActive) "手机正在播放音频" else "未检测到正在播放的音频")
          put("artist", "开启通知使用权可显示歌名与专辑封面")
          put("album", "")
          put("status", if (isActive) "playing" else "paused")
          put("isCurrent", true)
          put("thumbnailDataUrl", JSONObject.NULL)
          put("canPlay", true)
          put("canPause", true)
          put("canNext", true)
          put("canPrevious", true)
        }
        sessionsArray.put(fallbackSession)
      }

      root.put("activeSessionId", activeSessionId ?: JSONObject.NULL)
      root.put("sessions", sessionsArray)
      return root.toString()
    }

    @JavascriptInterface
    fun controlSystemMedia(action: String, sessionId: String?): Boolean {
      if (hasNotificationListenerAccess() && sessionId != "__android_audio_manager__") {
        val controllers = getActiveExternalControllers()
        val target = controllers.firstOrNull { it.packageName == sessionId }
          ?: controllers.firstOrNull { mapPlaybackStatus(it.playbackState?.state) == "playing" }
          ?: controllers.firstOrNull()

        if (target != null) {
          val tc = target.transportControls
          when (action) {
            "toggle" -> {
              if (mapPlaybackStatus(target.playbackState?.state) == "playing") {
                tc.pause()
              } else {
                tc.play()
              }
            }
            "play" -> tc.play()
            "pause" -> tc.pause()
            "next" -> tc.skipToNext()
            "previous" -> tc.skipToPrevious()
            "stop" -> tc.stop()
            else -> return false
          }
          return true
        }
      }

      // Fallback: send standard media key event via AudioManager (works even without Notification Access)
      val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
      val keyCode = when (action) {
        "toggle" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
        "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
        "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
        "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
        "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
        "stop" -> KeyEvent.KEYCODE_MEDIA_STOP
        else -> return false
      }
      return try {
        audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, keyCode))
        audioManager.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, keyCode))
        true
      } catch (_: Exception) {
        false
      }
    }

    @JavascriptInterface
    fun importContentUri(uriStr: String, category: String): String {
      val result = JSONObject()
      return try {
        val uri = Uri.parse(uriStr)
        var displayName = "imported_file"
        contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
          if (cursor.moveToFirst()) {
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0) {
              val name = cursor.getString(idx)
              if (!name.isNullOrBlank()) {
                displayName = name
              }
            }
          }
        }
        val safeName = displayName.replace(Regex("[\\\\/:*?\"<>|]"), "_")
        val safeCat = if (category == "books" || category == "music") category else "files"
        val targetDir = File(filesDir, safeCat)
        if (!targetDir.exists()) targetDir.mkdirs()

        var targetFile = File(targetDir, safeName)
        if (targetFile.exists()) {
          val dot = safeName.lastIndexOf('.')
          val stem = if (dot > 0) safeName.substring(0, dot) else safeName
          val ext = if (dot > 0) safeName.substring(dot) else ""
          targetFile = File(targetDir, "${stem}_${System.currentTimeMillis()}${ext}")
        }

        val input = contentResolver.openInputStream(uri)
          ?: throw IllegalStateException("无法打开所选文件流")
        input.use { ins ->
          FileOutputStream(targetFile).use { outs ->
            ins.copyTo(outs, bufferSize = 64 * 1024)
          }
        }

        result.put("ok", true)
        result.put("path", targetFile.absolutePath)
        result.toString()
      } catch (ex: Exception) {
        result.put("ok", false)
        result.put("error", ex.message ?: "导入文件失败")
        result.toString()
      }
    }
  }
}
