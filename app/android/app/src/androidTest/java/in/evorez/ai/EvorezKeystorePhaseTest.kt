package `in`.evorez.ai

import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import `in`.evorez.ai.secure.EvorezSecureStorageModule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith

/** Phase 3: preserve the native Keystore round-trip and tamper checks. */
@RunWith(AndroidJUnit4::class)
class EvorezKeystorePhaseTest : EvorezDeviceSmokeBase() {
  @Test
  fun c_keystoreRoundTripAndTamperRejection() {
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
}
