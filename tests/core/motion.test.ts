import { describe, expect, it } from 'vitest'
import { createGesture } from '../../src/core/motion/gestures'
import { classifyGrip } from '../../src/core/motion/hand'
import type { GripSample } from '../../src/core/motion/hand'
import { createPreparation } from '../../src/core/motion/preparation'
import { createCalibration, createMotionTracker } from '../../src/core/motion/tracking'
import type { Calibration, Launch, Side, Sport, Vec2 } from '../../src/core/motion/types'
import { poseFixture } from './poseFixture'

const ready = { x: 0.26, y: -0.40 }
const drawn = { x: 0.72, y: -0.40 }
const lowered = { x: 0.45, y: -0.63 }

function gripAt(gap: number) {
  const joints = [
    [0, 0], [-0.26, 0.32], [-0.45, 0.66], [-0.51, 0.90], [-0.31 - gap, 1.18],
    [-0.31, 0.91], [-0.31, 1.29], [-0.31, 1.38], [-0.31, 1.18],
    [0, 1], [0, 1.36], [0, 1.41], [0, 1.17],
    [0.29, 0.91], [0.29, 1.24], [0.29, 1.29], [0.29, 1.08],
    [0.54, 0.81], [0.54, 1.08], [0.54, 1.12], [0.54, 0.95],
  ].map(([x, y]) => ({ x, y, z: 0 }))
  return classifyGrip(joints)
}

function train(hz: number, hand: Side, width: number) {
  const engine = createCalibration(hand)
  let t = 50
  let result: Calibration | null = null
  function hold(duration: number, draw: Vec2) {
    for (const end = t + duration; t <= end; t += 1000 / hz) {
      result = engine.update(poseFixture(t, { draw, hand, width }))
    }
  }
  hold(350, ready)
  expect(engine.step()).toBe('ready')
  expect(engine.progress()).toBeGreaterThan(0)
  hold(420, ready)
  expect(engine.step()).toBe('complete')
  expect(result).not.toBeNull()
  return result!
}

function play(hz: number, profile: Calibration, sport: Sport) {
  const tracker = createMotionTracker(profile, sport)
  const gesture = createGesture(sport, profile)
  let t = 50
  let last: ReturnType<typeof tracker.update> | undefined
  let result: ReturnType<typeof gesture.update> | undefined
  const shots: Launch[] = []

  return {
    shots,
    last: () => last,
    result: () => result,
    hold(duration: number, draw: Vec2, missing = false, width = profile.shoulderWidth, depth = 0,
      grip?: GripSample['state'] | ReturnType<typeof classifyGrip>, elbowDepth = 0, fingerX?: number) {
      for (const end = t + duration; t <= end; t += 1000 / hz) {
        const hand = profile.dominantHand
        const pose = poseFixture(t, { draw, hand, width, missing, drawDepth: depth, elbowDepth })
        const wrist = pose.joints[`${hand}Wrist`]
        if (fingerX !== undefined && wrist) {
          pose.joints[`${hand}Index`] = { position: { x: wrist.position.x + width * (fingerX + .028), y: wrist.position.y + width * .14 }, confidence: .98 }
          pose.joints[`${hand}Pinky`] = { position: { x: wrist.position.x + width * (fingerX - .028), y: wrist.position.y + width * .14 }, confidence: .98 }
        }
        last = tracker.update(pose)
        const signal = typeof grip === 'string' ? { state: grip, confidence: 0.97 } : grip
        result = gesture.update(last, signal ? { ...signal, tMs: t, points: [] } : undefined)
        if (result.launch) shots.push(result.launch)
      }
    },
  }
}

describe.each([15, 20])('motion at %i samples/s', hz => {
  it.each(['left', 'right'] as const)('calibrates a %s-handed player at different distances', hand => {
    const close = train(hz, hand, 0.39)
    const far = train(hz, hand, 0.17)
    expect(close.dominantHand).toBe(hand)
    expect(far.shoulderWidth).toBeCloseTo(0.17)
    expect(close.drawRange[1] - close.drawRange[0]).toBeCloseTo(far.drawRange[1] - far.drawRange[0])
    expect(close.swing.range).toBeCloseTo(far.swing.range)
  })

  it('launches once for a deliberate bowling sweep and rejects jitter and flicks', () => {
    const profile = train(hz, 'right', 0.3)
    const input = play(hz, profile, 'bowling')
    input.hold(500, lowered)
    for (let i = 0; i < 8; i++) input.hold(70, { x: lowered.x + 0.05 * (-1) ** i, y: lowered.y - 0.025 })
    const { range } = profile.swing
    input.hold(95, { ...lowered, y: lowered.y - range * 0.28 })
    input.hold(95, { ...lowered, y: lowered.y + range * 0.20 })
    input.hold(450, lowered)
    expect(input.shots).toHaveLength(0)
    input.hold(160, { ...lowered, y: -0.98 })
    input.hold(160, { ...lowered, y: -0.50 })
    input.hold(410, { ...lowered, y: -0.43 })
    expect(input.shots).toHaveLength(1)
    expect(input.shots[0].sport).toBe('bowling')
  })

  it('holds a charged bow steadily and releases once after a deliberate drop', () => {
    const profile = train(hz, 'left', 0.29)
    const input = play(hz, profile, 'archery')
    input.hold(500, ready)
    input.hold(980, drawn)
    expect(input.shots).toHaveLength(0)
    input.hold(150, { ...drawn, y: -0.43 })
    input.hold(150, { ...drawn, y: -0.48 })
    input.hold(600, { ...drawn, y: -0.50 })
    expect(input.shots).toHaveLength(1)
    expect(input.shots[0].sport).toBe('archery')
    expect(input.shots[0].power).toBeGreaterThan(0.8)
  })

  it('recognizes a forward Bowling swing without requiring a large vertical sweep', () => {
    const profile = train(hz, 'right', 0.3)
    const input = play(hz, profile, 'bowling')
    const { range } = profile.swing
    input.hold(600, lowered)
    input.hold(120, lowered, false, 0.3, -range * 0.25)
    input.hold(100, lowered, false, 0.3, range * 0.22)
    input.hold(480, lowered)
    expect(input.shots).toHaveLength(0)
    input.hold(160, lowered, false, 0.3, -range * 1.22)
    input.hold(200, lowered, false, 0.3, range * 0.88)
    input.hold(450, lowered)
    expect(input.shots).toHaveLength(1)
  })

  it.each([-1, 1])('adds a wrist hook to side %i only during the bowling release', side => {
    const profile = train(hz, side < 0 ? 'left' : 'right', .30)
    const input = play(hz, profile, 'bowling')
    const { range } = profile.swing
    const hold = (ms: number, depth: number, fingerX = 0) => input.hold(ms, lowered, false, .30, depth, undefined, 0, fingerX)
    hold(500, 0)
    hold(120, 0, side * .19)
    expect(input.shots).toHaveLength(0)
    hold(150, 0)
    hold(220, -range * 1.25)
    expect(input.result()?.cue).toBe('sweep')
    hold(220, range * .47, side * .19)
    expect(input.shots).toHaveLength(1)
    const shot = input.shots[0]
    expect(shot.sport === 'bowling' && (shot.spin ?? 0) * side).toBeGreaterThan(.30)
  })

  it('does not release on an upward flick during a deep Bowling backswing', () => {
    const profile = train(hz, 'right', 0.3)
    const input = play(hz, profile, 'bowling')
    const { range } = profile.swing
    input.hold(550, lowered)
    input.hold(220, lowered, false, 0.3, -range * 1.22)
    expect(input.result()?.cue).toBe('sweep')
    input.hold(250, { ...lowered, y: lowered.y + 0.20 }, false, 0.3, -range * 1.26)
    expect(input.shots).toHaveLength(0)
    input.hold(200, lowered, false, 0.3, -range * 0.23)
    expect(input.shots).toHaveLength(1)
  })

  it('Bowling loads a deep swing through brief wrist occlusion and releases before the starting plane', () => {
    const profile = train(hz, 'right', 0.3)
    const input = play(hz, profile, 'bowling')
    const { range } = profile.swing
    input.hold(550, lowered)
    input.hold(200, lowered, false, 0.3, -range * 0.62)
    expect(input.result()?.armed).toBe(false)
    input.hold(350, lowered, true, 0.3, -range, undefined, -range * 0.78)
    expect(input.last()).toMatchObject({ tracking: 'acquiring', wristOccluded: true })
    expect(input.shots).toHaveLength(0)
    input.hold(90, lowered, false, 0.3, -range * 0.83)
    expect(input.result()?.cue).toBe('sweep')
    input.hold(200, lowered, false, 0.3, -range * 0.08)
    expect(input.shots).toHaveLength(1)
    expect(input.shots[0].power).toBeGreaterThan(0)
  })

  it('loads on a full backswing and turns a faster forward swing into more power', () => {
    const profile = train(hz, 'right', 0.3)
    const { range } = profile.swing
    function swing(readings: number) {
      const input = play(hz, profile, 'bowling')
      input.hold(550, lowered)
      input.hold(220, { ...lowered, y: lowered.y - range * 1.23 })
      expect(input.result()?.cue).toBe('sweep')
      expect(input.shots).toHaveLength(0)
      let speed = 0
      for (let i = 1; i <= readings && !input.shots.length; i++) {
        input.hold(0, { ...lowered, y: lowered.y + range * (-1.23 + 2.46 * i / readings) })
        speed = Math.max(speed, input.result()?.swingSpeed ?? 0)
      }
      expect(input.shots).toHaveLength(1)
      return { speed, power: input.shots[0].power }
    }
    const slow = swing(11)
    const fast = swing(3)
    expect(fast.speed).toBeGreaterThan(slow.speed)
    expect(fast.power).toBeGreaterThan(slow.power)
  })

  it('fires once on a tracked fist-to-open transition without moving the wrist', () => {
    const profile = train(hz, 'right', 0.30)
    const input = play(hz, profile, 'archery')
    input.hold(600, ready)
    input.hold(700, drawn, false, 0.30, 0, 'open')
    expect(input.shots).toHaveLength(0)
    input.hold(350, drawn, false, 0.30, 0, 'closed')
    input.hold(300, drawn, false, 0.30, 0, 'unknown')
    expect(input.shots).toHaveLength(0)
    input.hold(350, drawn, false, 0.30, 0, 'closed')
    input.hold(420, drawn, false, 0.30, 0, 'open')
    expect(input.shots).toHaveLength(1)
    expect(input.shots[0].sport).toBe('archery')
  })

  it.each(['left', 'right'] as const)('opens a %s-handed pinch from a fully drawn pose without bringing the hands together', hand => {
    const profile = train(hz, hand, 0.3)
    const input = play(hz, profile, 'archery')
    const pinch = gripAt(0.12)
    const released = gripAt(0.39)
    expect(pinch.pinchGap).toBeCloseTo(0.12)
    expect(released.pinchGap).toBeCloseTo(0.39)
    expect(released.state).toBe('closed') // The remaining fingers are curled.
    input.hold(650, drawn, false, 0.3, 0, released)
    expect(input.shots).toHaveLength(0)
    input.hold(330, drawn, false, 0.3, 0, pinch)
    expect(input.result()?.cue).toBe('open')
    input.hold(165, drawn, false, 0.3, 0, gripAt(0.34))
    expect(input.shots).toHaveLength(0)
    input.hold(100, drawn, false, 0.3, 0, 'unknown')
    input.hold(470, { ...drawn, x: 0.28 }, false, 0.3, 0, released)
    expect(input.shots).toHaveLength(1)
    expect(input.shots[0].power).toBeGreaterThan(0.8)
  })

  it('gives Bowling five seconds to aim before a forgiving hold on each delivery', () => {
    const profile = train(hz, 'right', 0.3)
    const tracker = createMotionTracker(profile, 'bowling')
    const preparation = createPreparation('bowling', profile)
    let time = 100
    let guide: ReturnType<typeof preparation.update> | undefined
    function hold(duration: number, pose: Vec2, missing = false) {
      for (const end = time + duration; time <= end; time += 1000 / hz) {
        guide = preparation.update(tracker.update(poseFixture(time, { draw: pose, missing })))
      }
      return guide!
    }
    expect(preparation.view()).toMatchObject({ stage: 'adjust', adjustmentSeconds: 5 })
    const target = preparation.view().target
    expect(target).toEqual(ready)
    const nearEdge = { x: target.x + 0.28, y: target.y }
    expect(hold(800, nearEdge).stage).toBe('adjust')
    const firstAim = preparation.lane()
    expect(firstAim).toBeGreaterThan(0.25)
    preparation.advance(4_999)
    expect(preparation.view().stage).toBe('adjust')
    preparation.clearHold()
    preparation.advance(1)
    expect(preparation.view().stage).toBe('align')
    expect(hold(410, { ...ready, y: ready.y + 0.62 }).stage).toBe('align')
    expect(hold(190, nearEdge).stage).toBe('align')
    for (let i = 0; i < 14; i++) hold(0, { x: nearEdge.x + 0.04 * (-1) ** i, y: nearEdge.y })
    expect(guide?.stage).toBe('armed')
    const otherSide = { ...target, x: target.x - 0.25 }
    expect(hold(540, otherSide).stage).toBe('armed')
    expect(preparation.lane()).toBe(firstAim)
    expect(hold(65, target, true)).toMatchObject({ stage: 'armed', hand: null })
    expect(hold(720, target, true).stage).toBe('align')
    preparation.reset()
    expect(preparation.view()).toMatchObject({ stage: 'adjust', adjustmentSeconds: 5 })
    expect(hold(630, otherSide).stage).toBe('adjust')
    preparation.advance(5000)
    expect(hold(900, otherSide).stage).toBe('armed')
    expect(preparation.lane()).toBeLessThan(-0.25)
  })

  it('arms Archery from the hand hold without a separate countdown', () => {
    const profile = train(hz, 'left', 0.3)
    const tracker = createMotionTracker(profile, 'archery')
    const preparation = createPreparation('archery', profile)
    expect(preparation.view().stage).toBe('align')
    const stages = []
    for (let tMs = 0; tMs < 800; tMs += 1000 / hz) {
      const { stage } = preparation.update(tracker.update(poseFixture(tMs, { hand: 'left' })))
      if (stage === 'armed') stages.push(tMs)
    }
    expect(stages[0]).toBeGreaterThanOrEqual(550)
    expect(stages[0]).toBeLessThan(700)
  })

  it('clears a charged gesture on tracking loss and adapts to a new camera distance', () => {
    const profile = train(hz, 'right', 0.28)
    const input = play(hz, profile, 'archery')
    input.hold(530, ready)
    input.hold(610, drawn)
    input.hold(320, drawn, true)
    expect(input.last()?.tracking).toBe('lost')
    input.hold(570, { ...drawn, y: -0.65 })
    expect(input.shots).toHaveLength(0)
    input.hold(100, ready, false, 0.44)
    expect(input.last()?.rescaling).toBe(true)
    input.hold(620, ready, false, 0.44)
    expect(input.last()?.tracking).toBe('ready')
    expect(input.shots).toHaveLength(0)
    input.hold(600, ready)
    input.hold(550, drawn)
    input.hold(200, { ...drawn, y: -0.61 })
    expect(input.shots).toHaveLength(1)
  })
})
