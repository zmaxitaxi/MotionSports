import type { BoxingAction, Side } from './match';

type Vec = { x: number; y: number };
type Joint = { position: Vec; velocity: Vec; confidence: number };
type JointName = `${Side}${'Shoulder' | 'Wrist' | 'Elbow'}`;
export type MotionFrame = {
  tMs: number;
  tracking: 'acquiring' | 'ready' | 'lost';
  joints: Partial<Record<JointName, Joint>>;
  forwardReach?: Partial<Record<Side, number>>;
  armExtension?: Partial<Record<Side, number>>;
  stepping?: boolean;
};
export type Calibration = { swing: { range: number; referenceSpeed: number } };
const sides = ['left', 'right'] as const;
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

export function createBoxingRecognizer(profile: Calibration) {
  const { range, referenceSpeed } = profile.swing;
  let last = -Infinity;
  let reference: { wrists: Vec[]; angle: number; since: number } | null = null;
  let locked = false;
  let armed = [true, true];
  let forwardOrigin: MotionFrame['forwardReach'];
  let previousReach: MotionFrame['forwardReach'];
  let forwardHeld = [false, false];
  let armOrigin: MotionFrame['armExtension'];
  let previousExtension: MotionFrame['armExtension'];
  let armHeld = [false, false];
  let elbowOrigin: Partial<Record<Side, number>> = {};
  let raiseHeld = [false, false];
  let guardSince: number | null = null;
  let wristsTogether = false;
  let lean: Side | null = null;
  let leanCount = 0;
  let dodgeArmed = true;
  let wristDodgeArmed = true;

  function reset() {
    last = -Infinity;
    reference = null;
    locked = false;
    armed = [true, true];
    forwardOrigin = undefined;
    previousReach = undefined;
    forwardHeld = [false, false];
    armOrigin = undefined;
    previousExtension = undefined;
    armHeld = [false, false];
    elbowOrigin = {};
    raiseHeld = [false, false];
    guardSince = null;
    wristsTogether = false;
    lean = null;
    leanCount = 0;
    dodgeArmed = true;
    wristDodgeArmed = true;
  }

  return {
    reset,
    ready: () => locked,
    update(frame: MotionFrame): { guard: boolean; action: BoxingAction | null } {
      const idle = { guard: false, action: null };
      const { tMs, joints } = frame;
      const { leftShoulder, rightShoulder, leftWrist, rightWrist } = joints;
      if (frame.tracking !== 'ready' || !Number.isFinite(tMs) || tMs <= last ||
        !leftShoulder || !rightShoulder || !leftWrist || !rightWrist ||
        [leftShoulder, rightShoulder].some(joint => joint.confidence < 0.6)) {
        reset();
        return idle;
      }
      if (tMs - last > 150) reset();
      const dt = (tMs - last) / 1000;
      const olderReach = previousReach;
      const olderExtension = previousExtension;
      previousReach = frame.forwardReach;
      previousExtension = frame.armExtension;
      last = tMs;
      const center = {
        x: (leftShoulder.position.x + rightShoulder.position.x) / 2,
        y: (leftShoulder.position.y + rightShoulder.position.y) / 2,
      };
      const wrists = [leftWrist, rightWrist].map(({ position }) => ({ x: position.x - center.x, y: position.y - center.y }));
      const velocities = [leftWrist.velocity, rightWrist.velocity];
      function elbowHeight(side: Side) {
        const elbow = joints[`${side}Elbow`];
        return elbow && elbow.confidence >= 0.6 ? elbow.position.y - center.y : undefined;
      }
      const shoulderWidth = distance(leftShoulder.position, rightShoulder.position);
      const wristGap = distance(wrists[0], wrists[1]);
      const wristsVisible = Math.min(leftWrist.confidence, rightWrist.confidence) >= 0.6;
      // One wrist can partly occlude the other when they overlap in the camera view.
      const wristsOverlapping = shoulderWidth > 0
        && Math.max(leftWrist.confidence, rightWrist.confidence) >= 0.6
        && Math.min(leftWrist.confidence, rightWrist.confidence) >= 0.3
        && wristGap <= shoulderWidth * (wristsTogether ? 0.30 : 0.22);
      if (!wristsVisible && !wristsOverlapping) {
        reset();
        return idle;
      }
      wristsTogether = shoulderWidth > 0 && (
        wristsVisible ? wristGap <= shoulderWidth * (wristsTogether ? 0.34 : 0.26) : wristsOverlapping
      );
      guardSince = wristsTogether ? (guardSince ?? tMs) : null;
      const guard = guardSince !== null && tMs - guardSince >= 120;
      if (!wristsVisible) {
        if (!locked) reference = null;
        armed = [false, false];
        lean = null;
        leanCount = 0;
        previousReach = undefined;
        previousExtension = undefined;
        return { guard, action: null };
      }
      const angle = Math.atan2(rightShoulder.position.y - leftShoulder.position.y,
        rightShoulder.position.x - leftShoulder.position.x) * 180 / Math.PI;
      if (!locked) {
        if (wristsTogether) {
          reference = null;
          return { guard, action: null };
        }
        if (!reference || wrists.some((wrist, i) => distance(wrist, reference!.wrists[i]) > range * 0.16)) {
          reference = { wrists, angle, since: tMs };
        }
        locked = tMs - reference.since >= 300;
        if (locked) {
          forwardOrigin = { ...frame.forwardReach };
          armOrigin = { ...frame.armExtension };
          elbowOrigin = { left: elbowHeight('left'), right: elbowHeight('right') };
        }
        return idle;
      }
      if (!reference) return idle;
      const neutral = reference;

      const offsets = wrists.map((wrist, i) => distance(wrist, neutral.wrists[i]));
      const tilt = ((angle - neutral.angle + 540) % 360) - 180;
      const direction = Math.abs(tilt) >= 9 ? (tilt < 0 ? 'right' : 'left') : null;
      leanCount = direction === null ? 0 : direction === lean ? leanCount + 1 : 1;
      lean = direction;
      const wristShifts = wrists.map((wrist, i) => wrist.x - neutral.wrists[i].x);
      if (Math.abs(tilt) <= 4) dodgeArmed = true;
      if (wristShifts.every(shift => Math.abs(shift) <= range * 0.16)) wristDodgeArmed = true;
      const wristDirection = !wristsTogether && ([-1, 1] as const).find(sign =>
        wristShifts.every((shift, i) => shift * sign >= range * 0.24
          && velocities[i].x * sign >= referenceSpeed * 0.28));
      if (wristDodgeArmed && wristDirection) {
        wristDodgeArmed = false;
        dodgeArmed = false;
        armed = [false, false];
        return { guard, action: { type: 'dodge', side: wristDirection < 0 ? 'left' : 'right', tMs } };
      }

      const candidates = sides.flatMap((side, i) => {
        if (wristsTogether) {
          armed[i] = false;
          return [];
        }
        const reach = frame.forwardReach?.[side];
        const older = olderReach?.[side];
        const extension = frame.armExtension?.[side];
        const oldExtension = olderExtension?.[side];
        const elbow = elbowHeight(side);
        if (elbow !== undefined && offsets[i] <= range * 0.16) elbowOrigin[side] ??= elbow;
        const originHeight = elbowOrigin[side];
        const elbowRise = elbow !== undefined && originHeight !== undefined ? elbow - originHeight : 0;
        if (forwardOrigin && reach !== undefined && offsets[i] <= range * 0.16) {
          forwardOrigin[side] ??= reach;
        }
        if (armOrigin && extension !== undefined && offsets[i] <= range * 0.16) armOrigin[side] ??= extension;
        const origin = forwardOrigin?.[side];
        const neutralExtension = armOrigin?.[side];
        const straightening = extension !== undefined && neutralExtension !== undefined ? extension - neutralExtension : 0;
        const travel = reach !== undefined && origin !== undefined ? reach - origin : undefined;
        const speed = reach !== undefined && older !== undefined && dt > 0 && dt <= 0.15 ? (reach - older) / dt : 0;
        if (offsets[i] <= range * 0.16 && (!forwardHeld[i] || (travel ?? 0) <= range * 0.13)
          && (!armHeld[i] || straightening <= 0.05) && (!raiseHeld[i] || elbowRise <= range * 0.09)) {
          armed[i] = true;
          forwardHeld[i] = false;
          armHeld[i] = false;
          raiseHeld[i] = false;
        }
        const other = wrists[1 - i];
        const wrist = wrists[i];
        const velocity = velocities[i];
        const closing = (wrist.x - other.x) * velocity.x + (wrist.y - other.y) * velocity.y < 0;
        const rise = wrist.y - neutral.wrists[i].y;
        const lateralTravel = wrist.x - neutral.wrists[i].x;
        const mostlyVertical = Math.abs(rise) >= Math.abs(lateralTravel);
        const directionY = Math.sign(rise);
        // Remove vertical motion shared by both wrists during a step, while keeping the stronger arm motion.
        const sharedSpeed = frame.stepping ? Math.max(0, velocities[1 - i].y * directionY) : 0;
        const verticalSpeed = velocity.y * directionY - sharedSpeed;
        const vertical = mostlyVertical
          && Math.abs(rise) >= range * (frame.stepping ? 0.25 : 0.30)
          && verticalSpeed >= referenceSpeed * (frame.stepping ? 0.48 : 0.55);
        const elbowSpeed = joints[`${side}Elbow`]?.velocity.y ?? 0;
        const raise = rise >= range * 0.19 && elbowRise >= range * 0.19 && elbowSpeed >= referenceSpeed * 0.18
          && (!frame.stepping || rise - Math.max(0, other.y - neutral.wrists[1 - i].y) >= range * 0.10);
        const directionX = Math.sign(lateralTravel);
        const lateralSpeed = velocity.x * directionX - Math.max(0, velocities[1 - i].x * directionX);
        const sideways = !mostlyVertical && (!closing || wristGap >= shoulderWidth * 0.55)
          && Math.abs(lateralTravel) >= range * 0.28
          && lateralSpeed >= referenceSpeed * 0.5;
        const cross = !mostlyVertical && directionX * neutral.wrists[i].x < 0
          && Math.abs(lateralTravel) >= range * 0.33 && lateralSpeed >= referenceSpeed * 0.52
          && Math.hypot(velocities[1 - i].x, velocities[1 - i].y) < referenceSpeed * 0.35;
        const forward = (travel ?? 0) >= range * (frame.stepping ? 0.23 : 0.26)
          && speed >= referenceSpeed * 0.45;
        const armSpeed = extension !== undefined && oldExtension !== undefined && dt > 0 && dt <= 0.15
          ? (extension - oldExtension) / dt : 0;
        const wristSpeed = Math.max(verticalSpeed, lateralSpeed, speed);
        const arm = (extension ?? 0) >= 0.85 && straightening >= 0.10 && armSpeed >= 0.45
          && wristSpeed >= referenceSpeed * 0.28
          && ((!closing && offsets[i] >= range * 0.12) || (travel ?? 0) >= range * 0.10);
        if (!armed[i] || (!vertical && !sideways && !cross && !forward && !arm && !raise)) return [];
        armed[i] = false;
        forwardHeld[i] = forward;
        armHeld[i] = arm;
        raiseHeld[i] = raise;
        return [{ side, speed: Math.max(vertical ? verticalSpeed : 0, sideways || cross ? lateralSpeed : 0, forward ? speed : 0, arm ? wristSpeed : 0, raise ? elbowSpeed : 0) }];
      });
      const side = candidates.sort((a, b) => b.speed - a.speed)[0]?.side;
      if (dodgeArmed && direction && leanCount >= 2 && !(frame.stepping && side)) {
        dodgeArmed = false;
        return { guard, action: { type: 'dodge', side: direction, tMs } };
      }
      return { guard, action: side ? { type: 'punch', side, tMs } : null };
    },
  };
}
