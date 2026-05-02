package com.glanced;

import androidx.annotation.NonNull;
import com.facebook.fbreact.specs.NativeGlancedTasksSpec;
import com.facebook.react.BaseReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.module.model.ReactModuleInfo;
import com.facebook.react.module.model.ReactModuleInfoProvider;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

public class NativeGlancedTasksPackage extends BaseReactPackage {

  @Override
  public NativeModule getModule(@NonNull String name, @NonNull ReactApplicationContext reactContext) {
    if (NativeGlancedTasksSpec.NAME.equals(name)) {
      return new NativeGlancedTasksModule(reactContext);
    }
    return null;
  }

  @Override
  public ReactModuleInfoProvider getReactModuleInfoProvider() {
    return () -> {
      Map<String, ReactModuleInfo> map = new HashMap<>();
      map.put(
          NativeGlancedTasksSpec.NAME,
          new ReactModuleInfo(
              NativeGlancedTasksSpec.NAME,
              NativeGlancedTasksModule.class.getName(),
              false,
              false,
              false,
              true));
      return Collections.unmodifiableMap(map);
    };
  }
}
