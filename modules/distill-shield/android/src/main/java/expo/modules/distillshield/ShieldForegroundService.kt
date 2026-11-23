package expo.modules.distillshield

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Persistent Android 14+ `specialUse` Foreground Service keeping DISTILL Shield
 * enforcement alive across app termination and phone reboots.
 */
class ShieldForegroundService : Service() {

  companion object {
    private const val CHANNEL_ID = "distill_shield_channel"
    private const val NOTIFICATION_ID = 4101
    private const val MONITOR_INTERVAL_MS = 2_000L

    fun start(context: Context) {
      val intent = Intent(context, ShieldForegroundService::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, ShieldForegroundService::class.java))
    }
  }

  private val handler = Handler(Looper.getMainLooper())
  private var lastTrackedPkg: String? = null

  private val monitorTick = object : Runnable {
    override fun run() {
      checkActiveForegroundApp()
      handler.postDelayed(this, MONITOR_INTERVAL_MS)
    }
  }

  override fun onCreate() {
    super.onCreate()
    ensureNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      ServiceCompat.startForeground(
        this,
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    handler.removeCallbacks(monitorTick)
    handler.postDelayed(monitorTick, MONITOR_INTERVAL_MS)
    return START_STICKY
  }

  override fun onDestroy() {
    handler.removeCallbacks(monitorTick)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun checkActiveForegroundApp() {
    val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
    if (pm != null && !pm.isInteractive) {
      return
    }

    val config = ShieldPrefsStore.loadConfig(this) ?: return
    if (!config.hasAnyEnabledRules()) {
      stopSelf()
      return
    }

    val fgPkg = UsageTracker.queryCurrentForegroundPackage(this) ?: return
    if (fgPkg == applicationContext.packageName) {
      lastTrackedPkg = fgPkg
      return
    }

    val rule = config.findEnabledRule(fgPkg)
    if (rule == null) {
      lastTrackedPkg = fgPkg
      return
    }

    val now = System.currentTimeMillis()
    val expiry = ShieldPrefsStore.getActiveSessionExpiry(this, fgPkg)
    if (expiry in 1..now) {
      FrictionOverlayService.notifySessionExpired(this, fgPkg)
      lastTrackedPkg = null
      return
    }

    if (fgPkg != lastTrackedPkg) {
      lastTrackedPkg = fgPkg
      val opensUsed = ShieldPrefsStore.getDailyOpensCount(this, fgPkg, now)
      val decision = ShieldRuleEvaluator.evaluateAppLaunch(
        config = config,
        rule = rule,
        dailyOpensUsed = opensUsed,
        activeSessionExpiryMs = expiry,
        nowMs = now,
      )
      if (decision != EnforcementDecision.ALLOW) {
        FrictionOverlayService.requestOverlay(this, fgPkg, decision)
      }
    }
  }

  private fun ensureNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val channel = NotificationChannel(
        CHANNEL_ID,
        "DISTILL Focus Shield",
        NotificationManager.IMPORTANCE_LOW,
      ).apply {
        description = "Keeps anti-scrolling friction and Reels blocking active."
        setShowBadge(false)
      }
      manager.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(): Notification {
    val config = ShieldPrefsStore.loadConfig(this)
    val activeCount = config?.rules?.count { it.isEnabled } ?: 0
    val contentText = if (activeCount > 0) {
      "Protecting focus across $activeCount app${if (activeCount == 1) "" else "s"}"
    } else {
      "Focus shield ready"
    }

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("DISTILL Shield")
      .setContentText(contentText)
      .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
      .setOngoing(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()
  }
}
