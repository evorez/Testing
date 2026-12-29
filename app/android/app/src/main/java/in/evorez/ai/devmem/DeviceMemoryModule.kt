package `in`.evorez.ai.devmem

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Exposes real device memory facts to JS.
 *
 * This matters a lot for on-device LLMs: before you let someone download a
 * 2 GB GGUF you must know how much RAM the phone actually has free, otherwise
 * Android's low-memory killer silently kills the app mid-load and the user
 * thinks the app is broken.
 *
 * Note: "expanded"/virtual RAM (zRAM, swap) is NOT reported here on purpose.
 * Swap is disk-backed and makes inference crawl, so we treat the physical
 * number as the real budget.
 */
class DeviceMemoryModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "DeviceMemory"

  @ReactMethod
  fun getInfo(promise: Promise) {
    try {
      val am =
          reactApplicationContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
      val memInfo = ActivityManager.MemoryInfo()
      am.getMemoryInfo(memInfo)

      val result = Arguments.createMap()
      result.putInt("totalRamMb", (memInfo.totalMem / (1024L * 1024L)).toInt())
      result.putInt("availableRamMb", (memInfo.availMem / (1024L * 1024L)).toInt())
      result.putInt("lowMemory", if (memInfo.lowMemory) 1 else 0)
      result.putInt("cores", Runtime.getRuntime().availableProcessors())
      result.putString("soc", readSoc())
      result.putString("apiLevel", Build.VERSION.SDK_INT.toString())
      result.putString("model", "${Build.MANUFACTURER} ${Build.MODEL}")
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("DEVICE_MEMORY_ERROR", e.message, e)
    }
  }

  /** The installed application's actual version identity for About. */
  @ReactMethod
  fun getAppInfo(promise: Promise) {
    try {
      val info = reactApplicationContext.packageManager.getPackageInfo(
          reactApplicationContext.packageName,
          0
      )
      val result = Arguments.createMap()
      result.putString("versionName", info.versionName)
      result.putInt("versionCode", info.versionCode)
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("APP_INFO_ERROR", e.message, e)
    }
  }

  /** Best-effort chipset name, e.g. "SM8750" or "Tensor G3". */
  private fun readSoc(): String {
    val sb = StringBuilder()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      for (soc in Build.SOC_MANUFACTURER) {
        sb.append(soc)
      }
    }
    if (sb.isEmpty()) {
      sb.append(Build.HARDWARE)
    }
    return sb.toString()
  }
}
