import assert from 'node:assert/strict';
import { test } from 'vitest';
import { createDuel, radius, scoreRound, type DuelInput } from '../src/sports/swordplay/duel.ts';
import { createSwordMotion } from '../src/sports/swordplay/motion.ts';
import type { PoseSample } from '../src/core/motion/types.ts';
import { facesUp } from '../src/core/motion/hand.ts';

const idle: DuelInput = { guard: false };

test('swords knock a fighter back only on contact', () => {
  const duel = createDuel();
  duel.step({ ...idle, swing: 'left' });
  for (let i = 0; i < 10; i++) duel.step(idle);
  assert.equal(duel.view().impact, null);
  const beforeContact = duel.view().red.position.z;
  duel.step(idle);
  assert.equal(duel.view().impact?.kind, 'hit');
  assert.ok(duel.view().red.position.z < beforeContact);
});

test('holding block stops an incoming swing and pushes the attacker back', () => {
  const duel = createDuel();
  for (let i = 0; i < 210 && !duel.view().impact; i++) duel.step({ ...idle, guard: true });
  const state = duel.view();
  assert.equal(state.impact?.kind, 'block');
  assert.equal(state.blue.position.z, 1.06);
  assert.ok(state.red.stagger > 0);
});

test('the rival uses its guard during the duel', () => {
  const duel = createDuel();
  let blocked = false;
  for (let i = 0; i < 360; i++) {
    duel.step(idle);
    blocked ||= duel.view().red.guard;
  }
  assert.ok(blocked);
});

test('the easier rival gives the player time and a visible windup before its first hit', () => {
  const duel = createDuel();
  for (let i = 0; i < 120; i++) duel.step(idle);
  assert.equal(duel.view().red.strike, null);
  for (let i = 0; i < 38; i++) duel.step(idle);
  assert.ok(duel.view().red.strike);
  assert.equal(duel.view().impact, null);
  for (let i = 0; i < 18; i++) duel.step(idle);
  assert.equal(duel.view().impact?.kind, 'hit');
});

test('palm orientation supports either hand and distinguishes palm-up from palm-down', () => {
  const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  points[5] = { x: 0.4, y: 0, z: -1 };
  points[17] = { x: -0.4, y: 0, z: -1 };
  assert.equal(facesUp(points, 'right'), true);
  assert.equal(facesUp(points, 'left'), false);
  [points[5], points[17]] = [points[17], points[5]];
  assert.equal(facesUp(points, 'left'), true);
  assert.equal(facesUp(points, 'right'), false);
});

test('a ring-out freezes the result and the fighter continues falling', () => {
  const duel = createDuel();
  for (let i = 0; i < 1200 && !duel.view().result; i++) duel.step(idle);
  assert.equal(duel.view().result, 'loss');
  assert.ok(duel.view().blue.position.z > radius);
  const endTime = duel.view().time;
  const fall = duel.view().blue.fall;
  for (let i = 0; i < 20; i++) duel.step(idle);
  assert.equal(duel.view().time, endTime);
  assert.ok(duel.view().blue.fall > fall);
});

test('a best-of-three match awards points once per scored round and ignores draws', () => {
  const first = scoreRound({ blue: 0, red: 0 }, 'win');
  assert.deepEqual(first, { blue: 1, red: 0 });
  assert.deepEqual(scoreRound(first, 'draw'), first);
  const second = scoreRound(first, 'loss');
  assert.deepEqual(second, { blue: 1, red: 1 });
  const final = scoreRound(second, 'win');
  assert.deepEqual(final, { blue: 2, red: 1 });
  assert.deepEqual(scoreRound(final, 'loss'), final);
});

test('webcam swings are one-shot and blocking requires fists side by side', () => {
  const motion = createSwordMotion();
  const pose = (tMs: number, right = 0.20, left = -0.20, leftY = -0.1): PoseSample => {
    const point = (x: number, y: number) => ({ position: { x, y }, confidence: 1 });
    return { tMs, joints: {
      leftShoulder: point(-0.1, 0), rightShoulder: point(0.1, 0),
      leftWrist: point(left, leftY), rightWrist: point(right, -0.1),
    } };
  };
  for (let t = 50; t <= 400; t += 50) motion.update(pose(t));
  assert.equal(motion.update(pose(450, 0.13)).input.swing, 'left');
  assert.equal(motion.update(pose(500, 0.22)).input.swing, undefined);
  motion.update(pose(550, 0.015, -0.01));
  motion.update(pose(600, 0.015, -0.01));
  assert.equal(motion.update(pose(650, 0.015, -0.01)).input.guard, true);
  for (let t = 700; t <= 850; t += 50) {
    assert.equal(motion.update(pose(t, 0.015, -0.01, -0.05)).input.guard, false);
  }
  assert.equal(motion.update({ tMs: 900, joints: {} }).input.guard, false);
});
