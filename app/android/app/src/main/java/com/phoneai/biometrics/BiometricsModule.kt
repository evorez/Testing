package com.phoneai.biometrics

import android.os.Handler
import android.os.Looper
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Biometric / device-credential unlock (V2 section 25 / EV-REQ-041.1).
 *
 * `availability` reports what this device can do (biometric enrolled,
 * device credential present). `authenticate` shows the system prompt
 * allowing either a weak biometric or the device credential, so the
 * app lock is never a dead end on a phone with a PIN.
 */
class BiometricsModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "EvorezBiometrics"

  @ReactMethod
  fun availability(promise: Promise) {
    try {
      val manager =
          BiometricManager.from(reactApplicationContext)
      val biometricOnly =
          manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)
      val either =
          manager.canAuthenticate(
              BiometricManager.Authenticators.BIOMETRIC_WEAK or
                  BiometricManager.Authenticators.DEVICE_CREDENTIAL,
          )
      val result = Arguments.createMap()
      result.putInt("biometricStatus", biometricOnly)
      result.putInt("eitherStatus", either)
      result.putBoolean(
          "hasBiometric",
          biometricOnly == BiometricManager.BIOMETRIC_SUCCESS,
      )
      result.putBoolean(
          "available",
          either == BiometricManager.BIOMETRIC_SUCCESS,
      )
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("BIOMETRICS_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun authenticate(title: String, subtitle: String, promise: Promise) {
    val activity = reactApplicationContext.currentActivity as? FragmentActivity
    if (activity == null) {
      promise.reject("BIOMETRICS_NO_ACTIVITY", "No foreground activity to show the prompt on.")
      return
    }
    val executor = ContextCompat.getMainExecutor(reactApplicationContext)
    val prompt =
        BiometricPrompt(
            activity,
            executor,
            object : BiometricPrompt.AuthenticationCallback() {
              override fun onAuthenticationSucceeded(
                  result: BiometricPrompt.AuthenticationResult,
              ) {
                promise.resolve(true)
              }

              override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                promise.reject("BIOMETRICS_${errorCode}", errString.toString())
              }
            },
        )
    val info =
        BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setSubtitle(subtitle)
            .setAllowedAuthenticators(
                BiometricManager.Authenticators.BIOMETRIC_WEAK or
                    BiometricManager.Authenticators.DEVICE_CREDENTIAL,
            )
            .build()
    Handler(Looper.getMainLooper()).post {
      try {
        prompt.authenticate(info)
      } catch (e: Exception) {
        promise.reject("BIOMETRICS_ERROR", e.message, e)
      }
    }
  }
}
