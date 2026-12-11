/**
 * Motion ("gyroscope") control for the 360° tour: look around by moving the
 * phone. Wraps the official Photo Sphere Viewer Gyroscope plugin, which does
 * the sensor maths with quaternions (no gimbal lock looking straight up or
 * down) and keeps the direction you were facing when it is switched on.
 *
 * Four things are fixed around it rather than inside node_modules (the
 * fourth, "stop-all", is under (1b) below), and one is added: (5), smoothing
 * of the sensor readings, so a held phone does not shake the view.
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
import { Quaternion, type Object3D } from 'three';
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
 * Done on the quaternion (slerp), so it is the same everywhere on the sphere,
 * straight up and down included. Raise the TAUs for calmer, lower for snappier.
 */
const STILL_DEG = 0.6;
const MOVE_DEG = 6;
const STILL_TAU = 0.22; // seconds
const MOVE_TAU = 0.045; // seconds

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
  config: { touchmove: boolean };
  viewer: Viewer;
  controls?: { screenOrientation: number; object: Object3D; update(): boolean };
  isEnabled(): boolean;
  handleEvent(e: Event): void;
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
  const smoothed = new Quaternion();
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
      if (!primed) {
        smoothed.copy(target);
        primed = true;
      } else {
        const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
        const gap = (smoothed.angleTo(target) * 180) / Math.PI;
        const k = Math.min(1, Math.max(0, (gap - STILL_DEG) / (MOVE_DEG - STILL_DEG)));
        const tau = STILL_TAU + (MOVE_TAU - STILL_TAU) * k;
        smoothed.slerp(target, 1 - Math.exp(-dt / tau));
        target.copy(smoothed);
      }
      lastTime = now;
      return true;
    };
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
