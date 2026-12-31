package `in`.evorez.ai

import android.app.Instrumentation
import android.content.Intent
import android.os.Environment
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import com.facebook.react.bridge.ReactContext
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

  protected fun click(label: String) {
    val target =
        device.wait(Until.findObject(By.desc(label)), 5_000)
            ?: device.wait(Until.findObject(By.text(label)), 1_000)
            ?: throw AssertionError("Missing clickable label or text: $label")
    // React Native can expose the label on a Pressable while UiAutomator
    // returns its child Text node. Click the nearest clickable ancestor so
    // the gesture reaches the control that owns onPress.
    var current: UiObject2? = target
    var clickable: UiObject2? = null
    while (current != null) {
      val candidate = current
      if (candidate.isClickable()) {
        clickable = candidate
        break
      }
      current = candidate.parent
    }
    (clickable ?: target).click()
    // A click is a gesture, not a navigation commit. Wait for the accessibility
    // tree to settle before the next lookup can mistake the old screen for the
    // destination.
    device.waitForIdle()
  }

  protected fun setField(label: String, value: String) {
    val field = awaitDescription(label, 5_000)
    field.click()
    device.waitForIdle()
    field.setText(value)
    if (field.text != value) throw AssertionError("Could not enter text in: $label")
    device.waitForIdle()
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
    awaitDescription("Open menu")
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
    click("Save provider")
    // Provider saving encrypts the key asynchronously before returning to
    // the provider list; allow that write to settle before navigating away.
    Thread.sleep(2_000)

    // Save returns to the provider-list overlay. Confirm that screen first,
    // then consume the cloud overlay and Settings to return to chat.
    awaitText("API providers")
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
