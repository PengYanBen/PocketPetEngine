import type { SensorFrame } from '@pocket-pet/shared';

/**
 * PetBridge — the single sensor entry point shared by the on-screen Device Controller,
 * the simulated MockSensorProvider, and (future) real hardware (ESP32-C3 + MPU6050).
 *
 * Both the hardware/firmware path and the WebSocket path carry a `PetSensorPacket` (v1);
 * call `pushSensor(pkt)` and every registered sink receives a normalized {@link SensorFrame}
 * — exactly the shape the rest of the engine (GestureRecognizer / PetRuntime) already uses.
 * This keeps `PetSensorPacket v1` wire-compatible while the internal frame type stays stable.
 */

/** Protocol version of {@link PetSensorPacket}. */
export const PET_SENSOR_PACKET_VERSION = 1 as const;

/**
 * WebSocket / hardware sensor packet, protocol v1.
 * Every field except `v` is optional so firmware can send only what changed.
 */
export interface PetSensorPacket {
  /** Protocol version — must be 1. */
  v: typeof PET_SENSOR_PACKET_VERSION;
  /** Timestamp in ms (defaults to now). */
  t?: number;
  /** Acceleration in g. */
  ax?: number;
  ay?: number;
  az?: number;
  /** Gyroscope in deg/s. */
  gx?: number;
  gy?: number;
  gz?: number;
  /** Orientation in degrees. */
  roll?: number;
  pitch?: number;
}

export type SensorFrameSink = (frame: SensorFrame) => void;

export class PetBridge {
  private sinks = new Set<SensorFrameSink>();

  /** Register a frame sink (e.g. `(f) => runtime.handleSensorFrame(f)`). Returns an unsubscribe fn. */
  onFrame(sink: SensorFrameSink): () => void {
    this.sinks.add(sink);
    return () => {
      this.sinks.delete(sink);
    };
  }

  /** Normalize a v1 packet into the engine's canonical SensorFrame. */
  static toFrame(pkt: PetSensorPacket): SensorFrame {
    const ts = pkt.t ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
    return {
      timestamp: ts,
      accelerationX: pkt.ax ?? 0,
      accelerationY: pkt.ay ?? 0,
      accelerationZ: pkt.az ?? 1,
      gyroscopeX: pkt.gx ?? 0,
      gyroscopeY: pkt.gy ?? 0,
      gyroscopeZ: pkt.gz ?? 0,
      roll: pkt.roll ?? 0,
      pitch: pkt.pitch ?? 0,
    };
  }

  /** Push a sensor packet (from controller or hardware). Fans out to all sinks. */
  pushSensor(pkt: PetSensorPacket): SensorFrame {
    const frame = PetBridge.toFrame(pkt);
    for (const sink of this.sinks) sink(frame);
    return frame;
  }
}
