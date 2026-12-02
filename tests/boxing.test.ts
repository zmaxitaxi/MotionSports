import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createBoxingMatch } from '../src/sports/boxing/match';
import { createBoxingRecognizer, type MotionFrame } from '../src/sports/boxing/motion';
import { createFootworkTracker } from '../src/sports/boxing/footwork';
import { createPoseScale } from '../src/sports/boxing/poseScale';
import { createBoxingInput } from '../src/core/sports/boxing/input';
import { createBoxingSession } from '../src/core/sports/boxing/session';
import type { BoxingSessionInput } from '../src/core/sports/boxing/session';
import type { CameraFrame } from '../src/core/motion/camera';

function advance(match: ReturnType<typeof createBoxingMatch>, ticks: number) {
  for (let i = 0; i < ticks; i++) match.step();
}

test('near and far poses produce the same normalized wrist movement and lean', () => {
  function gesture(size: number) {
    const left = { x: 0.5 - size / 2, y: 0.4 - size * 0.1 };
    const right = { x: 0.5 + size / 2, y: 0.4 + size * 0.1 };
    const pose = createPoseScale(left, right, 4 / 3)!;
    const a = pose.normalize(left);
    const b = pose.normalize(right);
    const wrist = pose.normalize({ x: 0.5 + size * 0.35, y: 0.4 - size * 0.25 });
    return [wrist.x, wrist.y, Math.atan2(b.y - a.y, b.x - a.x)];
  }
  const near = gesture(0.28);
  const far = gesture(0.03);
  near.forEach((value, i) => assert.ok(Math.abs(value - far[i]) < 1e-9));
  assert.equal(createPoseScale({ x: 0.5, y: 0.5 }, { x: 0.51, y: 0.5 }, 4 / 3), null);
});

test('footwork recalculates proportional lateral steps as camera distance changes', () => {
  const tracker = createFootworkTracker();
  const sample = (now: number, width: number, x: number, y = 0.7) => tracker.update(now,
    { x: x - width / 3, y, visibility: 1 }, { x: x + width / 3, y, visibility: 1 }, width, 1);
  sample(0, 0.2, 0.5);
  sample(300, 0.2, 0.5);
  const near = sample(350, 0.3, 0.44, 0.75)!;
  const far = sample(400, 0.1, 0.48, 0.65)!;
  assert.ok(Math.abs(near.x - far.x) < 1e-9);
  assert.ok(near.z < 0.82 && far.z > 0.82);
});

test('footwork follows grounded ankle position and stops when tracking drops', () => {
  const tracker = createFootworkTracker();
  const sample = (now: number, x = 0, y = 0, visibility = 1) => tracker.update(now,
    { x: 0.45 + x, y: 0.7 + y, visibility }, { x: 0.55 + x, y: 0.7 + y, visibility: 1 }, 0.25, 1.33);
  assert.equal(sample(0), null);
  assert.deepEqual(sample(300), { x: 0, z: 0.82 });
  assert.ok(sample(350, -0.1, 0.1)!.x > 0);
  assert.ok(sample(350, -0.1, 0.1)!.z < 0.82);
  assert.ok(sample(400, 0.1, -0.1)!.x < 0);
  assert.ok(sample(400, 0.1, -0.1)!.z > 0.82);
  assert.equal(sample(450, 0, 0, 0.4), null);
  assert.deepEqual(sample(500), { x: 0, z: 0.82 });
});

test('the player stays inside the ring and the rival moves independently', () => {
  const match = createBoxingMatch(1);
  const start = match.snapshot();
  match.moveTo({ x: 4, z: 4 });
  advance(match, 45);
  const moving = match.snapshot();
  assert.ok(moving.playerPosition.x > start.playerPosition.x);
  assert.ok(moving.playerPosition.z > start.playerPosition.z);
  assert.notDeepEqual(moving.rivalPosition, start.rivalPosition);
  match.moveTo(null);
  advance(match, 10);
  assert.deepEqual(match.snapshot().playerPosition, moving.playerPosition);
  match.moveTo({ x: 4, z: 4 });
  advance(match, 65);
  assert.deepEqual(match.snapshot().playerPosition, { x: 1, z: 0.94 });
});

test('fighters face each other throughout footwork and the opponent windup', () => {
  const match = createBoxingMatch(1);
  const start = match.snapshot();
  match.moveTo({ x: 1, z: 0.77 });
  for (let step = 0; step < 100; step++) {
    match.step();
    const { playerPosition, rivalPosition, playerYaw, rivalYaw } = match.snapshot();
    const dx = playerPosition.x - rivalPosition.x;
    const dz = playerPosition.z - rivalPosition.z;
    const distance = Math.hypot(dx, dz);
    assert.ok(Math.abs(Math.sin(rivalYaw) - dx / distance) < 1e-12);
    assert.ok(Math.abs(Math.cos(rivalYaw) - dz / distance) < 1e-12);
    assert.ok(Math.abs(Math.sin(playerYaw) + dx / distance) < 1e-12);
    assert.ok(Math.abs(Math.cos(playerYaw) + dz / distance) < 1e-12);
  }
  assert.notEqual(match.snapshot().rivalYaw, start.rivalYaw);
});

function cameraFrame(tMs: number, width: number, forward = 0, offset = 0): CameraFrame {
  const point = (x: number, y: number, depth = 0) => ({
    position: { x: x * width + offset, y: y * width }, depth: depth * width, confidence: 1,
  });
  return { aspect: 4 / 3, inferenceMs: 0, sample: { tMs, joints: {
    leftShoulder: point(-0.5, 0), rightShoulder: point(0.5, 0),
    leftElbow: point(-0.65, -0.3), rightElbow: point(0.65, -0.3),
    leftWrist: point(-0.47, 0.12, forward), rightWrist: point(0.47, 0.12),
    leftAnkle: point(-0.32, -1.3), rightAnkle: point(0.32, -1.3),
  } } };
}

test('shared camera frames drive one launch at either distance and clear stale tracking', () => {
  for (const width of [0.14, 0.29]) {
    const motion = createBoxingInput();
    for (let t = 0; t <= 350; t += 50) motion.update(cameraFrame(t, width), t);
    const forward = cameraFrame(400, width, 0.42);
    assert.deepEqual(motion.update(forward, 400).action, { type: 'punch', side: 'left', tMs: 400 });
    const repeated = motion.update(forward, 410);
    assert.equal(repeated.ready, true);
    assert.equal(repeated.action, null);
    const moving = motion.update(cameraFrame(450, width, 0, width * .28), 450);
    assert.ok(moving.position && moving.position.x > 0);
    assert.equal(moving.action, null);
    const stale = motion.update(forward, 630);
    assert.equal(stale.ready, false);
    assert.equal(stale.position, null);
    assert.equal(stale.guard, false);
    const reacquiring = motion.update(cameraFrame(650, width, 0.42), 650);
    assert.equal(reacquiring.ready, false);
    assert.equal(reacquiring.action, null);
  }
});

test('a compact movement can punch with either wrist when the other is outside the camera', () => {
  for (const side of ['left', 'right'] as const) {
    const input = createBoxingInput();
    const read = (time: number, x = 0, y = 0) => {
      const frame = cameraFrame(time, .24);
      const wrist = frame.sample.joints[`${side}Wrist`]!;
      wrist.position.x += x * .24;
      wrist.position.y += y * .24;
      delete frame.sample.joints[side === 'left' ? 'rightWrist' : 'leftWrist'];
      return input.update(frame, time);
    };
    for (let t = 0; t < 200; t += 50) read(t);
    assert.equal(read(200, .02, -.02).action, null);
    const moved = read(250, .14, -.18);
    assert.equal(moved.ready, true);
    assert.deepEqual(moved.action, { type: 'punch', side, tMs: 250 });
    assert.equal(read(300, .18, -.22).action, null);
  }
});

test('the arcade session reports a hit once and starts a clean rematch', () => {
  const session = createBoxingSession();
  const update = (dt: number, nowMs: number, options: Partial<BoxingSessionInput> = {}) =>
    session.update({ dt, nowMs, pose: null, mode: 'keyboard', ...options });
  const windup = update(.1, 0, { action: { type: 'punch', side: 'right' } });
  assert.equal(windup.playerLanded, false);
  assert.equal(windup.snapshot.rival, 100);
  const hit = update(.05, 50);
  assert.equal(hit.playerLanded, true);
  assert.equal(hit.snapshot.rival, 89);
  assert.equal(update(0, 51).playerLanded, false);
  const moving = update(.1, 151, { movement: { x: .5, z: 0 } });
  assert.ok(moving.snapshot.playerPosition.x > 0);
  session.clearInput();
  assert.deepEqual(update(.1, 251).snapshot.playerPosition, moving.snapshot.playerPosition);
  session.reset();
  assert.deepEqual(session.snapshot(), createBoxingMatch().snapshot());
});

test('the rival telegraphs and resolves each defensive state exactly once', () => {
  for (const [defense, expected] of [['none', 86], ['guard', 96], ['dodge', 100]] as const) {
    const match = createBoxingMatch(1);
    advance(match, 57);
    assert.equal(match.snapshot().rivalPhase, 'windup');
    advance(match, 28);
    match.setGuard(defense === 'guard');
    if (defense === 'dodge') match.acceptAction({ type: 'dodge', side: 'right', tMs: 1 });
    advance(match, 14);
    assert.equal(match.snapshot().player, expected);
  }
});

test('a held guard interrupts an unfinished swing and stays active until release', () => {
  const match = createBoxingMatch();
  match.acceptAction({ type: 'punch', side: 'left', tMs: 1 });
  advance(match, 3);
  match.setGuard(true);
  assert.equal(match.snapshot().playerPhase, 'guard');
  advance(match, 12);
  assert.equal(match.snapshot().rival, 100);
  assert.equal(match.snapshot().playerPhase, 'guard');
  match.setGuard(false);
  assert.equal(match.snapshot().playerPhase, 'idle');
});

test('player hit delay, lockout, timeout and frozen result', () => {
  const match = createBoxingMatch(1);
  match.acceptAction({ type: 'punch', side: 'left', tMs: 1 });
  advance(match, 6);
  assert.equal(match.snapshot().rival, 100);
  match.acceptAction({ type: 'dodge', side: 'right', tMs: 2 });
  advance(match, 1);
  assert.equal(match.snapshot().rival, 89);
  match.setGuard(true);
  advance(match, 1800);
  const end = match.snapshot();
  assert.equal(end.elapsed, 30);
  assert.equal(end.result, 'loss');
  advance(match, 100);
  assert.deepEqual(match.snapshot(), end);
});

test('simultaneous zero health draws', () => {
  const match = createBoxingMatch(5);
  for (let tick = 0; tick < 1014; tick++) {
    if ([0, 35, 140, 175, 275, 310, 410, 445, 540, 1007].includes(tick)) {
      match.acceptAction({ type: 'punch', side: 'left', tMs: tick });
    }
    match.step();
  }
  assert.equal(match.snapshot().player, 0);
  assert.equal(match.snapshot().rival, 0);
  assert.equal(match.snapshot().result, 'draw');
});

function frame(tMs: number, extension = 0, tilt = 0, rightExtension = 0): MotionFrame {
  const joint = (x: number, y: number, speed = 0) => ({ position: { x, y }, velocity: { x: speed, y: 0 }, confidence: 1 });
  return {
    tMs,
    tracking: 'ready',
    joints: {
      leftShoulder: joint(-0.5, -tilt), rightShoulder: joint(0.5, tilt),
      leftWrist: joint(-0.5 - extension, 0.2, -Math.sign(extension) * 3),
      rightWrist: joint(0.5 + rightExtension, 0.2, Math.sign(rightExtension) * 3),
    },
  };
}

test('downward and upward punches register during steps without counting shared wrist motion', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  let time = 0;
  function update(left = 0, right = 0) {
    const sample = { ...frame(time += 50), stepping: true };
    sample.joints.leftWrist!.position.y += left;
    sample.joints.rightWrist!.position.y += right;
    sample.joints.leftWrist!.velocity.y = left * 8;
    sample.joints.rightWrist!.velocity.y = right * 8;
    return motion.update(sample).action;
  }
  for (let i = 0; i < 9; i++) update();
  assert.equal(update(-0.27, -0.27), null);
  assert.deepEqual(update(-0.28, -0.08), { type: 'punch', side: 'left', tMs: time });
  assert.equal(update(-0.34, 0), null);
  update();
  assert.deepEqual(update(0.08, 0.28), { type: 'punch', side: 'right', tMs: time });
});

test('raising either bent arm counts once without a wrist flick', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  let time = 0;
  function update(left = 0, right = 0, stepping = false) {
    const sample = { ...frame(time += 50), stepping, armExtension: { left: 0.66, right: 0.66 } };
    sample.joints.leftElbow = { position: { x: -0.5, y: left }, velocity: { x: 0, y: 0.5 }, confidence: 1 };
    sample.joints.rightElbow = { position: { x: 0.5, y: right }, velocity: { x: 0, y: 0.5 }, confidence: 1 };
    sample.joints.leftWrist!.position.y += left;
    sample.joints.rightWrist!.position.y += right;
    return motion.update(sample).action;
  }
  for (let n = 0; n < 9; n++) update();
  assert.deepEqual(update(0.21), { type: 'punch', side: 'left', tMs: time });
  assert.equal(update(0.25), null);
  update();
  assert.equal(update(0.21, 0.21, true), null);
  assert.deepEqual(update(0.03, 0.24, true), { type: 'punch', side: 'right', tMs: time });
});

test('elbow extension helps register a compact wrist motion while stepping', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  let time = 0;
  const update = (extension: number, wrist = 0) => motion.update({
    ...frame(time += 50, wrist), armExtension: { left: extension }, stepping: true,
  }).action;
  for (let i = 0; i < 9; i++) update(0.68);
  assert.equal(update(0.92), null);
  update(0.68);
  assert.deepEqual(update(0.87, 0.14), { type: 'punch', side: 'left', tMs: time });
  assert.equal(update(0.92, 0.15), null);
  update(0.68);
  assert.deepEqual(update(0.87, 0.14), { type: 'punch', side: 'left', tMs: time });
});

test('an inward cross registers with either arm and two closing wrists can still block', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  let time = 0;
  const update = (left = 0, right = 0) => motion.update(frame(time += 50, left, 0, right));
  for (let i = 0; i < 9; i++) update();
  assert.deepEqual(update(-0.5).action, { type: 'punch', side: 'left', tMs: time });
  update();
  assert.deepEqual(update(0, -0.5).action, { type: 'punch', side: 'right', tMs: time });
  update();
  assert.equal(update(-0.43, -0.24).action, null);
  for (let i = 0; i < 3; i++) update(-0.46, -0.46);
  assert.deepEqual(update(-0.46, -0.46), { guard: true, action: null });
});

test('a sideways sweep of either arm registers while stepping', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  let time = 0;
  const update = (left = 0, right = 0) => motion.update({ ...frame(time += 50, left, 0, right), stepping: true }).action;
  for (let i = 0; i < 9; i++) update();
  assert.deepEqual(update(0.3), { type: 'punch', side: 'left', tMs: time });
  assert.equal(update(0.4), null);
  update();
  assert.deepEqual(update(0, 0.3), { type: 'punch', side: 'right', tMs: time });
});

test('a punch takes priority over a step-induced tilt and lands while the player moves', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  for (let t = 0; t <= 400; t += 50) motion.update(frame(t));
  assert.equal(motion.update({ ...frame(450, 0, 0.15), stepping: true }).action, null);
  const { action } = motion.update({ ...frame(500, 0.5, 0.15), stepping: true });
  assert.deepEqual(action, { type: 'punch', side: 'left', tMs: 500 });
  const match = createBoxingMatch(1);
  match.moveTo({ x: 0.5, z: 0.45 });
  match.acceptAction(action!);
  advance(match, 7);
  const state = match.snapshot();
  assert.ok(state.playerPosition.x > 0);
  assert.ok(state.playerPosition.z < 0.82);
  assert.equal(state.rival, 89);
});

test('both fighters miss when the player steps out of the attack lane', () => {
  const match = createBoxingMatch(1);
  advance(match, 57);
  match.moveTo({ x: -1, z: 0.82 });
  advance(match, 28);
  match.acceptAction({ type: 'punch', side: 'left', tMs: 1 });
  advance(match, 7);
  const state = match.snapshot();
  assert.equal(state.player, 100);
  assert.equal(state.rival, 100);
  assert.equal(state.playerImpact, false);
});

test('shifting both wrists dodges in either direction while stepping', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  let time = 0;
  const update = (shift = 0, speed = 0) => {
    const sample = { ...frame(time += 50), stepping: true };
    for (const wrist of [sample.joints.leftWrist!, sample.joints.rightWrist!]) {
      wrist.position.x += shift;
      wrist.velocity.x = speed;
    }
    return motion.update(sample).action;
  };
  for (let i = 0; i < 9; i++) update();
  assert.deepEqual(update(0.3, 2), { type: 'dodge', side: 'right', tMs: time });
  assert.equal(update(0.5, 2), null);
  assert.equal(update(), null);
  assert.deepEqual(update(-0.3, -2), { type: 'dodge', side: 'left', tMs: time });
});

test('a gentle tilt dodges in either direction while stepping', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  let time = 0;
  const update = (tilt = 0) => motion.update({ ...frame(time += 50, 0, tilt), stepping: true }).action;
  for (let i = 0; i < 9; i++) update();
  assert.equal(update(0.09), null);
  assert.deepEqual(update(0.09), { type: 'dodge', side: 'left', tMs: time });
  assert.equal(update(0.09), null);
  update();
  assert.equal(update(-0.09), null);
  assert.deepEqual(update(-0.09), { type: 'dodge', side: 'right', tMs: time });
});

test('either arm can punch forward and an upward punch works without a depth estimate', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  let time = 0;
  function update(left = 0, right = 0) {
    return motion.update({ ...frame(time += 50), forwardReach: { left, right } });
  }
  for (let i = 0; i < 10; i++) update();
  assert.deepEqual(update(0.31).action, { type: 'punch', side: 'left', tMs: time });
  assert.equal(update(0.47).action, null);
  assert.equal(update(0.24).action, null);
  assert.deepEqual(update(0.24, 0.31).action, { type: 'punch', side: 'right', tMs: time });
  update();
  const upward = frame(time += 50);
  upward.joints.leftWrist!.position.y += 0.5;
  upward.joints.leftWrist!.velocity.y = 3;
  assert.deepEqual(motion.update(upward).action, { type: 'punch', side: 'left', tMs: time });
});

test('camera guard, held input, wrist rearm, dodge priority and tracking recovery at 15 and 20 Hz', () => {
  for (const gap of [50, 1000 / 15]) {
    const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
    let time = 0;
    const update = (extension = 0, tilt = 0) => motion.update(frame(time += gap, extension, tilt));
    for (let n = 0; n < 12; n++) update();
    assert.equal(update().guard, false);
    assert.deepEqual(update(0.5), { guard: false, action: { type: 'punch', side: 'left', tMs: time } });
    assert.equal(update(0.5).action, null);
    update();
    assert.equal(update(0.5).action?.type, 'punch');
    update(0, 0.15);
    assert.deepEqual(update(0.5, 0.15).action, { type: 'dodge', side: 'left', tMs: time });
    assert.equal(update(0.5, 0.15).action, null);
    update();
    update(0, -0.15);
    assert.deepEqual(update(0, -0.15).action, { type: 'dodge', side: 'right', tMs: time });
    assert.deepEqual(motion.update({ tMs: time += gap, tracking: 'lost', joints: {} }), { guard: false, action: null });
    assert.equal(update(0.5).action, null);
    time += 200;
    assert.equal(update().guard, false);
  }
});

test('wrists together activate guard without punching, and separation releases it', () => {
  for (const gap of [50, 1000 / 15]) {
    const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
    let time = 0;
    const update = (left = 0, right = 0) => motion.update(frame(time += gap, left, 0, right));
    for (let n = 0; n < 8; n++) update();
    assert.deepEqual(update(-0.4, -0.2), { guard: false, action: null });
    const joinedAt = time + gap;
    while (time < joinedAt + 120) {
      const input = update(-0.47, -0.47);
      assert.equal(input.action, null);
      assert.equal(input.guard, time - joinedAt >= 120);
    }
    assert.equal(update(-0.35, -0.35).guard, true);
    assert.deepEqual(update(0.5, 0.5), { guard: false, action: null });
    update();
    assert.equal(update(0, 0.5).action?.side, 'right');
    update();
    assert.equal(update(0.5).action?.side, 'left');
    update(-0.47, -0.47);
    for (let n = 0; n < 3; n++) update(-0.47, -0.47);
    assert.deepEqual(motion.update({ tMs: time += gap, tracking: 'lost', joints: {} }), { guard: false, action: null });
    assert.equal(update(-0.47, -0.47).guard, false);
  }
});

test('guard accepts stacked wrists and one partly hidden wrist, then clears on tracking loss', () => {
  for (const confidence of [1, 0.4]) {
    const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
    let time = 0;
    for (let i = 0; i < 8; i++) motion.update(frame(time += 50));
    for (let i = 0; i < 4; i++) {
      const sample = frame(time += 50, -0.5, 0, -0.5);
      sample.joints.leftWrist!.position.y += confidence === 1 ? 0.18 : 0.04;
      sample.joints.leftWrist!.confidence = confidence;
      assert.deepEqual(motion.update(sample), { guard: i === 3, action: null });
    }
    const obscured = frame(time += 50, -0.5, 0, -0.5);
    obscured.joints.leftWrist!.confidence = 0.25;
    obscured.joints.rightWrist!.confidence = 0.25;
    assert.deepEqual(motion.update(obscured), { guard: false, action: null });
    assert.equal(motion.update(frame(time += 50)).guard, false);
  }
});

test('holding one wrist with the other hand keeps the guard up until release', () => {
  const motion = createBoxingRecognizer({ swing: { range: 1, referenceSpeed: 2 } });
  for (let t = 0; t < 400; t += 50) motion.update(frame(t));
  for (let t = 400; t <= 2800; t += 50) {
    const holding = frame(t, -.26, 0, -.29);
    holding.joints.leftIndex = { position: { x: .24, y: .2 }, velocity: { x: 0, y: 0 }, confidence: .92 };
    holding.joints.rightWrist!.confidence = t > 650 ? .40 : 1;
    assert.deepEqual(motion.update(holding), { guard: t >= 550, action: null });
  }
  assert.deepEqual(motion.update(frame(2850)), { guard: false, action: null });
});
