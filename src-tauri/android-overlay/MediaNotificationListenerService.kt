package com.heavener.inktune

import android.service.notification.NotificationListenerService

/**
 * Bound by Android's MediaSessionManager to inspect and control active
 * media playback sessions across music apps (NetEase, QQ Music, Spotify, etc.)
 * once the user grants Notification Access.
 */
class MediaNotificationListenerService : NotificationListenerService()
