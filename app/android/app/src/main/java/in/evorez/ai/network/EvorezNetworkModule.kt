package `in`.evorez.ai.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Read-only connectivity information used by the download policy. */
class EvorezNetworkModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "EvorezNetwork"

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun connectionType(): String {
    val manager =
        reactApplicationContext.getSystemService(Context.CONNECTIVITY_SERVICE)
            as? ConnectivityManager ?: return "unknown"
    val network = manager.activeNetwork ?: return "unknown"
    val capabilities = manager.getNetworkCapabilities(network) ?: return "unknown"
    return when {
      capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
      capabilities.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "mobile"
      else -> "other"
    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun isMetered(): Boolean {
    val manager =
        reactApplicationContext.getSystemService(Context.CONNECTIVITY_SERVICE)
            as? ConnectivityManager ?: return false
    val network = manager.activeNetwork ?: return false
    return manager.isActiveNetworkMetered
  }
}
