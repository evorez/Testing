package `in`.evorez.ai

import android.app.Instrumentation
import android.content.Intent
import android.graphics.Rect
import android.os.Environment
import android.view.KeyEvent
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import com.facebook.react.bridge.ReactContext
import `in`.evorez.ai.secure.EvorezSecureStorageModule
import java.io.File
import org.junit.After
import org.junit.Before
import org.junit.FixMethodOrder
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.MethodSorters

/**
 * Shared device-only smoke helpers. The CI host clears data before the first
 * class and force-stops the app between classes; instrumentation never does
 * either operation to its own target process.
 */
abstract class EvorezDeviceSmokeBase {
  protected lateinit var instrumentation: Instrumentation
  protected lateinit var device: UiDevice
  protected var secureProbeDetail: String = "not run"

  @Before
  fun setUp() {
    instrumentation = InstrumentationRegistry.getInstrumentation()
    device = UiDevice.getInstance(instrumentation)
  }

  @After
  fun captureFinalScreen() {
    // Keep a hierarchy beside the required screenshot. This is diagnostic
    // only: a hierarchy failure must not hide the screenshot assertion.
    dumpHierarchy("zz-final")
    screenshot("zz-final")
  }

  private fun dumpHierarchy(name: String) {
    val pictures =
        instrumentation.targetContext.getExternalFilesDir(Environment.DIRECTORY_PICTURES)
            ?: return
    val directory = File(pictures, "evorez-smoke")
    if (!directory.isDirectory && !directory.mkdirs()) return
    try {
      device.dumpWindowHierarchy(File(directory, "$name.xml"))
    } catch (error: Exception) {
      System.err.println("Could not dump UI hierarchy $name: ${error.message}")
    }
  }

  protected fun launchApp() {
    val intent =
        Intent(instrumentation.targetContext, MainActivity::class.java).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        }
    instrumentation.startActivitySync(intent)
  }

  protected fun awaitReactContext(app: MainApplication): ReactContext {
    val deadline = System.currentTimeMillis() + 30_000
    while (System.currentTimeMillis() < deadline) {
      app.reactHost.currentReactContext?.let { return it }
      Thread.sleep(250)
    }
    throw AssertionError("React context did not become ready")
  }

  protected fun awaitDescription(label: String, timeoutMs: Long = 20_000): UiObject2 {
    val result = device.wait(Until.findObject(By.desc(label)), timeoutMs)
    if (result == null) throw AssertionError("Missing accessibility label: $label")
    return result
  }

  protected fun awaitText(text: String, timeoutMs: Long = 20_000): UiObject2 {
    val result = device.wait(Until.findObject(By.text(text)), timeoutMs)
    if (result == null) throw AssertionError("Missing rendered text: $text")
    return result
  }

  private fun findLabel(label: String): UiObject2? =
      device.findObject(By.desc(label).clickable(true))
          ?: device.findObject(By.text(label).clickable(true))
          ?: device.findObject(By.desc(label))
          ?: device.findObject(By.text(label))

  private fun freshLabel(label: String): UiObject2? =
      try {
        findLabel(label)
      } catch (error: StaleObjectException) {
        null
      }

  private fun findMissingField(label: String): UiObject2? {
    val deadline = System.currentTimeMillis() + 10_000
    var direction = Direction.DOWN
    var directionAttempts = 0
    while (System.currentTimeMillis() < deadline) {
      freshLabel(label)?.let { return it }
      try {
        val anchoredField =
            device.findObjects(By.clazz("android.widget.EditText"))
                .firstOrNull {
                  !it.visibleBounds.isEmpty() &&
                      it.accessibilityNodeInfo.isVisibleToUser()
                }
        val scrollable =
            anchoredField?.let { scrollableAncestor(it) }
                ?: device.findObjects(By.scrollable(true))
                    .firstOrNull {
                      !it.visibleBounds.isEmpty() &&
                          it.accessibilityNodeInfo.isVisibleToUser()
                    }
        if (scrollable == null) {
          Thread.sleep(100)
          continue
        }
        // React Native can replace the accessibility tree after the previous
        // field edit. Capture the container bounds before scrolling so a stale
        // node does not prevent the touch fallback from making progress.
        val bounds = scrollable.visibleBounds
        val className = scrollable.className
        val scrolled = scrollable.scroll(direction, 0.35f)
        val swipeFallback = !scrolled
        if (swipeFallback) {
          swipe(bounds, direction)
          directionAttempts++
        } else {
          directionAttempts = 0
        }
        println(
            "Android click reveal missing label=$label direction=$direction " +
                "class=$className visibleBounds=$bounds " +
                "scrolled=$scrolled swipeFallback=$swipeFallback")
        device.waitForIdle()
        if (directionAttempts >= 8) {
          if (direction == Direction.DOWN) {
            // The field may be above the current position. Search back up after
            // a full downward pass through the container.
            direction = Direction.UP
            directionAttempts = 0
          } else {
            return freshLabel(label)
          }
        }
      } catch (error: StaleObjectException) {
        // Re-query on the next iteration rather than reusing a node from the
        // previous React render.
        println("Android click reveal missing label=$label stale=true")
        device.waitForIdle()
        Thread.sleep(100)
      }
    }
    return freshLabel(label)
  }

  private fun nearestClickable(target: UiObject2): UiObject2 {
    var current: UiObject2? = target
    while (current != null) {
      val candidate = current
      if (candidate.isClickable()) return candidate
      current = candidate.parent
    }
    return target
  }

  private fun scrollableAncestor(target: UiObject2): UiObject2? {
    var current = target.parent
    while (current != null) {
      val candidate = current
      if (candidate.isScrollable()) return candidate
      current = candidate.parent
    }
    return null
  }

  private fun swipe(bounds: Rect, direction: Direction) {
    if (bounds.isEmpty()) return
    val inset = minOf(40, bounds.height() / 4)
    val x = bounds.centerX()
    val startY =
        if (direction == Direction.DOWN) bounds.bottom - inset else bounds.top + inset
    val endY =
        if (direction == Direction.DOWN) bounds.top + inset else bounds.bottom - inset
    println(
        "Android click reveal swipe bounds=$bounds direction=$direction " +
            "start=($x,$startY) end=($x,$endY)")
    device.swipe(x, startY, x, endY, 20)
  }

  private fun reveal(label: String, initial: UiObject2): UiObject2 {
    var target = initial
    for (attempt in 0 until 8) {
      try {
        if (!target.visibleBounds.isEmpty()) return target
        val scrollable = scrollableAncestor(target) ?: return target
        val bounds = Rect()
        target.accessibilityNodeInfo.getBoundsInScreen(bounds)
        val direction =
            if (bounds.centerY() > device.displayHeight) Direction.DOWN else Direction.UP
        val containerBounds = scrollable.visibleBounds
        val className = scrollable.className
        val scrolled = scrollable.scroll(direction, 0.5f)
        val swipeFallback = !scrolled
        if (swipeFallback) swipe(containerBounds, direction)
        println(
            "Android click reveal label=$label direction=$direction " +
                "class=$className visibleBounds=$containerBounds " +
                "fullBounds=$bounds scrolled=$scrolled swipeFallback=$swipeFallback")
        device.waitForIdle()
        target = nearestClickable(freshLabel(label) ?: target)
      } catch (error: StaleObjectException) {
        println("Android click reveal label=$label stale=true")
        device.waitForIdle()
        freshLabel(label)?.let { target = it }
        Thread.sleep(100)
      }
    }
    val fresh = freshLabel(label)
    if (fresh != null) return fresh
    throw AssertionError("Could not re-query label after reveal: $label")
  }

  protected fun click(label: String) {
    var target =
        device.wait(Until.findObject(By.desc(label).clickable(true)), 5_000)
            ?: device.wait(Until.findObject(By.text(label).clickable(true)), 1_000)
            ?: device.wait(Until.findObject(By.desc(label)), 1_000)
            ?: device.wait(Until.findObject(By.text(label)), 1_000)
            ?: throw AssertionError("Missing clickable label or text: $label")
    // Prefer the native control that owns onPress. A React Native Text node
    // can carry the same label while its Pressable ancestor is the Button.
    device.waitForIdle()
    target = nearestClickable(findLabel(label) ?: target)
    target = reveal(label, target)
    target = nearestClickable(target)
    if (target.visibleBounds.isEmpty()) {
      throw AssertionError("Could not bring label into view: $label")
    }
    println(
        "Android click label=$label class=${target.className} " +
            "visibleBounds=${target.visibleBounds}")
    target.click()
    // A click is a gesture, not a navigation commit. Wait for the accessibility
    // tree to settle before the next lookup can mistake the old screen for the
    // destination.
    device.waitForIdle()
  }

  protected fun probeSecureStorage() {
    try {
      val app = instrumentation.targetContext.applicationContext as MainApplication
      val context = awaitReactContext(app)
      val classModule =
          context.getNativeModule(EvorezSecureStorageModule::class.java)
      val nameModule =
          context.getNativeModule("EvorezSecureStorage") as?
              EvorezSecureStorageModule
      val module = classModule ?: nameModule
      secureProbeDetail =
          "classLookup=${classModule != null}, nameLookup=${nameModule != null}, " +
              "module=${module != null}"
      if (module == null) return
      val encoded = module.encryptValue("device-probe")
      val roundTrip = module.decryptValue(encoded) == "device-probe"
      secureProbeDetail += ", roundTrip=$roundTrip"
      println("Android field secure probe $secureProbeDetail")
    } catch (error: Throwable) {
      secureProbeDetail =
          "error=${error.javaClass.simpleName}: ${error.message}"
      println("Android field secure probe $secureProbeDetail")
    }
  }

  private fun dismissKeyboardIfVisible() {
    try {
      val inputMethod = device.executeShellCommand("dumpsys input_method")
      val visible = Regex("mInputShown\\s*=\\s*true").containsMatchIn(inputMethod)
      println("Android field keyboard visible=$visible")
      if (visible) {
        // BACK is consumed by the IME while it is visible; it does not navigate
        // away from the provider form. Wait for the resulting layout update.
        device.pressKeyCode(KeyEvent.KEYCODE_BACK)
        device.waitForIdle()
      }
    } catch (error: Exception) {
      println("Android field keyboard inspection failed: ${error.message}")
    }
  }

  protected fun setField(label: String, value: String) {
    val initial =
        device.wait(Until.findObject(By.desc(label)), 1_000)
            ?: findMissingField(label)
            ?: throw AssertionError("Missing accessibility label: $label")
    var field = reveal(label, initial)
    if (field.visibleBounds.isEmpty()) {
      val missing = findMissingField(label)
      if (missing != null) field = reveal(label, missing)
    }
    if (field.visibleBounds.isEmpty()) {
      throw AssertionError("Could not bring field into view: $label")
    }
    field.click()
    device.waitForIdle()
    field.setText(value)
    device.waitForIdle()
    // The IME can resize or obscure the form as soon as text is entered.
    // Hide it before re-querying an off-screen field for readback.
    dismissKeyboardIfVisible()
    println("Android field edit label=$label")

    // Android masks password text in accessibility nodes. Re-query the node
    // after the edit so a React re-render cannot leave a stale readback.
    val updated =
        device.wait(Until.findObject(By.desc(label)), 5_000)
            ?: findMissingField(label)
            ?: throw AssertionError(
                "Could not enter text in: $label (field unavailable after edit)")
    val actual = updated.text
    val password = updated.accessibilityNodeInfo.isPassword()
    val actualLength = actual?.length ?: -1
    val focused = updated.isFocused()
    println(
        "Android field label=$label password=$password " +
            "textLength=$actualLength expectedLength=${value.length} focused=$focused")
    val valid =
        if (password) {
          actual == value ||
              (actual != null &&
                  actual.length == value.length &&
                  actual.all { it == '•' || it == '*' || it == '●' || it == '▪' })
        } else {
          actual == value
        }
    if (!valid) {
      throw AssertionError(
          "Could not enter text in: $label " +
              "(password=$password actualLength=$actualLength " +
              "expectedLength=${value.length} focused=$focused)")
    }
  }

  protected fun screenshot(name: String) {
    val pictures =
        instrumentation.targetContext.getExternalFilesDir(Environment.DIRECTORY_PICTURES)
            ?: throw AssertionError("External pictures directory is unavailable")
    val directory = File(pictures, "evorez-smoke")
    if (!directory.isDirectory && !directory.mkdirs()) {
      throw AssertionError("Could not create screenshot directory: $directory")
    }
    // UiDevice writes through the instrumentation process. The app-specific
    // external-files directory is writable by that process and readable by
    // adb; /data/local/tmp is shell-owned and fails with EACCES.
    val destination = File(directory, "$name.png")
    var captured = false
    try {
      for (attempt in 1..3) {
        if (device.takeScreenshot(destination)) {
          captured = true
          break
        }
        destination.delete()
        if (attempt < 3) Thread.sleep(500)
      }
      if (!captured) {
        throw AssertionError("Could not capture screenshot after 3 attempts: $name")
      }
      if (!destination.isFile || destination.length() == 0L) {
        throw AssertionError("Screenshot was not written: $name")
      }
    } finally {
      if (!captured || !destination.isFile || destination.length() == 0L) {
        destination.delete()
      }
    }
  }
}

/**
 * Phase 1: establish a clean disposable-emulator state through the real UI.
 * The host has already run pm clear before instrumentation started. The
 * final persistence probe is deliberately left running for the host to stop.
 */
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
@RunWith(AndroidJUnit4::class)
class EvorezDeviceSmokeTest : EvorezDeviceSmokeBase() {
  @Test
  fun a_coldLaunchNavigationModelSwitchAndChatPersistence() {
    launchApp()
    // The emulator can be slow to load the embedded JS bundle after pm clear.
    // Wait for the same React context used by the later phase tests, then
    // retain the accessibility assertion with a bounded cold-start timeout.
    val app = instrumentation.targetContext.applicationContext as MainApplication
    awaitReactContext(app)
    awaitDescription("Open menu", 60_000)
    screenshot("01-cold-launch")

    // Navigate through the real drawer and Settings index.
    click("Open menu")
    click("Settings")
    awaitDescription("Search settings")
    screenshot("02-settings")
    setField("Search settings", "API providers")
    awaitDescription("API providers")
    click("API providers")
    awaitText("Available providers")
    screenshot("02-provider-list")
    click("OpenAI")
    awaitDescription("OpenAI API key")
    setField("OpenAI API key", "device-test-only")
    setField("Base URL", "http://127.0.0.1:1/v1")
    setField("Model id", "emulator-test-model")
    Thread.sleep(500)
    screenshot("03-loopback-provider")
    // Probe the real Keystore bridge even if saving or navigation then fails.
    // The fixed, non-secret value is only an encryption round-trip check.
    probeSecureStorage()
    click("Save provider")

    // Save returns to the provider-list overlay only after persistence and
    // any secure-storage error handling have settled.
    awaitText("API providers")
    if (device.wait(Until.findObject(By.text("Connected")), 10_000) == null) {
      throw AssertionError(
          "Provider did not connect with its saved model ($secureProbeDetail)")
    }
    device.pressBack()
    awaitDescription("Search settings")
    device.pressBack()
    awaitDescription("Open menu")

    // Switch to the loopback cloud model through the ordinary model picker.
    // Pin persists the selection for the restore phase while also making it
    // the current chat's model for the loopback send below.
    click("Open menu")
    click("Choose model")
    click("Cloud models")
    click("Model scope: Pin")
    click("emulator-test-model")
    awaitDescription("Open menu")
    Thread.sleep(1_000)
    screenshot("04-model-selected")

    // A failed loopback connection is intentional. The user message and the
    // resulting error are persisted without contacting an external service.
    setField("Message", "Persistence probe")
    Thread.sleep(500)
    click("Send message")
    val preflight = device.wait(Until.findObject(By.descContains("Send to ")), 5_000)
    if (preflight != null) preflight.click()
    awaitDescription("Conversation: Persistence probe")
    screenshot("05-chat-before-restart")
    // The title is rendered before the asynchronous conversation/settings
    // writes finish. Let those writes reach AsyncStorage before the host
    // force-stops the process between instrumentation phases.
    Thread.sleep(2_000)
  }
}
