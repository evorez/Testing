package `in`.evorez.ai

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import `in`.evorez.ai.devmem.DeviceMemoryPackage
import `in`.evorez.ai.downloads.EvorezDownloadsPackage
import `in`.evorez.ai.network.EvorezNetworkPackage
import `in`.evorez.ai.secure.EvorezSecureStoragePackage

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
          add(DeviceMemoryPackage())
          add(EvorezDownloadsPackage())
          add(EvorezNetworkPackage())
          add(EvorezSecureStoragePackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
