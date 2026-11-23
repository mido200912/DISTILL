package expo.modules.distillshield

import android.app.Service
import android.content.Context
import android.content.Intent
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.CountDownTimer
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Full-screen pure OLED black (`#000000`) 10-second breathing friction overlay
 * & per-session budget enforcer (`SYSTEM_ALERT_WINDOW`).
 */
class FrictionOverlayService : Service() {

  companion object {
    const val ACTION_SHOW_OVERLAY = "expo.modules.distillshield.ACTION_SHOW_OVERLAY"
    const val ACTION_SHOW_STRICT_OVERLAY = "expo.modules.distillshield.ACTION_SHOW_STRICT_OVERLAY"
    const val ACTION_SESSION_EXPIRED = "expo.modules.distillshield.ACTION_SESSION_EXPIRED"
    private const val EXTRA_PACKAGE_NAME = "extra_package_name"
    private const val EXTRA_DECISION = "extra_decision"
    private const val EXTRA_REASON = "extra_reason"
    private const val FRICTION_SECONDS = 10

    fun requestStrictModeOverlay(context: Context, reason: String) {
      if (!UsageTracker.hasOverlayPermission(context)) return
      val intent = Intent(context, FrictionOverlayService::class.java).apply {
        action = ACTION_SHOW_STRICT_OVERLAY
        putExtra(EXTRA_REASON, reason)
      }
      try {
        context.startService(intent)
      } catch (_: Exception) {
      }
    }

    fun requestOverlay(
      context: Context,
      packageName: String,
      decision: EnforcementDecision,
    ) {
      if (!UsageTracker.hasOverlayPermission(context)) return
      val intent = Intent(context, FrictionOverlayService::class.java).apply {
        action = ACTION_SHOW_OVERLAY
        putExtra(EXTRA_PACKAGE_NAME, packageName)
        putExtra(EXTRA_DECISION, decision.name)
      }
      try {
        context.startService(intent)
      } catch (_: Exception) {
        // Ignore background start restrictions if system temporarily defers
      }
    }

    fun notifySessionExpired(context: Context, packageName: String) {
      val intent = Intent(context, FrictionOverlayService::class.java).apply {
        action = ACTION_SESSION_EXPIRED
        putExtra(EXTRA_PACKAGE_NAME, packageName)
      }
      try {
        context.startService(intent)
      } catch (_: Exception) {
      }
    }
  }

  private var windowManager: WindowManager? = null
  private var overlayView: View? = null
  private var countdownTimer: CountDownTimer? = null
  private val mainHandler = Handler(Looper.getMainLooper())
  private val expiryRunnables = mutableMapOf<String, Runnable>()

  override fun onCreate() {
    super.onCreate()
    windowManager = getSystemService(Context.WINDOW_SERVICE) as? WindowManager
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val action = intent?.action ?: return START_NOT_STICKY

    when (action) {
      ACTION_SHOW_STRICT_OVERLAY -> {
        showStrictModeLockOverlay()
      }
      ACTION_SHOW_OVERLAY -> {
        val pkg = intent.getStringExtra(EXTRA_PACKAGE_NAME) ?: return START_NOT_STICKY
        val decisionName = intent.getStringExtra(EXTRA_DECISION) ?: EnforcementDecision.SHOW_FRICTION.name
        val decision = try {
          EnforcementDecision.valueOf(decisionName)
        } catch (_: Exception) {
          EnforcementDecision.SHOW_FRICTION
        }
        showOverlayForPackage(pkg, decision)
      }
      ACTION_SESSION_EXPIRED -> {
        val pkg = intent.getStringExtra(EXTRA_PACKAGE_NAME) ?: return START_NOT_STICKY
        handleSessionExpiry(pkg)
      }
    }

    return START_NOT_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onDestroy() {
    safeRemoveOverlay()
    expiryRunnables.values.forEach { mainHandler.removeCallbacks(it) }
    expiryRunnables.clear()
    super.onDestroy()
  }

  private fun showStrictModeLockOverlay() {
    if (!UsageTracker.hasOverlayPermission(this)) return
    val config = ShieldPrefsStore.loadConfig(this) ?: return
    val isArabic = config.language.lowercase().startsWith("ar")
    val remainingMs = StrictModeGuard.remainingLockMs(config)
    val remainingMins = ((remainingMs + 59_999L) / 60_000L).toInt().coerceAtLeast(1)

    safeRemoveOverlay()

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.BLACK)
      setPadding(dp(28), dp(48), dp(28), dp(48))
      layoutDirection = if (isArabic) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
    }

    val badge = TextView(this).apply {
      text = "DISTILL STRICT MODE"
      setTextColor(Color.parseColor("#C41E3A"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      typeface = Typeface.DEFAULT_BOLD
      letterSpacing = 0.16f
      gravity = Gravity.CENTER
    }
    root.addView(badge)

    val title = TextView(this).apply {
      text = if (isArabic) "الوضع الصارم نشط" else "Strict Mode Protected"
      setTextColor(Color.WHITE)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(0, dp(16), 0, dp(10))
    }
    root.addView(title)

    val subtitle = TextView(this).apply {
      text = if (isArabic) {
        "لا يمكن تعطيل درع التركيز الآن. المتبقي تقريباً: $remainingMins دقيقة."
      } else {
        "Shield protections cannot be disabled right now. Remaining: ~${remainingMins}m."
      }
      setTextColor(Color.parseColor("#A1A1AA"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      gravity = Gravity.CENTER
      setPadding(0, 0, 0, dp(24))
    }
    root.addView(subtitle)

    val hasPin = config.hasPinConfigured && ShieldPrefsStore.getPinHashAndSalt(this) != null
    if (hasPin) {
      val pinError = TextView(this).apply {
        setTextColor(Color.parseColor("#EF4444"))
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        gravity = Gravity.CENTER
        setPadding(0, 0, 0, dp(8))
      }

      val pinInput = EditText(this).apply {
        hint = if (isArabic) "أدخل رمز PIN للفتح" else "Enter PIN to unlock"
        setHintTextColor(Color.parseColor("#71717A"))
        setTextColor(Color.WHITE)
        gravity = Gravity.CENTER
        inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD
        background = GradientDrawable().apply {
          setColor(Color.parseColor("#1C1C1E"))
          cornerRadius = dp(12).toFloat()
        }
        layoutParams = LinearLayout.LayoutParams(
          LinearLayout.LayoutParams.MATCH_PARENT,
          dp(50),
        ).apply { bottomMargin = dp(12) }
      }
      root.addView(pinInput)
      root.addView(pinError)

      val unlockBtn = createStyledButton(
        label = if (isArabic) "فتح برمز PIN" else "Unlock with PIN",
        bgHex = "#1C1C1E",
        textHex = "#FFFFFF",
      ) {
        val res = StrictModeGuard.verifyPinConstantTime(this, pinInput.text?.toString() ?: "")
        if (res.ok) {
          ShieldPrefsStore.clearStrictLockInConfig(this)
          safeRemoveOverlay()
        } else {
          pinInput.setText("")
          pinError.text = if (res.lockedUntilMs != null) {
            val secs = ((res.lockedUntilMs - System.currentTimeMillis()) / 1000L).coerceAtLeast(1)
            if (isArabic) "محاولات كثيرة. انتظر $secs ثانية." else "Too many attempts. Wait ${secs}s."
          } else {
            if (isArabic) "رمز PIN غير صحيح" else "Incorrect PIN"
          }
        }
      }.apply {
        (layoutParams as? LinearLayout.LayoutParams)?.bottomMargin = dp(12)
      }
      root.addView(unlockBtn)
    }

    val returnBtn = createStyledButton(
      label = if (isArabic) "العودة للتركيز" else "Return to Focus",
      bgHex = "#C41E3A",
      textHex = "#FFFFFF",
    ) {
      safeRemoveOverlay()
      navigateHome()
    }
    root.addView(returnBtn)

    val flags = if (hasPin) {
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_SECURE
    } else {
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_FULLSCREEN
    }

    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      flags,
      PixelFormat.OPAQUE,
    ).apply { gravity = Gravity.CENTER }

    try {
      windowManager?.addView(root, params)
      overlayView = root
    } catch (_: Exception) {
      overlayView = null
    }
  }

  private fun showOverlayForPackage(packageName: String, decision: EnforcementDecision) {
    if (!UsageTracker.hasOverlayPermission(this)) return
    val config = ShieldPrefsStore.loadConfig(this) ?: return
    val rule = config.findEnabledRule(packageName) ?: return
    val isArabic = config.language.lowercase().startsWith("ar")

    safeRemoveOverlay()

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.BLACK) // Pure #000000 breaks dopamine loops
      setPadding(dp(28), dp(48), dp(28), dp(48))
      layoutDirection = if (isArabic) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
    }

    val brandLabel = TextView(this).apply {
      text = "DISTILL SHIELD"
      setTextColor(Color.parseColor("#C41E3A"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      typeface = Typeface.DEFAULT_BOLD
      letterSpacing = 0.16f
      gravity = Gravity.CENTER
    }
    root.addView(brandLabel)

    val appTitle = TextView(this).apply {
      text = rule.appLabel
      setTextColor(Color.parseColor("#A1A1AA"))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
      gravity = Gravity.CENTER
      setPadding(0, dp(8), 0, dp(24))
    }
    root.addView(appTitle)

    val isHardBlock = decision != EnforcementDecision.SHOW_FRICTION

    if (isHardBlock) {
      val headline = TextView(this).apply {
        text = resolveHardBlockTitle(decision, isArabic)
        setTextColor(Color.WHITE)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
        typeface = Typeface.DEFAULT_BOLD
        gravity = Gravity.CENTER
        setPadding(0, dp(12), 0, dp(12))
      }
      root.addView(headline)

      val subtitle = TextView(this).apply {
        text = resolveHardBlockSubtitle(decision, rule, config, isArabic)
        setTextColor(Color.parseColor("#A1A1AA"))
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        gravity = Gravity.CENTER
        setPadding(0, 0, 0, dp(36))
      }
      root.addView(subtitle)

      val closeBtn = createStyledButton(
        label = if (isArabic) "العودة للتركيز" else "Return to Focus",
        bgHex = "#C41E3A",
        textHex = "#FFFFFF",
      ) {
        ShieldEventBus.emit(
          context = this,
          type = ShieldEventBus.EVENT_FRICTION_CANCELLED,
          packageName = packageName,
          durationSec = 0,
        )
        safeRemoveOverlay()
        navigateHome()
      }
      root.addView(closeBtn)
    } else {
      val prompt = TextView(this).apply {
        text = if (isArabic) "ما هي نيتك بالتحديد الآن؟" else "What is your exact intention?"
        setTextColor(Color.WHITE)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
        typeface = Typeface.DEFAULT_BOLD
        gravity = Gravity.CENTER
        setPadding(0, 0, 0, dp(28))
      }
      root.addView(prompt)

      val ringView = CountdownRingView(this).apply {
        layoutParams = LinearLayout.LayoutParams(dp(168), dp(168)).apply {
          bottomMargin = dp(32)
        }
      }
      root.addView(ringView)

      val opensUsed = ShieldPrefsStore.getDailyOpensCount(this, packageName)
      val remainingOpens = (rule.dailyOpenLimit - opensUsed).coerceAtLeast(0)
      val budgetMeta = TextView(this).apply {
        text = if (isArabic) {
          "المتبقي اليوم: $remainingOpens / ${rule.dailyOpenLimit}  ·  الجلسة: ${rule.sessionMinutesLimit} د"
        } else {
          "Opens left today: $remainingOpens / ${rule.dailyOpenLimit}  ·  Session: ${rule.sessionMinutesLimit}m"
        }
        setTextColor(Color.parseColor("#71717A"))
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        gravity = Gravity.CENTER
        setPadding(0, 0, 0, dp(24))
      }
      root.addView(budgetMeta)

      val closeBtn = createStyledButton(
        label = if (isArabic) "إغلاق التطبيق" else "Close App",
        bgHex = "#C41E3A",
        textHex = "#FFFFFF",
      ) {
        ShieldEventBus.emit(
          context = this,
          type = ShieldEventBus.EVENT_FRICTION_CANCELLED,
          packageName = packageName,
          durationSec = FRICTION_SECONDS,
        )
        safeRemoveOverlay()
        navigateHome()
      }
      root.addView(closeBtn)

      val continueBtn = createStyledButton(
        label = if (isArabic) {
          "متابعة لمدة ${rule.sessionMinutesLimit} د"
        } else {
          "Continue for ${rule.sessionMinutesLimit} min"
        },
        bgHex = "#1C1C1E",
        textHex = "#FFFFFF",
      ) {
        approveSession(packageName, rule.sessionMinutesLimit)
      }.apply {
        isEnabled = false
        alpha = 0.35f
        (layoutParams as? LinearLayout.LayoutParams)?.topMargin = dp(12)
      }
      root.addView(continueBtn)

      countdownTimer = object : CountDownTimer(FRICTION_SECONDS * 1000L, 100L) {
        override fun onTick(millisUntilFinished: Long) {
          val secs = ((millisUntilFinished + 999L) / 1000L).toInt().coerceIn(1, FRICTION_SECONDS)
          val progress = 1f - (millisUntilFinished.toFloat() / (FRICTION_SECONDS * 1000f))
          ringView.update(secs, progress)
        }

        override fun onFinish() {
          ringView.update(0, 1f)
          continueBtn.isEnabled = true
          continueBtn.alpha = 1f
        }
      }.start()
    }

    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_FULLSCREEN,
      PixelFormat.OPAQUE,
    ).apply {
      gravity = Gravity.CENTER
    }

    try {
      windowManager?.addView(root, params)
      overlayView = root
    } catch (_: Exception) {
      overlayView = null
    }
  }

  private fun approveSession(packageName: String, sessionMinutes: Int) {
    val now = System.currentTimeMillis()
    val durationMs = sessionMinutes.coerceAtLeast(1) * 60_000L
    ShieldPrefsStore.incrementDailyOpens(this, packageName, now)
    ShieldPrefsStore.setActiveSessionExpiry(this, packageName, now + durationMs)

    ShieldEventBus.emit(
      context = this,
      type = ShieldEventBus.EVENT_FRICTION_PASSED,
      packageName = packageName,
      durationSec = FRICTION_SECONDS,
      timestamp = now,
    )

    safeRemoveOverlay()

    // Schedule deterministic session-expiry enforcement
    expiryRunnables.remove(packageName)?.let { mainHandler.removeCallbacks(it) }
    val runnable = Runnable { handleSessionExpiry(packageName) }
    expiryRunnables[packageName] = runnable
    mainHandler.postDelayed(runnable, durationMs)
  }

  private fun handleSessionExpiry(packageName: String) {
    expiryRunnables.remove(packageName)
    ShieldPrefsStore.setActiveSessionExpiry(this, packageName, 0L)

    val config = ShieldPrefsStore.loadConfig(this)
    val rule = config?.findEnabledRule(packageName)
    val sessionSec = (rule?.sessionMinutesLimit ?: 7) * 60

    ShieldEventBus.emit(
      context = this,
      type = ShieldEventBus.EVENT_SESSION_EXPIRED,
      packageName = packageName,
      durationSec = sessionSec,
    )

    // Minimize app cleanly back to Home screen if user is still inside it
    val foreground = UsageTracker.queryCurrentForegroundPackage(this)
    if (foreground == null || foreground == packageName) {
      navigateHome()
    }
  }

  private fun safeRemoveOverlay() {
    countdownTimer?.cancel()
    countdownTimer = null
    val view = overlayView ?: return
    overlayView = null
    try {
      windowManager?.removeView(view)
    } catch (_: Exception) {
      // View already detached
    }
  }

  private fun navigateHome() {
    val home = Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_HOME)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK
    }
    try {
      startActivity(home)
    } catch (_: Exception) {
    }
  }

  private fun createStyledButton(
    label: String,
    bgHex: String,
    textHex: String,
    onClick: () -> Unit,
  ): Button {
    val bg = GradientDrawable().apply {
      setColor(Color.parseColor(bgHex))
      cornerRadius = dp(12).toFloat()
    }
    return Button(this).apply {
      text = label
      isAllCaps = false
      setTextColor(Color.parseColor(textHex))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      typeface = Typeface.DEFAULT_BOLD
      background = bg
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        dp(52),
      )
      setOnClickListener { onClick() }
    }
  }

  private fun resolveHardBlockTitle(decision: EnforcementDecision, isArabic: Boolean): String =
    when (decision) {
      EnforcementDecision.HARD_BLOCK_FOCUS_LOCK ->
        if (isArabic) "جلسة التركيز العميق نشطة" else "Deep Work Lock Active"
      EnforcementDecision.HARD_BLOCK_FIRST_60 ->
        if (isArabic) "درع أول 60 دقيقة مفعل" else "First-60-Minutes Shield"
      EnforcementDecision.HARD_BLOCK_OUTSIDE_WINDOW ->
        if (isArabic) "خارج نافذة التصفح المسموحة" else "Outside Allowed Window"
      EnforcementDecision.HARD_BLOCK_DAILY_LIMIT ->
        if (isArabic) "انتهى الحد اليومي لفتح التطبيق" else "Daily Open Limit Reached"
      else -> if (isArabic) "محمي بواسطة DISTILL" else "Protected by DISTILL"
    }

  private fun resolveHardBlockSubtitle(
    decision: EnforcementDecision,
    rule: NativeShieldRule,
    config: ShieldConfigSnapshot,
    isArabic: Boolean,
  ): String = when (decision) {
    EnforcementDecision.HARD_BLOCK_FIRST_60 ->
      if (isArabic) "ابدأ خطوتك الأولى في أولويتك الأساسية داخل DISTILL لفتح الدرع."
      else "Start your first step on your Daily Highlight in DISTILL to unlock."
    EnforcementDecision.HARD_BLOCK_OUTSIDE_WINDOW -> {
      val s = rule.allowedWindowStart ?: config.allowedWindowStart ?: "--:--"
      val e = rule.allowedWindowEnd ?: config.allowedWindowEnd ?: "--:--"
      if (isArabic) "نافذة التصفح المسموحة: $s – $e" else "Allowed scrolling window: $s – $e"
    }
    EnforcementDecision.HARD_BLOCK_DAILY_LIMIT ->
      if (isArabic) "استخدمت جميع المحاولات اليوم (${rule.dailyOpenLimit}/${rule.dailyOpenLimit})."
      else "You have used all ${rule.dailyOpenLimit} opens for today."
    else ->
      if (isArabic) "ابقَ في تركيزك حتى تنتهي الجلسة الحالية."
      else "Stay locked in until your current focus block finishes."
  }

  private fun dp(value: Int): Int =
    TypedValue.applyDimension(
      TypedValue.COMPLEX_UNIT_DIP,
      value.toFloat(),
      resources.displayMetrics,
    ).toInt()

  private class CountdownRingView(context: Context) : View(context) {
    private var secondsLeft: Int = FRICTION_SECONDS
    private var progress: Float = 0f

    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.parseColor("#262626")
      style = Paint.Style.STROKE
      strokeWidth = 14f
    }
    private val progressPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.parseColor("#C41E3A")
      style = Paint.Style.STROKE
      strokeWidth = 14f
      strokeCap = Paint.Cap.ROUND
    }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Color.WHITE
      textAlign = Paint.Align.CENTER
      typeface = Typeface.DEFAULT_BOLD
      textSize = 96f
    }
    private val bounds = RectF()

    fun update(seconds: Int, nextProgress: Float) {
      secondsLeft = seconds
      progress = nextProgress.coerceIn(0f, 1f)
      invalidate()
    }

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      val pad = 18f
      bounds.set(pad, pad, width - pad, height - pad)
      canvas.drawArc(bounds, 0f, 360f, false, trackPaint)
      canvas.drawArc(bounds, -90f, 360f * progress, false, progressPaint)
      val y = height / 2f - (textPaint.descent() + textPaint.ascent()) / 2f
      canvas.drawText(secondsLeft.toString(), width / 2f, y, textPaint)
    }
  }
}
