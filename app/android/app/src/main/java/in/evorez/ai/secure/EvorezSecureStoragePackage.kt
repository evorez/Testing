package `in`.evorez.ai.secure

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/** Registers the Keystore bridge for both legacy and bridgeless React hosts. */
class EvorezSecureStoragePackage : BaseReactPackage() {
  override fun getModule(
      name: String,
      reactContext: ReactApplicationContext,
  ): NativeModule? =
      if (name == MODULE_NAME) EvorezSecureStorageModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
      ReactModuleInfoProvider {
        mapOf(
            MODULE_NAME to
                ReactModuleInfo(
                    MODULE_NAME,
                    EvorezSecureStorageModule::class.java.name,
                    false,
                    false,
                    false,
                    false,
                )
        )
      }

  private companion object {
    const val MODULE_NAME = "EvorezSecureStorage"
  }
}
