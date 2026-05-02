package com.glanced;

import com.facebook.fbreact.specs.NativeGlancedTasksSpec;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import org.json.JSONArray;

public class NativeGlancedTasksModule extends NativeGlancedTasksSpec {

  public NativeGlancedTasksModule(ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  public void getTasksJson(Promise promise) {
    try {
      promise.resolve(TaskStore.INSTANCE.readJson(getReactApplicationContext()));
    } catch (Exception e) {
      promise.reject("ERR", e.getMessage(), e);
    }
  }

  @Override
  public void setTasksJson(String json, Promise promise) {
    try {
      new JSONArray(json);
      TaskStore.INSTANCE.writeJson(getReactApplicationContext(), json);
      WidgetUpdater.INSTANCE.updateAll(getReactApplicationContext());
      promise.resolve(true);
    } catch (Exception e) {
      promise.reject("ERR", e.getMessage() != null ? e.getMessage() : "invalid json", e);
    }
  }
}
