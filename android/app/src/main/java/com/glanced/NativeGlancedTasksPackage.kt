package com.glanced

import com.facebook.fbreact.specs.NativeGlancedTasksSpec
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class NativeGlancedTasksPackage : BaseReactPackage() {

  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      if (name == NativeGlancedTasksSpec.NAME) {
        NativeGlancedTasksModule(reactContext)
      } else {
        null
      }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
      ReactModuleInfoProvider {
        mapOf(
            NativeGlancedTasksSpec.NAME to
                ReactModuleInfo(
                    NativeGlancedTasksSpec.NAME,
                    NativeGlancedTasksModule::class.java.name,
                    false,
                    false,
                    false,
                    true,
                ),
        )
      }
}
