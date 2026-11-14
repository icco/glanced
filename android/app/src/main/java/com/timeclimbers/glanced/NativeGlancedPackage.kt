package com.timeclimbers.glanced

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class NativeGlancedPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      if (name == NativeGlancedSpec.NAME) NativeGlancedModule(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
        NativeGlancedSpec.NAME to
            ReactModuleInfo(
                NativeGlancedSpec.NAME,
                NativeGlancedModule::class.java.name,
                false,
                false,
                false,
                true,
            ),
    )
  }
}
