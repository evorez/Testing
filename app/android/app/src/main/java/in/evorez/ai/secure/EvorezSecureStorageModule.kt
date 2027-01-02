package `in`.evorez.ai.secure

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import android.util.Base64

/**
 * Small Android Keystore bridge for provider credentials and private backups.
 *
 * The key never leaves Android Keystore. Values are encrypted with AES-GCM
 * and a fresh IV on every write; the returned value is safe to persist in an
 * existing settings record or an encrypted backup envelope. No credential or
 * private backup payload is logged or included in an event.
 */
@ReactModule(name = "EvorezSecureStorage")
class EvorezSecureStorageModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "EvorezSecureStorage"

  // Initialize on first use, not while React Native is registering
  // packages. A broken Keystore should reject a secret operation, not
  // prevent the rest of the application from starting.
  private val keyStore: KeyStore by lazy {
      KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun encryptValue(value: String): String {
    val iv = ByteArray(GCM_IV_BYTES)
    secureRandom.nextBytes(iv)
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(Cipher.ENCRYPT_MODE, secretKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
    val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
    return Base64.encodeToString(iv + encrypted, Base64.NO_WRAP)
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun decryptValue(encoded: String): String {
    val bytes = try {
      Base64.decode(encoded, Base64.NO_WRAP)
    } catch (error: IllegalArgumentException) {
      throw IllegalArgumentException("Invalid encrypted value")
    }
    require(bytes.size > GCM_IV_BYTES) { "Invalid encrypted value" }
    try {
      return decryptBytes(bytes, KEY_ALIAS)
    } catch (primaryError: Exception) {
      // A readable value written by the previous alias can be migrated by the
      // next settings write. Never fall back to plaintext or delete that value.
      if (keyStore.containsAlias(LEGACY_KEY_ALIAS)) {
        try {
          return decryptBytes(bytes, LEGACY_KEY_ALIAS)
        } catch (_: Exception) {
          // Preserve the primary failure below; tampering must still fail.
        }
      }
      throw primaryError
    }
  }

  private fun decryptBytes(bytes: ByteArray, alias: String): String {
    val iv = bytes.copyOfRange(0, GCM_IV_BYTES)
    val encrypted = bytes.copyOfRange(GCM_IV_BYTES, bytes.size)
    val cipher = Cipher.getInstance(CIPHER)
    cipher.init(
        Cipher.DECRYPT_MODE,
        secretKey(alias),
        GCMParameterSpec(GCM_TAG_BITS, iv),
    )
    return String(cipher.doFinal(encrypted), Charsets.UTF_8)
  }

  private fun secretKey(alias: String = KEY_ALIAS): SecretKey {
    if (!keyStore.containsAlias(alias)) {
      val generator =
          KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
      generator.init(
          KeyGenParameterSpec.Builder(
                  alias,
                  KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
              )
              .setKeySize(256)
              .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
              .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
              // This bridge supplies a fresh random IV on every operation.
              // Android otherwise rejects that caller-provided IV.
              .setRandomizedEncryptionRequired(false)
              .build()
      )
      generator.generateKey()
    }
    return keyStore.getKey(alias, null) as SecretKey
  }

  private companion object {
    // v1 keys used the default randomized-encryption policy and could not
    // use this bridge's explicit IV. Keep v1 only for readable legacy data.
    const val KEY_ALIAS = "evorez.ai.provider-secrets.v2"
    const val LEGACY_KEY_ALIAS = "evorez.ai.provider-secrets.v1"
    const val CIPHER = "AES/GCM/NoPadding"
    const val GCM_IV_BYTES = 12
    const val GCM_TAG_BITS = 128
    val secureRandom = java.security.SecureRandom()
  }
}
