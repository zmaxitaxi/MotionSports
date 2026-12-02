import type { BoxingAction, Side } from './match';

type Vec = { x: number; y: number };
type Joint = { position: Vec; velocity: Vec; confidence: number };
type JointName = `${Side}${'Shoulder' | 'Wrist' | 'Elbow' | 'Index' | 'Pinky'}`;
export type MotionFrame = {
  tMs: number;
  tracking: 'acquiring' | 'ready' | 'lost';
  joints: Partial<Record<JointName, Joint>>;
  forwardReach?: Partial<Record<Side, number>>;
  armExtension?: Partial<Record<Side, number>>;
  stepping?: boolean;
};
export type Calibration = { swing: { range: number; referenceSpeed: number } };

type Arm = { wrist: Vec; velocity: Vec; reach: number | undefined; extension: number | undefined; elbow: Joint | undefined };
type ArmState = { home: Arm; previous: Arm; since: number; stillSince: number | null; spent: boolean };
const sides = ['left', 'right'] as const;
const idle = { guard: false, action: null };
const wristConfidence = .45;
const gapLimitMs = 150;
const readyMs = 120;
const holdMs = 120;
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const offset = (a: Vec, b: Vec) => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
const magnitude = ({ x, y }: Vec) => Math.hypot(x, y);
const visible = (joint: Joint | undefined, floor = wristConfidence): joint is Joint => !!joint && joint.confidence >= floor;
const change = (a: number | undefined, b: number | undefined) => a !== undefined && b !== undefined ? a - b : 0;

function contact(frame: MotionFrame, width: number, holding: boolean) {
  const { joints } = frame;
  const { leftWrist, rightWrist } = joints;
  if (!visible(leftWrist, .30) || !visible(rightWrist, .30) || (!visible(leftWrist) && !visible(rightWrist))) return false;
  const gap = distance(leftWrist.position, rightWrist.position) / width;
  if (gap <= (holding ? .45 : .30)) return true;
  if (gap > (holding ? .66 : .52)) return false;
  return sides.some(side => {
    const wrist = side === 'left' ? rightWrist : leftWrist;
    return (['Index', 'Pinky'] as const).some(finger => {
      const point = joints[`${side}${finger}`];
      return visible(point) && distance(point.position, wrist.position) <= width * (holding ? .23 : .16);
    });
  });
}

export function createBoxingRecognizer(profile: Calibration) {
  const { range, referenceSpeed } = profile.swing;
  let states: Partial<Record<Side, ArmState>> = {};
  let last = -Infinity;
  let tracked = false;
  let guardSince: number | null = null;
  let together = false;
  let neutralAngle: number | null = null;
  let previousLean: Side | null = null;
  let leanFrames = 0;
  let leanAvailable = true;
  let handDodgeAvailable = true;

  function reset() {
    states = {};
    last = -Infinity;
    tracked = false;
    guardSince = null;
    together = false;
    neutralAngle = null;
    previousLean = null;
    leanFrames = 0;
    leanAvailable = handDodgeAvailable = true;
  }

  return {
    reset,
    ready: () => tracked,
    update(frame: MotionFrame): { guard: boolean; action: BoxingAction | null } {
      const { tMs, joints } = frame;
      const { leftShoulder, rightShoulder, leftWrist, rightWrist } = joints;
      if (frame.tracking !== 'ready' || !Number.isFinite(tMs) || !visible(leftShoulder, .60) || !visible(rightShoulder, .60)) {
        reset();
        return idle;
      }
      if (tMs <= last) return { guard: guardSince !== null && last - guardSince >= holdMs, action: null };
      if (tMs - last > gapLimitMs) reset();
      const dt = (tMs - last) / 1000;
      last = tMs;
      const span = offset(rightShoulder.position, leftShoulder.position);
      const width = magnitude(span);
      if (!Number.isFinite(width) || width < .08) { reset(); return idle; }
      const center = { x: (leftShoulder.position.x + rightShoulder.position.x) / 2, y: (leftShoulder.position.y + rightShoulder.position.y) / 2 };
      const angle = Math.atan2(span.y, span.x);
      neutralAngle ??= angle;
      const tilt = Math.atan2(Math.sin(angle - neutralAngle), Math.cos(angle - neutralAngle));
      const lean = Math.abs(tilt) >= .155 ? (tilt < 0 ? 'right' : 'left') : null;
      leanFrames = lean ? (lean === previousLean ? leanFrames + 1 : 1) : 0;
      previousLean = lean;
      if (Math.abs(tilt) <= .07) leanAvailable = true;

      const pair = visible(leftWrist) && visible(rightWrist) ? offset(rightWrist.position, leftWrist.position) : null;
      const closing = !!(pair && leftWrist && rightWrist && magnitude(pair) <= width * .46
        && dot(leftWrist.velocity, pair) > .08 && dot(rightWrist.velocity, pair) < -.08);
      const touching = contact(frame, width, guardSince !== null);
      const release = together && !touching && !closing;
      together = touching || closing;
      guardSince = touching ? guardSince ?? tMs : null;
      const guard = guardSince !== null && tMs - guardSince >= holdMs;
      const blocked = together || release;
      const arms: Partial<Record<Side, Arm>> = {};
      for (const side of sides) {
        const wrist = joints[`${side}Wrist`];
        if (!visible(wrist)) { delete states[side]; continue; }
        const elbow = joints[`${side}Elbow`];
        arms[side] = {
          wrist: offset(wrist.position, center), velocity: wrist.velocity, reach: frame.forwardReach?.[side],
          extension: frame.armExtension?.[side], elbow: visible(elbow) ? { ...elbow, position: offset(elbow.position, center) } : undefined,
        };
        const current = arms[side]!;
        states[side] ??= { home: current, previous: current, since: tMs, stillSince: null, spent: false };
      }
      tracked = guard || sides.some(side => states[side] && tMs - states[side]!.since >= readyMs);
      const left = arms.left, right = arms.right;
      const leftHome = states.left?.home, rightHome = states.right?.home;
      const lateral = left && right && leftHome && rightHome ? [left.wrist.x - leftHome.wrist.x, right.wrist.x - rightHome.wrist.x] : [0, 0];
      if (lateral.every(move => Math.abs(move) <= range * .16)) handDodgeAvailable = true;
      const dodge = [-1, 1].find(sign => !!left && !!right && lateral.every(move => move * sign >= range * .23)
        && left.velocity.x * sign >= referenceSpeed * .28 && right.velocity.x * sign >= referenceSpeed * .28);

      let hit: Side | null = null;
      let strongest = -Infinity;
      for (const side of sides) {
        const arm = arms[side], state = states[side];
        if (!arm || !state) continue;
        const otherSide = side === 'left' ? 'right' : 'left';
        const other = arms[otherSide], otherHome = states[otherSide]?.home;
        const planar = offset(arm.wrist, state.home.wrist);
        const path = magnitude(planar);
        const otherPath = other && otherHome ? offset(other.wrist, otherHome.wrist) : null;
        const sharedTravel = frame.stepping && otherPath && path ? Math.max(0, dot(planar, otherPath) / path) : 0;
        const speed = magnitude(arm.velocity);
        const sharedSpeed = frame.stepping && other && speed ? Math.max(0, dot(arm.velocity, other.velocity) / speed) : 0;
        const reach = change(arm.reach, state.home.reach);
        const depthSpeed = change(arm.reach, state.previous.reach) / dt;
        const interframeSpeed = distance(arm.wrist, state.previous.wrist) / dt;
        const travel = Math.hypot(Math.max(0, path - sharedTravel), reach * .88);
        const strikeSpeed = Math.hypot(Math.max(0, speed - sharedSpeed), depthSpeed * .90);
        const extension = change(arm.extension, state.home.extension);
        const elbowTravel = arm.elbow && state.home.elbow ? distance(arm.elbow.position, state.home.elbow.position) : 0;
        const assisted = travel >= range * .17 && elbowTravel >= range * .17
          && magnitude(arm.elbow?.velocity ?? { x: 0, y: 0 }) >= referenceSpeed * .18;
        const compact = travel >= range * .11 && extension >= .10 && strikeSpeed >= referenceSpeed * .28;
        state.previous = arm;
        if (path <= range * .13 && Math.abs(reach) <= range * .12 && extension <= .055) state.spent = false;
        if (Math.max(speed, interframeSpeed, Math.abs(depthSpeed)) < referenceSpeed * .18) {
          state.stillSince ??= tMs;
          if (tMs - state.stillSince >= 155) { state.home = arm; state.spent = false; }
        } else state.stillSince = null;
        const moving = travel >= range * .18 && strikeSpeed >= referenceSpeed * .38;
        if (blocked || state.spent || tMs - state.since < readyMs || !(moving || assisted || compact)) continue;
        const power = strikeSpeed + travel;
        if (power > strongest) { hit = side; strongest = power; }
      }
      if (!tracked || blocked) return { guard, action: null };
      if (handDodgeAvailable && dodge) {
        handDodgeAvailable = leanAvailable = false;
        if (states.left) states.left.spent = true;
        if (states.right) states.right.spent = true;
        return { guard, action: { type: 'dodge', side: dodge < 0 ? 'left' : 'right', tMs } };
      }
      if (leanAvailable && lean && leanFrames >= 2 && !(frame.stepping && hit)) {
        leanAvailable = false;
        if (hit) states[hit]!.spent = true;
        return { guard, action: { type: 'dodge', side: lean, tMs } };
      }
      if (hit) states[hit]!.spent = true;
      return { guard, action: hit ? { type: 'punch', side: hit, tMs } : null };
    },
  };
}
