/**
 * Motion ("gyroscope") control for the 360° tour: look around by moving the
 * phone. Wraps the official Photo Sphere Viewer Gyroscope plugin, which does
 * the sensor maths with quaternions (no gimbal lock looking straight up or
 * down) and keeps the direction you were facing when it is switched on.
 *
 * Four things are fixed around it rather than inside node_modules (the
 * fourth, "stop-all", is under (1b) below), and two are added: (5), smoothing
 * of the sensor readings, so a held phone does not shake the view, and (6),
 * the camera following that smoothing directly, so it comes to rest without
 * a jump.
 *
 * 1. Drag offset. While motion is on, a touch-drag is turned into a yaw
 *    offset — but the plugin (5.11.5 and still in 5.15) subtracts the current
 *    PITCH where it means the current YAW, so dragging jumps. Patched on the
 *    instance. The same path is what re-faces you on a scene change.
 * 2. Screen rotation. The plugin only reads the deprecated `window.orientation`;
 *    where that is missing the horizon tilts in landscape. We also read
 *    `screen.orientation.angle` and re-apply after every rotation.
 * 3. iOS permission. Safari only grants `DeviceOrientationEvent.requestPermission`
 *    from a direct tap. The plugin asks later, from promise callbacks, which
 *    Safari may refuse — so the tap handler asks first (see `requestMotionPermission`)
 *    and the plugin's own requests are answered from that result.
 */
import { Quaternion, Vector3, type Object3D } from 'three';
import type { Viewer } from '@photo-sphere-viewer/core';
import type { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';

/**
 * Smoothing of the phone's orientation — the cure for shake. Sensors jitter
 * by a fraction of a degree even in a still hand, and the view used to follow
 * every bit of it. The orientation is eased towards the sensor reading with a
 * time constant that depends on how far behind it is:
 *
 *   ≤ STILL_DEG behind → STILL_TAU: heavy damping, a held phone holds still;
 *   ≥ MOVE_DEG behind  → MOVE_TAU:  light damping, a real turn follows at once;
 *   in between, blended.
 *
 * Two easing stages in a row (each with half the time constant): the same
 * lag as one, but sensor noise is damped far more, and the view comes to
 * rest with a soft ease-out instead of a corner.
 *
 * Done on the quaternion (slerp), so it is the same everywhere on the sphere,
 * straight up and down included. Raise the TAUs for calmer, lower for snappier.
 */
const STILL_DEG = 1.5;
const MOVE_DEG = 12;
const STILL_TAU = 0.5; // seconds
const MOVE_TAU = 0.12; // seconds
const UP = new Vector3(0, 1, 0);

type PermissionFn = () => Promise<'granted' | 'denied' | 'default'>;

function permissionFn(): PermissionFn | undefined {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return undefined;
  const fn = (DeviceOrientationEvent as unknown as { requestPermission?: PermissionFn }).requestPermission;
  return typeof fn === 'function' ? fn.bind(DeviceOrientationEvent) : undefined;
}

/** A touch device that says it has orientation sensors. Desktop (even one
 *  with a touch screen and a mouse) answers no: its primary pointer is fine. */
export function motionCapable(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'DeviceOrientationEvent' in window &&
    navigator.maxTouchPoints > 0 &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

/** iOS 13+: motion needs an explicit permission, asked from a tap. */
export function motionNeedsPermission(): boolean {
  return !!permissionFn();
}

/**
 * Must be called synchronously from the tap handler — before any `await` —
 * or Safari rejects it. Resolves true where no permission is needed.
 */
export function requestMotionPermission(): Promise<boolean> {
  const fn = permissionFn();
  if (!fn) return Promise.resolve(true);
  try {
    return fn()
      .then((r) => r === 'granted')
      .catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

const PREF_KEY = 'tour:motion';
export type MotionPref = 'on' | 'off' | null;

export function readMotionPref(): MotionPref {
  try {
    const v = sessionStorage.getItem(PREF_KEY);
    return v === 'on' || v === 'off' ? v : null;
  } catch {
    return null;
  }
}
export function writeMotionPref(v: 'on' | 'off') {
  try {
    sessionStorage.setItem(PREF_KEY, v);
  } catch {
    /* private mode etc. — the choice just isn't remembered */
  }
}

/** The plugin's private bits we patch. Typed loosely on purpose. */
type GyroInternals = {
  state: { alphaOffset: number | null };
  config: { touchmove: boolean; roll: boolean };
  viewer: Viewer;
  controls?: {
    screenOrientation: number;
    alphaOffset: number;
    deviceOrientation: unknown;
    object: Object3D;
    update(): boolean;
  };
  isEnabled(): boolean;
  handleEvent(e: Event): void;
  __onBeforeRender: () => void;
  __requestPermission: () => Promise<boolean>;
  __onBeforeRotate: (e: { position: { yaw: number }; preventDefault(): void }) => void;
};

export interface MotionController {
  /** Call after the tap's permission request has been granted. Rejects if the
   *  device turns out to send no orientation data. */
  start(): Promise<void>;
  stop(): void;
  isOn(): boolean;
  /** Face `yaw` (radians) without moving the phone: the offset is shifted so
   *  the sensors now point there. Pitch stays with how the phone is held. */
  faceYaw(yaw: number): void;
  onChange(cb: (on: boolean) => void): void;
  dispose(): void;
}

export function setupMotion(viewer: Viewer, gyro: GyroscopePlugin): MotionController {
  const g = gyro as unknown as GyroInternals;

  // (1) Drag offset: yaw minus yaw, as intended.
  g.__onBeforeRotate = function (this: GyroInternals, e) {
    if (!this.isEnabled()) return;
    e.preventDefault();
    if (this.config.touchmove && this.state.alphaOffset !== null) {
      this.state.alphaOffset -= e.position.yaw - this.viewer.getPosition().yaw;
    }
  };
  // (1b) The viewer fires "stop-all" on every drag, every pinch and every
  // panorama change with a zoom, and the plugin answers it by switching
  // itself off — which would make drag-while-moving and arrow navigation
  // turn motion off. Only our button and closing the tour turn it off.
  const handle = g.handleEvent.bind(gyro);
  g.handleEvent = (e: Event) => {
    if (e.type === 'stop-all') return;
    handle(e);
  };
  // (3) Permission was settled by the tap; don't ask again outside it.
  g.__requestPermission = () => Promise.resolve(true);

  // (2) Screen rotation, read from whichever API the browser has.
  const syncOrientation = () => {
    if (!g.controls) return;
    const legacy = (window as unknown as { orientation?: unknown }).orientation;
    g.controls.screenOrientation =
      typeof legacy === 'number' ? legacy : (screen.orientation?.angle ?? 0);
  };
  // After the plugin's own `orientationchange` handler, which writes 0 where
  // `window.orientation` does not exist.
  const onRotate = () => setTimeout(syncOrientation, 0);
  window.addEventListener('orientationchange', onRotate);
  screen.orientation?.addEventListener?.('change', onRotate);

  // (5) Smoothing, wrapped round the sensor reader the plugin calls once a
  // frame. It rewrites the reader's output quaternion in place, so roll,
  // drag offset and re-facing all pass through it unchanged in kind.
  const stage1 = new Quaternion();
  const smoothed = new Quaternion();
  const spin = new Quaternion();
  let lastOffset = 0;
  let primed = false;
  let lastTime = 0;
  let wrapped = false;
  const wrapReader = () => {
    const controls = g.controls;
    if (!controls || wrapped) return;
    wrapped = true;
    const read = controls.update.bind(controls);
    controls.update = () => {
      if (!read()) return false;
      const target = controls.object.quaternion;
      const now = performance.now();
      // A drag or a re-face changes the yaw offset, not the phone: turn the
      // smoothed state by the same amount so it applies at once, unsmoothed.
      const offset = controls.alphaOffset ?? 0;
      if (primed && offset !== lastOffset) {
        spin.setFromAxisAngle(UP, offset - lastOffset);
        stage1.premultiply(spin);
        smoothed.premultiply(spin);
      }
      lastOffset = offset;
      if (!primed) {
        stage1.copy(target);
        smoothed.copy(target);
        primed = true;
      } else {
        const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
        const gap = (smoothed.angleTo(target) * 180) / Math.PI;
        // Smoothstep between the two ends, so the damping itself never
        // changes abruptly.
        let k = Math.min(1, Math.max(0, (gap - STILL_DEG) / (MOVE_DEG - STILL_DEG)));
        k = k * k * (3 - 2 * k);
        const tau = (STILL_TAU + (MOVE_TAU - STILL_TAU) * k) / 2;
        const a = 1 - Math.exp(-dt / tau);
        stage1.slerp(target, a);
        smoothed.slerp(stage1, a);
        target.copy(smoothed);
      }
      lastTime = now;
      return true;
    };
  };

  // (6) Hand the smoothed orientation straight to the camera. The plugin
  // passes it through the viewer's animator instead, which runs at constant
  // speed, brakes hard near the target and changes speed at 0.57° — the
  // "jump" when the phone comes to rest, and a source of twitch. The
  // smoothing above already does the easing, so the camera just follows it.
  // (`dynamics` is public in the viewer but missing from its typings.)
  type Setter<T> = { setValue(v: T): void };
  const dynamics = (viewer as unknown as {
    dynamics: { position: Setter<{ yaw: number; pitch: number }>; roll: Setter<number> };
  }).dynamics;
  const direction = new Vector3();
  g.__onBeforeRender = function (this: GyroInternals) {
    const controls = this.controls;
    if (!this.isEnabled() || !controls?.deviceOrientation) return;
    if (this.state.alphaOffset === null) {
      if (controls.update()) {
        controls.object.getWorldDirection(direction);
        const s = viewer.dataHelper.vector3ToSphericalCoords(direction);
        this.state.alphaOffset = s.yaw - viewer.getPosition().yaw;
      }
      return;
    }
    controls.alphaOffset = this.state.alphaOffset;
    if (!controls.update()) return;
    controls.object.getWorldDirection(direction);
    const s = viewer.dataHelper.vector3ToSphericalCoords(direction);
    dynamics.position.setValue({ yaw: s.yaw, pitch: -s.pitch });
    if (this.config.roll) dynamics.roll.setValue(-controls.object.rotation.z);
  };

  let listener: ((on: boolean) => void) | null = null;
  const onUpdated = (e: Event) => listener?.((e as Event & { gyroscopeEnabled: boolean }).gyroscopeEnabled);
  gyro.addEventListener('gyroscope-updated', onUpdated);

  return {
    async start() {
      // The plugin builds its sensor reader inside start(), and on iOS that
      // reader asks for permission once more, outside the tap. It has been
      // granted already, so answer that one call from here.
      const ctor = DeviceOrientationEvent as unknown as { requestPermission?: PermissionFn };
      const original = ctor.requestPermission;
      if (original) ctor.requestPermission = () => Promise.resolve('granted');
      try {
        await gyro.start('fast');
      } finally {
        if (original) ctor.requestPermission = original;
      }
      primed = false; // start from wherever the phone is now
      wrapReader();
      syncOrientation();
    },
    stop() {
      gyro.stop();
    },
    isOn() {
      return gyro.isEnabled();
    },
    faceYaw(yaw: number) {
      if (!gyro.isEnabled()) return;
      // Goes through the patched before-rotate above, which turns it into an
      // offset rather than a camera move.
      viewer.rotate({ yaw, pitch: viewer.getPosition().pitch });
    },
    onChange(cb) {
      listener = cb;
    },
    dispose() {
      window.removeEventListener('orientationchange', onRotate);
      screen.orientation?.removeEventListener?.('change', onRotate);
      gyro.removeEventListener('gyroscope-updated', onUpdated);
      listener = null;
    },
  };
}
