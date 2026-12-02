import type { PoseSample } from '../../core/motion/types.ts';
import type { DuelInput, Swing } from './duel.ts';

export function createSwordMotion() {
  let last = 0;
  let previous: { x: number; y: number } | undefined;
  let readySince = 0;
  let blockSince = 0;
  let swingAt = -Infinity;
  const idle = { guard: false };
  function reset() {
    last = 0;
    previous = undefined;
    readySince = 0;
    blockSince = 0;
    swingAt = -Infinity;
  }
  return {
    reset,
    update(sample: PoseSample): { input: DuelInput; ready: boolean } {
      const { leftShoulder, rightShoulder, leftWrist, rightWrist } = sample.joints;
      if (!leftShoulder || !rightShoulder || !leftWrist || !rightWrist ||
          [leftShoulder, rightShoulder, leftWrist, rightWrist].some(point => point.confidence < 0.58)) {
        reset();
        return { input: idle, ready: false };
      }
      const now = sample.tMs;
      if (now <= last || now - last > 200) reset();
      const a = leftShoulder.position;
      const b = rightShoulder.position;
      const width = Math.hypot(a.x - b.x, a.y - b.y);
      if (width < 0.035) {
        reset();
        return { input: idle, ready: false };
      }
      readySince ||= now;
      const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const wrist = { x: (rightWrist.position.x - center.x) / width, y: (rightWrist.position.y - center.y) / width };
      const older = previous;
      const dt = (now - last) / 1000;
      last = now;
      previous = wrist;
      const ready = now - readySince >= 300;
      if (!ready || !older || dt <= 0) {
        return { input: idle, ready: false };
      }
      const horizontalGap = Math.abs(leftWrist.position.x - rightWrist.position.x) / width;
      const heightGap = Math.abs(leftWrist.position.y - rightWrist.position.y) / width;
      const depthGap = leftWrist.depth !== undefined && rightWrist.depth !== undefined
        ? Math.abs(leftWrist.depth - rightWrist.depth) / width : 0;
      const sideBySide = horizontalGap >= 0.075 && horizontalGap <= (blockSince ? 0.55 : 0.45)
        && heightGap <= 0.15 && heightGap <= horizontalGap && depthGap <= 0.32;
      blockSince = sideBySide ? (blockSince || now) : 0;
      const dx = (wrist.x - older.x) / dt;
      const dy = (wrist.y - older.y) / dt;
      let swing: Swing | undefined;
      if (!sideBySide && now - swingAt > 520 && Math.hypot(dx, dy) > 1.85) {
        swing = Math.abs(dy) > Math.abs(dx) ? 'high' : dx < 0 ? 'left' : 'right';
        swingAt = now;
      }
      return { ready, input: {
        swing,
        guard: Boolean(blockSince && now - blockSince >= 100),
      } };
    },
  };
}
