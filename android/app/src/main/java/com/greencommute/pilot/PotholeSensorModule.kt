package com.greencommute.pilot

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.math.abs
import kotlin.math.sqrt

class PotholeSensorModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), SensorEventListener {

  private val sensorManager =
  context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
  private val gravity = floatArrayOf(0f, 0f, 9.81f)
  private var lastDetectionAt = 0L

  override fun getName() = "PotholeSensor"

  @ReactMethod
  fun start() {
    sensorManager.getDefaultSensor(Sensor.TYPE_GRAVITY)?.let {
      sensorManager.registerListener(this, it, 50_000)
    }
    sensorManager.getDefaultSensor(Sensor.TYPE_LINEAR_ACCELERATION)?.let {
      sensorManager.registerListener(this, it, 50_000)
    }
  }

  @ReactMethod
  fun stop() {
    sensorManager.unregisterListener(this)
  }

  override fun onSensorChanged(event: SensorEvent) {
    if (event.sensor.type == Sensor.TYPE_GRAVITY) {
      System.arraycopy(event.values, 0, gravity, 0, 3)
      return
    }

    val gravityMagnitude = sqrt(gravity.sumOf { (it * it).toDouble() }).toFloat()
    if (gravityMagnitude < 0.1f) return

    val verticalAcceleration =
      (event.values[0] * gravity[0] +
        event.values[1] * gravity[1] +
        event.values[2] * gravity[2]) / gravityMagnitude
    val impact = abs(verticalAcceleration)
    val now = System.currentTimeMillis()
    if (impact < 1.2f || now - lastDetectionAt < 3_000) return

    lastDetectionAt = now
    val payload = Arguments.createMap()
    payload.putDouble("impact", impact.toDouble())
    context
      .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("potholeDetected", payload)
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  override fun invalidate() {
    stop()
    super.invalidate()
  }
}
