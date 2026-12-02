// src/sports/sprint/motion.ts
import type { Side, Stride } from './race';

// TEMP: local copies of the shared types from PLAN.md.
// Replace with an import from src/motion once the starter code lands.
type Vec2 = { x: number; y: number };
type Point = { position: Vec2; confidence: number };
type TrackedPoint = Point & { velocity: Vec2 };
export type MotionFrame = {
  tMs: number;
  tracking: 'acquiring' | 'ready' | 'lost';
  joints: Partial<Record<'leftWrist' | 'rightWrist', TrackedPoint>>;
};
export type Calibration = {
  swing: { range: number; referenceSpeed: number };
};

const RISE_FRACTION = 0.32;   // must rise 32% of swing range
const SPEED_FRACTION = 0.45;  // at 45% of calibrated sweep speed
const FALL_FRACTION = 0.20;   // must drop 20% before it can fire again
const MIN_GAP_MS = 120;
const MAX_GAP_MS = 650;
const MIN_CONFIDENCE = 0.6;
const STALE_MS = 150;

interface WristDetector {
  armed: boolean;
  low: number | null;   // lowest height since armed
  peak: number | null;  // highest height since last stride
}

const freshDetector = (): WristDetector => ({ armed: true, low: null, peak: null });

export function createStrideRecognizer(profile: Calibration) {
  const range = profile.swing.range;
  const refSpeed = profile.swing.referenceSpeed;
  let wrists: Record<Side, WristDetector> = { left: freshDetector(), right: freshDetector() };
  let last: Stride | null = null;      // last accepted stride
  let lastFrameMs: number | null = null;

  // Same timing + alternation rules for camera and keyboard
  function accept(side: Side, tMs: number): Stride | null {
    if (last !== null) {
      const gap = tMs - last.tMs;
      if (gap <= MAX_GAP_MS) {
        if (side === last.side) return null; // same side twice
        if (gap < MIN_GAP_MS) return null;   // too fast
      }
      // gap > 650 ms: this candidate starts a new sequence
    }
    last = { side, tMs };
    return last;
  }

  function clearWrists() {
    wrists = { left: freshDetector(), right: freshDetector() };
  }

  function update(frame: MotionFrame): Stride | null {
    const stale = lastFrameMs !== null && frame.tMs - lastFrameMs > STALE_MS;
    lastFrameMs = frame.tMs;
    const l = frame.joints.leftWrist;
    const r = frame.joints.rightWrist;
    if (
      stale || frame.tracking !== 'ready' ||
      !l || !r || l.confidence < MIN_CONFIDENCE || r.confidence < MIN_CONFIDENCE
    ) {
      clearWrists();
      return null;
    }

    // Screen y grows downward, so "up" is -y
    const candidates: { side: Side; upSpeed: number }[] = [];
    for (const side of ['left', 'right'] as const) {
      const p = side === 'left' ? l : r;
      const height = -p.position.y;
      const upSpeed = -p.velocity.y;
      const w = wrists[side];

      if (w.armed) {
        w.low = w.low === null ? height : Math.min(w.low, height);
        if (height - w.low >= RISE_FRACTION * range && upSpeed >= SPEED_FRACTION * refSpeed) {
          candidates.push({ side, upSpeed });
          w.armed = false;
          w.peak = height;
        }
      } else {
        w.peak = Math.max(w.peak ?? height, height);
        if (w.peak - height >= FALL_FRACTION * range) {
          w.armed = true;   // dropped enough, can fire again
          w.low = height;
        }
      }
    }

    candidates.sort((a, b) => b.upSpeed - a.upSpeed); // faster wrist first
    for (const c of candidates) {
      const stride = accept(c.side, frame.tMs);
      if (stride) return stride;
    }
    return null;
  }

  // Keyboard: call on keydown for A (left) / D (right)
  function keyStride(side: Side, tMs: number): Stride | null {
    return accept(side, tMs);
  }

  function reset() {
    clearWrists();
    last = null;
    lastFrameMs = null;
  }

  return { update, keyStride, reset };
}

// Hooks A/D up to the recognizer. Returns a function that removes the listener.
export function listenForStrideKeys(
  recognizer: ReturnType<typeof createStrideRecognizer>,
  onStride: (s: Stride) => void,
): () => void {
  const handler = (e: KeyboardEvent) => {
    if (e.repeat) return; // ignore held-key repeats
    const key = e.key.toLowerCase();
    const side: Side | null = key === 'a' ? 'left' : key === 'd' ? 'right' : null;
    if (!side) return;
    const s = recognizer.keyStride(side, performance.now());
    if (s) onStride(s);
  };
  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}