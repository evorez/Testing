package com.phoneai.ocr

import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

/**
 * On-device OCR (V2 section 20 / EV-REQ-036.6), deliberately
 * separate from multimodal vision: this reads printed text from an
 * image with ML Kit's bundled Latin model and returns the plain
 * text. It does not describe the image, and it works offline.
 */
class OcrModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "EvorezOcr"

  @ReactMethod
  fun recognize(path: String, promise: Promise) {
    try {
      val image = InputImage.fromFilePath(reactApplicationContext, Uri.parse(path))
      val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      recognizer
          .process(image)
          .addOnSuccessListener { visionText ->
            promise.resolve(visionText.text)
            recognizer.close()
          }
          .addOnFailureListener { e ->
            recognizer.close()
            promise.reject("OCR_ERROR", e.message ?: "OCR failed", e)
          }
    } catch (e: Exception) {
      promise.reject("OCR_ERROR", e.message, e)
    }
  }
}
