package expo.modules.bloomblocking

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView

/** Full-screen Bloom nocturnal Focus overlay with Open Bloom and 1–15 minute break controls. */
internal class BloomBlockedOverlay(private val service: AccessibilityService) {
  private val windowManager = service.getSystemService(Context.WINDOW_SERVICE) as WindowManager
  private var rootView: View? = null

  fun show(
    targetLabel: String,
    reasons: List<String>,
    canTakeBreak: Boolean,
    initialBreakMinutes: Int,
    onOpenBloom: () -> Unit,
    onTakeBreak: (Int) -> Unit,
    onGoHome: () -> Unit,
  ) {
    var selectedMinutes = BreakPolicy.clampMinutes(initialBreakMinutes)

    val root = FrameLayout(service).apply {
      setBackgroundColor(Color.argb(235, 16, 22, 43))
      isClickable = true
      isFocusable = true
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
    }

    val card = LinearLayout(service).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(24), dp(28), dp(24), dp(22))
      background = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = dp(28).toFloat()
        setColor(Color.rgb(24, 33, 58))
        setStroke(dp(1), Color.rgb(52, 65, 95))
      }
      elevation = dp(12).toFloat()
    }

    card.addView(createShieldBadge(), LinearLayout.LayoutParams(dp(64), dp(64)).apply {
      bottomMargin = dp(16)
    })

    card.addView(text("BLOOM  ·  FOCUS", 12f, Color.rgb(141, 179, 255), true).apply {
      letterSpacing = 0.12f
      setPadding(0, 0, 0, dp(8))
    }, matchWidth())

    val displayTarget = targetLabel.trim().ifBlank { "This app" }
    card.addView(text("$displayTarget is paused", 24f, Color.rgb(244, 246, 255), true).apply {
      setPadding(0, 0, 0, dp(10))
    }, matchWidth())

    val activeRules = reasons.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
    val subtitle = if (activeRules.isEmpty()) {
      "Stay with what matters right now, or return to Bloom to manage your session."
    } else {
      "Active rules: ${activeRules.joinToString(", ")}. Return to Bloom to use earned screen time or adjust Focus."
    }
    card.addView(text(subtitle, 15f, Color.rgb(192, 200, 224), false).apply {
      setLineSpacing(dp(4).toFloat(), 1.0f)
      setPadding(0, 0, 0, dp(22))
    }, matchWidth())

    card.addView(pillButton("Open Bloom", Color.rgb(36, 123, 255), Color.WHITE, null) {
      onOpenBloom()
    }, matchWidth().apply { bottomMargin = dp(10) })

    if (canTakeBreak) {
      val breakContainer = LinearLayout(service).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(14), dp(14), dp(14), dp(14))
        background = GradientDrawable().apply {
          shape = GradientDrawable.RECTANGLE
          cornerRadius = dp(18).toFloat()
          setColor(Color.rgb(34, 44, 73))
          setStroke(dp(1), Color.rgb(52, 65, 95))
        }
      }

      val stepperRow = LinearLayout(service).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding(0, 0, 0, dp(12))
      }

      val durationLabel = text("", 15f, Color.rgb(244, 246, 255), true)
      val breakButton = pillButton("", Color.rgb(24, 33, 58), Color.rgb(141, 179, 255), Color.rgb(52, 65, 95)) {
        onTakeBreak(selectedMinutes)
      }
      val minusButton = stepperButton("−")
      val plusButton = stepperButton("+")

      fun refreshBreakControls() {
        durationLabel.text = "$selectedMinutes min break"
        breakButton.text = if (selectedMinutes == 1) "Take a 1-minute break" else "Take a $selectedMinutes-minute break"
        minusButton.isEnabled = selectedMinutes > BreakPolicy.MIN_MINUTES
        minusButton.alpha = if (minusButton.isEnabled) 1.0f else 0.4f
        plusButton.isEnabled = selectedMinutes < BreakPolicy.MAX_MINUTES
        plusButton.alpha = if (plusButton.isEnabled) 1.0f else 0.4f
      }

      minusButton.setOnClickListener {
        if (selectedMinutes > BreakPolicy.MIN_MINUTES) {
          selectedMinutes -= 1
          refreshBreakControls()
        }
      }
      plusButton.setOnClickListener {
        if (selectedMinutes < BreakPolicy.MAX_MINUTES) {
          selectedMinutes += 1
          refreshBreakControls()
        }
      }
      refreshBreakControls()

      stepperRow.addView(minusButton, LinearLayout.LayoutParams(dp(40), dp(40)))
      stepperRow.addView(durationLabel, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
      stepperRow.addView(plusButton, LinearLayout.LayoutParams(dp(40), dp(40)))

      breakContainer.addView(stepperRow, matchWidth())
      breakContainer.addView(breakButton, matchWidth())
      card.addView(breakContainer, matchWidth().apply { bottomMargin = dp(10) })
    }

    card.addView(Button(service).apply {
      text = "Go to home screen"
      isAllCaps = false
      setTextColor(Color.rgb(157, 169, 200))
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
      typeface = Typeface.create(typeface, Typeface.BOLD)
      background = null
      minHeight = dp(44)
      setOnClickListener { onGoHome() }
    }, matchWidth())

    val cardParams = FrameLayout.LayoutParams(
      FrameLayout.LayoutParams.MATCH_PARENT,
      FrameLayout.LayoutParams.WRAP_CONTENT,
      Gravity.CENTER,
    ).apply {
      val margin = dp(20)
      setMargins(margin, margin, margin, margin)
    }
    root.addView(card, cardParams)

    val window = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      title = "Bloom blocked app notice"
    }

    windowManager.addView(root, window)
    rootView = root
  }

  fun dismiss() {
    val view = rootView ?: return
    rootView = null
    runCatching { windowManager.removeViewImmediate(view) }
  }

  private fun createShieldBadge(): View {
    return object : View(service) {
      private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(34, 44, 73)
        style = Paint.Style.FILL
      }
      private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(52, 65, 95)
        style = Paint.Style.STROKE
        strokeWidth = dp(1).toFloat()
      }
      private val shieldPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(36, 123, 255)
        style = Paint.Style.FILL
      }
      private val highlightPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.rgb(141, 179, 255)
        style = Paint.Style.FILL
      }

      override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        val radius = w * 0.28f
        canvas.drawRoundRect(1f, 1f, w - 1f, h - 1f, radius, radius, bgPaint)
        canvas.drawRoundRect(1f, 1f, w - 1f, h - 1f, radius, radius, strokePaint)

        val cx = w / 2f
        val top = h * 0.22f
        val midY = h * 0.52f
        val bottom = h * 0.79f
        val halfW = w * 0.23f

        val fullShield = Path().apply {
          moveTo(cx, top)
          lineTo(cx + halfW, top + h * 0.08f)
          lineTo(cx + halfW, midY)
          quadTo(cx + halfW * 0.85f, h * 0.70f, cx, bottom)
          quadTo(cx - halfW * 0.85f, h * 0.70f, cx - halfW, midY)
          lineTo(cx - halfW, top + h * 0.08f)
          close()
        }
        canvas.drawPath(fullShield, shieldPaint)

        val rightHalf = Path().apply {
          moveTo(cx, top)
          lineTo(cx + halfW, top + h * 0.08f)
          lineTo(cx + halfW, midY)
          quadTo(cx + halfW * 0.85f, h * 0.70f, cx, bottom)
          close()
        }
        canvas.drawPath(rightHalf, highlightPaint)
      }
    }
  }

  private fun pillButton(
    label: String,
    bgColor: Int,
    textColor: Int,
    strokeColor: Int?,
    onClick: () -> Unit,
  ) = Button(service).apply {
    text = label
    isAllCaps = false
    setTextColor(textColor)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
    typeface = Typeface.create(typeface, Typeface.BOLD)
    minHeight = dp(48)
    setPadding(dp(18), dp(12), dp(18), dp(12))
    background = GradientDrawable().apply {
      shape = GradientDrawable.RECTANGLE
      cornerRadius = dp(999).toFloat()
      setColor(bgColor)
      if (strokeColor != null) setStroke(dp(1), strokeColor)
    }
    setOnClickListener { onClick() }
  }

  private fun stepperButton(symbol: String) = Button(service).apply {
    text = symbol
    isAllCaps = false
    setTextColor(Color.rgb(244, 246, 255))
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
    typeface = Typeface.create(typeface, Typeface.BOLD)
    setPadding(0, 0, 0, 0)
    background = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(Color.rgb(24, 33, 58))
      setStroke(dp(1), Color.rgb(83, 97, 129))
    }
  }

  private fun text(value: String, size: Float, color: Int, bold: Boolean) = TextView(service).apply {
    text = value
    setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
    setTextColor(color)
    gravity = Gravity.CENTER
    if (bold) typeface = Typeface.create(typeface, Typeface.BOLD)
  }

  private fun matchWidth() = LinearLayout.LayoutParams(
    LinearLayout.LayoutParams.MATCH_PARENT,
    LinearLayout.LayoutParams.WRAP_CONTENT,
  )

  private fun dp(value: Int): Int = (value * service.resources.displayMetrics.density).toInt()
}
