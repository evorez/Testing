package com.phoneai.vault

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Credential vault (V2 section 11 / EV-REQ-027).
 *
 * Cloud API keys are encrypted with an AES-256-GCM key held in the
 * Android Keystore — the key material never leaves the device's
 * keystore, and ciphertext is all that ever touches AsyncStorage.
 * Format: Base64( IV(12) || ciphertext+tag ).
 *
 * If the Keystore is unavailable, calls reject honestly; JS falls
 * back to its previous behaviour rather than pretending keys are
 * protected.
 */
class VaultModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "EvorezVault"

  private val keyAlias = "evorez_vault_v1"
  private val gcmTagBits = 128
  private val ivBytes = 12

  @ReactMethod
  fun isAvailable(promise: Promise) {
    try {
      getOrCreateKey()
      val result = Arguments.createMap()
      result.putBoolean("available", true)
      promise.resolve(result)
    } catch (e: Exception) {
      val result = Arguments.createMap()
      result.putBoolean("available", false)
      result.putString("error", e.message ?: "keystore unavailable")
      promise.resolve(result)
    }
  }

  @ReactMethod
  fun encrypt(plaintext: String, promise: Promise) {
    try {
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
      val iv = cipher.iv
      val ct = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
      val combined = ByteArray(iv.size + ct.size)
      System.arraycopy(iv, 0, combined, 0, iv.size)
      System.arraycopy(ct, 0, combined, iv.size, ct.size)
      promise.resolve(Base64.encodeToString(combined, Base64.NO_WRAP))
    } catch (e: Exception) {
      promise.reject("VAULT_ENCRYPT_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun decrypt(encoded: String, promise: Promise) {
    try {
      val combined = Base64.decode(encoded, Base64.NO_WRAP)
      if (combined.size <= ivBytes) {
        promise.reject("VAULT_DECRYPT_ERROR", "ciphertext too short")
        return
      }
      val iv = combined.copyOfRange(0, ivBytes)
      val ct = combined.copyOfRange(ivBytes, combined.size)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(
          Cipher.DECRYPT_MODE,
          getOrCreateKey(),
          GCMParameterSpec(gcmTagBits, iv),
      )
      val plain = cipher.doFinal(ct)
      promise.resolve(String(plain, Charsets.UTF_8))
    } catch (e: Exception) {
      promise.reject("VAULT_DECRYPT_ERROR", e.message, e)
    }
  }

  private fun getOrCreateKey(): SecretKey {
    val keyStore = KeyStore.getInstance("AndroidKeyStore")
    keyStore.load(null)
    val existing = keyStore.getEntry(keyAlias, null)
    if (existing is KeyStore.SecretKeyEntry) {
      return existing.secretKey
    }
    val generator =
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    val spec =
        KeyGenParameterSpec.Builder(
                keyAlias,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
    generator.init(spec)
    return generator.generateKey()
  }
}
