package `in`.evorez.ai

import android.app.Instrumentation
import android.content.Intent
import android.os.Environment
import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import androidx.test.uiautomator.Until
import com.facebook.react.bridge.ReactContext
import `in`.evorez.ai.secure.EvorezSecureStorageModule
import java.io.File
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.fail
import org.junit.Before
import org.junit.FixMethodOrder
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.MethodSorters

/**
 * Device-only smoke coverage. These tests run on the emulator, not in Jest.
 * The cloud provider points at a loopback port and is only used to exercise
 * local persistence; no external API key or external request is required.
 */
@FixMethodOrder(MethodSorters.NAME_ASCENDING)
@RunWith(AndroidJUnit4::class)
class EvorezDeviceSmokeTest {
  private lateinit var instrumentation: Instrumentation
  private lateinit var device: UiDevice

  @Before
  fun setUp() {
    instrumentation = InstrumentationRegistry.getInstrumentation()
    device = UiDevice.getInstance(instrumentation)
  }

  @After
  fun captureFinalScreen() {
    runCatching { screenshot("zz-final") }
  }

  @Test
  fun a_coldLaunchNavigationModelSwitchAndChatPersistence() {
    val packageName = instrumentation.targetContext.packageName
    device.executeShellCommand("pm clear $packageName")
    launchApp()
    awaitDescription("Open menu")
    screenshot("01-cold-launch")

    // Navigate through the real drawer and Settings index.
    click("Open menu")
    click("Settings")
    awaitDescription("Search settings")
    screenshot("02-settings")
    setField("Search settings", "API providers")
    Thread.sleep(300)
    click("API providers")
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
    click("Open menu")
    click("Choose model")
    click("Cloud models")
    awaitDescription("emulator-test-model").click()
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
    // writes finish. Let those writes reach AsyncStorage before force-stop.
    Thread.sleep(2_000)

    // Force-stop the app process and cold-relaunch it. The restored transcript
    // proves AsyncStorage persistence rather than an in-memory-only assertion.
    device.executeShellCommand("am force-stop $packageName")
    Thread.sleep(1_500)
    device.executeShellCommand("am start -n $packageName/.MainActivity")
    awaitDescription("Conversation: Persistence probe", 30_000)
    screenshot("06-chat-after-cold-relaunch")
  }

  @Test
  fun b_keystoreRoundTripAndTamperRejection() {
    launchApp()
    val app = instrumentation.targetContext.applicationContext as MainApplication
    val context = awaitReactContext(app)
    val module =
        context.getNativeModule(EvorezSecureStorageModule::class.java)
            ?: throw AssertionError("EvorezSecureStorage native module is not registered")

    val plaintext = "device-keystore-probe"
    val first = module.encryptValue(plaintext)
    assertNotEquals(plaintext, first)
    assertEquals(plaintext, module.decryptValue(first))
    val second = module.encryptValue(plaintext)
    assertNotEquals("AES-GCM must use a fresh IV", first, second)

    val bytes = Base64.decode(first, Base64.NO_WRAP)
    bytes[bytes.lastIndex] = (bytes[bytes.lastIndex].toInt() xor 1).toByte()
    val tampered = Base64.encodeToString(bytes, Base64.NO_WRAP)
    try {
      module.decryptValue(tampered)
      fail("A tampered ciphertext must not decrypt")
    } catch (_: Exception) {
      // Expected: Android Keystore AES-GCM authentication rejects the change.
    }
  }

  private fun launchApp() {
    val intent =
        Intent(instrumentation.targetContext, MainActivity::class.java).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        }
    instrumentation.startActivitySync(intent)
  }

  private fun awaitReactContext(app: MainApplication): ReactContext {
    val deadline = System.currentTimeMillis() + 30_000
    while (System.currentTimeMillis() < deadline) {
      app.reactHost.currentReactContext?.let { return it }
      Thread.sleep(250)
    }
    throw AssertionError("React context did not become ready")
  }

  private fun awaitDescription(label: String, timeoutMs: Long = 20_000): UiObject2 {
    val result = device.wait(Until.findObject(By.desc(label)), timeoutMs)
    if (result == null) throw AssertionError("Missing accessibility label: $label")
    return result
  }

  private fun awaitText(text: String, timeoutMs: Long = 20_000): UiObject2 {
    val result = device.wait(Until.findObject(By.text(text)), timeoutMs)
    if (result == null) throw AssertionError("Missing rendered text: $text")
    return result
  }

  private fun click(label: String) {
    val description = device.wait(Until.findObject(By.desc(label)), 3_000)
    if (description != null) {
      description.click()
      return
    }
    val text = device.wait(Until.findObject(By.text(label)), 3_000)
    if (text != null) {
      text.click()
      return
    }
    throw AssertionError("Missing clickable label or text: $label")
  }

  private fun setField(label: String, value: String) {
    val field = awaitDescription(label, 5_000)
    field.click()
    field.setText(value)
    if (field.text != value) throw AssertionError("Could not enter text in: $label")
  }

  private fun screenshot(name: String) {
    val pictures =
        instrumentation.targetContext.getExternalFilesDir(Environment.DIRECTORY_PICTURES)
            ?: instrumentation.targetContext.filesDir
    val directory = File(pictures, "evorez-smoke")
    directory.mkdirs()
    // UiAutomator 2.3 writes to a shell-accessible destination and returns
    // a boolean; it does not return a File as newer examples suggest.
    val source = File("/data/local/tmp", "evorez-$name-${System.nanoTime()}.png")
    try {
      if (!device.takeScreenshot(source)) {
        throw AssertionError("Could not capture screenshot: $name")
      }
      source.copyTo(File(directory, "$name.png"), overwrite = true)
    } finally {
      source.delete()
    }
  }
}
