import type { RingPosition } from './match.ts';

type Landmark = { x: number; y: number; visibility?: number };

export function createFootworkTracker() {
  let neutral: { x: number; y: number; width: number; since: number } | null = null;
  let calibrated = false;
  const deadZone = (value: number, radius: number) => Math.sign(value) * Math.max(0, Math.abs(value) - radius);

  return {
    reset() {
      neutral = null;
      calibrated = false;
    },
    update(now: number, leftAnkle: Landmark, rightAnkle: Landmark, width: number, aspect: number): RingPosition | null {
      const visible = (point: Landmark) => (point.visibility ?? 0) >= 0.6
        && point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1;
      if (!visible(leftAnkle) || !visible(rightAnkle) || !Number.isFinite(width) || width <= 0) {
        if (!calibrated) neutral = null;
        return null;
      }
      const x = (0.5 - (leftAnkle.x + rightAnkle.x) / 2) * aspect;
      const y = (leftAnkle.y + rightAnkle.y) / 2;
      if (!calibrated) {
        if (!neutral || Math.hypot(x - neutral.x, y - neutral.y) > width * 0.1) {
          neutral = { x, y, width, since: now };
        }
        calibrated = now - neutral.since >= 300;
        if (!calibrated) return null;
      }
      if (!neutral) return null;
      return {
        // Comparing lateral offsets in body widths compensates for perspective as the player approaches.
        x: deadZone(x / width - neutral.x / neutral.width, 0.10) * 0.85,
        z: 0.82 - deadZone((y - neutral.y) / Math.sqrt(width * neutral.width), 0.06) * 0.55,
      };
    },
  };
}
