import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adaptPose } from '../../src/core/motion/camera'
import type { CameraFrame } from '../../src/core/motion/camera'
import type { Side } from '../../src/core/motion/types'
import { personalBest, savePersonalBest, sprintRecord } from '../../src/core/shared/records'
import { createArcadeEngine } from '../../src/core/sports/arcade/engine'
import type { ArcadeEngine, ArcadeSnapshot, ArcadeSport } from '../../src/core/sports/arcade/engine'
import { createSprintMotion } from '../../src/core/sports/sprint/motion'

const STEP = 1 / 60

type Pose = {
  leg?: Side; lift?: number; arms?: Side; pump?: number
  swing?: { hand: Side; travel: number; depth?: number; confidence?: number }
}

function cameraFrame(tMs: number, pose: Pose = {}): CameraFrame {
  const width = 0.13
  const { leg, lift = 0, arms, pump = 0, swing } = pose
  const arm = (side: Side) => arms === side ? pump : 0
  const foot = (side: Side) => leg === side ? lift : 0
  const swingTravel = (side: Side) => swing?.hand === side ? swing.travel : 0
  const swingDepth = (side: Side) => swing?.hand === side ? swing.depth ?? 0 : 0
  const confidence = (side: Side) => swing?.hand === side ? swing.confidence ?? 0.98 : 0.98
  const point = (x: number, y: number, depth = 0, confidence = 0.98) => ({
    position: { x: x * width, y: y * width }, confidence, depth: depth * width,
  })
  return {
    aspect: 4 / 3, inferenceMs: 0,
    sample: { tMs, joints: {
      leftShoulder: point(-0.5, 1.05), rightShoulder: point(0.5, 1.05),
      leftHip: point(-0.38, 0), rightHip: point(0.38, 0),
      leftKnee: point(-0.38, -1.35 + foot('left') * 0.85),
      rightKnee: point(0.38, -1.35 + foot('right') * 0.85),
      leftAnkle: point(-0.38, -2.65 + foot('left')),
      rightAnkle: point(0.38, -2.65 + foot('right')),
      leftElbow: point(-0.68 + swingTravel('left') * 0.5, 0.45, swingDepth('left') * 0.58),
      rightElbow: point(0.68 - swingTravel('right') * 0.5, 0.45, swingDepth('right') * 0.58),
      leftWrist: point(-0.9 + swingTravel('left'), 0.22 + arm('left'), swingDepth('left'), confidence('left')),
      rightWrist: point(0.9 - swingTravel('right'), 0.22 + arm('right'), swingDepth('right'), confidence('right')),
    } },
  }
}

function state<T extends ArcadeSport>(engine: ArcadeEngine, sport: T) {
  const snapshot = engine.snapshot()
  if (snapshot.sport !== sport) throw new Error(`Expected ${sport} snapshot`)
  return snapshot as Extract<ArcadeSnapshot, { sport: T }>
}

function stat(snap: ArcadeSnapshot, label: string) {
  return snap.stats.find(item => item.label === label)?.value
}

function tap(engine: ArcadeEngine, code: string) {
  engine.key(code, true)
  engine.key(code, false)
}

function keyboard(engine: ArcadeEngine, ticks: number) {
  for (let index = 0; index < ticks; index++) engine.update(STEP, null, 'keyboard')
}

function webcam(engine: ArcadeEngine, sampleHz = 20, adjust?: (frame: CameraFrame) => void) {
  let index = 0
  let latest: CameraFrame | null = null
  const sampleEvery = 60 / sampleHz
  return (ticks: number, pose: Pose | ((localIndex: number) => Pose) = {}) => {
    for (let localIndex = 0; localIndex < ticks; localIndex++, index++) {
      if (index % sampleEvery === 0) {
        latest = cameraFrame(index * STEP * 1000, typeof pose === 'function' ? pose(localIndex) : pose)
        adjust?.(latest)
      }
      engine.update(STEP, latest, 'camera')
    }
  }
}

function workout(index: number, strideTicks = 21): Pose {
  const phase = index / strideTicks
  const side = Math.floor(phase) % 2 === 0 ? 'left' : 'right'
  const other = side === 'left' ? 'right' : 'left'
  const signal = Math.sin((phase % 1) * Math.PI)
  return { leg: side, lift: signal * 0.66, arms: other, pump: signal * 0.62 }
}

function upperBodyOnly(frame: CameraFrame) {
  for (const side of ['left', 'right'] as const) {
    delete frame.sample.joints[`${side}Hip`]
    delete frame.sample.joints[`${side}Knee`]
    delete frame.sample.joints[`${side}Ankle`]
  }
}

function until(test: () => boolean, advance: () => void, limit: number) {
  for (let tick = 0; tick < limit && !test(); tick++) advance()
  expect(test()).toBe(true)
}

beforeEach(() => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
})

afterEach(() => vi.unstubAllGlobals())

describe('shared pose capture', () => {
  it('adds knees and ankles in the shared mirrored camera coordinates', () => {
    const landmarks = Array.from({ length: 29 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }))
    landmarks[25] = { x: 0.25, y: 0.75, z: -0.2, visibility: 0.75 }
    landmarks[28] = { x: 0.75, y: 0.875, z: 0, visibility: 0.85 }
    const pose = adaptPose(landmarks, 50, 1.5)
    expect(pose.joints.leftKnee).toMatchObject({ position: { x: 0.375, y: -0.25 }, confidence: 0.75 })
    expect(pose.joints.rightAnkle).toMatchObject({ position: { x: -0.375, y: -0.375 }, confidence: 0.85 })
    expect(pose.joints.rightWrist?.position).toEqual({ x: 0, y: 0 })
  })
})

describe('Sprint', () => {
  function keyboardRace(engine: ArcadeEngine, strideGaps: number[]) {
    engine.start()
    let stride = 0
    let next = 0
    for (let tick = 0; tick < 3600 && !engine.snapshot().finished; tick++) {
      if (tick === next) {
        tap(engine, stride % 2 === 0 ? 'KeyA' : 'KeyD')
        next += strideGaps[stride % strideGaps.length]
        stride++
      }
      keyboard(engine, 1)
    }
    const result = state(engine, 'sprint')
    expect(result.finished).toBe(true)
    expect(result.runners[0].distance).toBe(200)
    return result
  }

  it.each([15, 20])('can beat the Hard field with fast alternating camera strides at %i Hz', hz => {
    const engine = createArcadeEngine('sprint', 'right', 'Fast runner')
    engine.start('Hard')
    const advance = webcam(engine, hz)
    // One alternating stride every twelve simulation ticks (200 ms).
    advance(660, tick => workout(tick, 12))
    const result = state(engine, 'sprint')
    expect(result.finished).toBe(true)
    expect(stat(result, 'Place')).toBe('1 / 3')
    expect(result.elapsed).toBeLessThan(10.11)
  })

  it('records completed races, preserves faster times and keeps existing sport records', () => {
    savePersonalBest('Casey', 'bowling', 123)
    const engine = createArcadeEngine('sprint', 'right', 'Casey')
    const fresh = engine.snapshot()
    keyboard(engine, 60)
    expect(engine.snapshot()).toEqual(fresh)
    const fast = keyboardRace(engine, [17])
    expect(stat(fast, 'Consistency')).toBe('100%')
    expect(stat(fast, 'Place')).toBe('1 / 3')
    keyboard(engine, 120)
    expect(engine.snapshot()).toEqual(fast)

    const restarted = createArcadeEngine('sprint', 'left', ' ＣＡＳＥＹ ')
    expect(stat(restarted.snapshot(), 'Best')).toBe(fast.headline)
    const irregular = keyboardRace(restarted, [13, 36, 28, 19])
    expect(irregular.elapsed).toBeGreaterThan(fast.elapsed)
    expect(Number.parseInt(stat(irregular, 'Consistency')!, 10)).toBeLessThan(85)
    expect(stat(irregular, 'Best')).toBe(fast.headline)
    const record = sprintRecord('Casey')
    expect(record).toMatchObject({ races: 2, last: { timeMs: Math.round(irregular.elapsed * 1000) } })
    expect(record?.best.consistency).toBeCloseTo(1)
    expect(personalBest('Casey', 'bowling')).toBe(123)
    expect(sprintRecord('Another player')).toBeNull()
  })

  it('keeps the best time for rematches with storage unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') } })
    const engine = createArcadeEngine('sprint', 'right', 'Guest')
    const one = keyboardRace(engine, [20])
    expect(stat(one, 'Best')).toBe(one.headline)
    expect(stat(keyboardRace(engine, [24]), 'Best')).toBe(one.headline)
  })

  it.each([15, 20])('keeps running at %i Hz after the lower body leaves the frame', hz => {
    const engine = createArcadeEngine('sprint', 'right', 'Camera runner')
    engine.start()
    let showLegs = true
    const advance = webcam(engine, hz, frame => {
      if (!showLegs) upperBodyOnly(frame)
    })
    advance(30)
    advance(168, workout)
    const before = state(engine, 'sprint').runners[0]
    expect(before.speed).toBeGreaterThan(8)

    showLegs = false
    advance(84, index => workout(index + 168))
    const after = state(engine, 'sprint').runners[0]
    expect(after.speed).toBeGreaterThan(8)
    expect(after.distance - before.distance).toBeGreaterThan(12)

    advance(1100, index => workout(index + 252))
    const result = state(engine, 'sprint')
    expect(result.finished).toBe(true)
    expect(result.elapsed).toBeLessThan(20)
    expect(Number.parseInt(stat(result, 'Consistency')!, 10)).toBeGreaterThan(80)
  })

  it('tracks each wrist independently and counts a held arm only once', () => {
    const motion = createSprintMotion()
    const update = (tMs: number, pose?: Pose, occluded?: Side) => {
      const frame = cameraFrame(tMs, pose)
      upperBodyOnly(frame)
      if (occluded) delete frame.sample.joints[`${occluded}Wrist`]
      return motion(frame, 0.05).stride?.side
    }
    expect(update(0)).toBeUndefined()
    expect(update(50)).toBeUndefined()
    expect(update(100, { arms: 'left', pump: 0.5 }, 'right')).toBe('left')
    for (const tMs of [150, 200, 250]) expect(update(tMs, { arms: 'left', pump: 0.5 })).toBeUndefined()
    expect(update(300)).toBeUndefined()
    expect(update(350, { arms: 'left', pump: 0.5 })).toBeUndefined()
    expect(update(400, { arms: 'right', pump: 0.5 }, 'left')).toBe('right')
  })

  it.each([
    { gap: 119, next: 'right', accepts: false },
    { gap: 120, next: 'right', accepts: true },
    { gap: 650, next: 'left', accepts: false },
    { gap: 651, next: 'left', accepts: true },
  ] as const)('applies the teammate cadence rule at a $gap ms gap with the $next wrist', ({ gap, next, accepts }) => {
    const motion = createSprintMotion()
    motion(cameraFrame(0), 0.05)
    motion(cameraFrame(50), 0.05)
    expect(motion(cameraFrame(100, { arms: 'left', pump: 0.5 }), 0.05).stride?.side).toBe('left')
    for (let tMs = 150; tMs < 100 + gap; tMs += 50) motion(cameraFrame(tMs), 0.05)
    const sample = motion(cameraFrame(100 + gap, { arms: next, pump: 0.5 }), 0.05)
    expect(sample.stride?.side === next).toBe(accepts)
  })

  it('slows on stale camera frames and resumes with the first new pump', () => {
    const engine = createArcadeEngine('sprint', 'right', 'Camera runner')
    engine.start()
    const sample = (tMs: number, pose?: Pose) => cameraFrame(tMs, pose)
    engine.update(STEP, sample(0), 'camera')
    engine.update(STEP, sample(50), 'camera')
    const heldPose = sample(100, { arms: 'left', pump: 0.5 })
    engine.update(STEP, heldPose, 'camera')
    expect(state(engine, 'sprint').runners[0].speed).toBeGreaterThan(8)

    for (let index = 0; index < 180; index++) engine.update(STEP, heldPose, 'camera')
    expect(state(engine, 'sprint').runners[0].speed).toBe(0)
    expect(state(engine, 'sprint').tracking).toContain('in view')

    engine.update(STEP, sample(3200), 'camera')
    engine.update(STEP, sample(3250), 'camera')
    engine.update(STEP, sample(3300, { arms: 'left', pump: 0.5 }), 'camera')
    expect(state(engine, 'sprint').runners[0].speed).toBeGreaterThan(8)
  })

  it('ignores a held A key and repeated same-side keyboard presses', () => {
    const engine = createArcadeEngine('sprint', 'right', 'Keyboard runner')
    engine.start()
    for (let tick = 0; tick < 240; tick++) {
      if (tick % 60 === 0) engine.key('KeyA', false)
      engine.key('KeyA', true)
      keyboard(engine, 1)
    }
    const player = state(engine, 'sprint').runners[0]
    expect(player.distance).toBeGreaterThan(1)
    expect(player.distance).toBeLessThan(25)
    expect(player.speed).toBe(0)
    expect(stat(engine.snapshot(), 'Races')).toBe('0')
  })
})

describe('Table Tennis', () => {
  it.each([
    { at: -0.54, label: 'Slow', trail: 'slow' },
    { at: -0.94, label: 'Green', trail: 'green' },
    { at: -1.13, label: 'Slam', trail: 'slam' },
  ])('grades a swing at $at m as $label and colors its flight', ({ at, label, trail }) => {
    const engine = createArcadeEngine('table-tennis', 'right', 'Keyboard player')
    const snap = () => state(engine, 'table-tennis')
    engine.start()
    until(() => !!snap().target && snap().ball.z <= at, () => keyboard(engine, 1), 155)
    expect(snap().bodyX).toBeCloseTo(snap().target!.x, 1)
    tap(engine, 'Space')
    keyboard(engine, 1)
    expect(snap().swing).toBeGreaterThan(0.9)
    until(() => stat(snap(), 'Rally') === '1', () => keyboard(engine, 1), 40)
    expect(stat(snap(), 'Shot')).toBe(label)
    expect(snap().target).toBeNull()
    expect(snap().swing).toBeGreaterThan(0)
    keyboard(engine, 6)
    expect(snap().flightTrail).toMatchObject({ quality: trail })
    expect(snap().flightTrail?.points).toHaveLength(6)
    if (trail === 'slow') {
      until(() => snap().flightTrail?.quality === 'slam', () => keyboard(engine, 1), 100)
      expect(snap().target).toBeNull()
    }
  })

  it('swings visibly when too early and gives the rival the point on a miss', () => {
    const engine = createArcadeEngine('table-tennis', 'right', 'Early swing')
    const snap = () => state(engine, 'table-tennis')
    engine.start()
    until(() => !!snap().target, () => keyboard(engine, 1), 120)
    expect(snap().target?.inTime).toBe(false)
    tap(engine, 'Space')
    keyboard(engine, 1)
    expect(snap().swing).toBeGreaterThan(0.9)
    expect(stat(snap(), 'Shot')).toBe('Miss')
    until(() => snap().headline === '0 – 1', () => keyboard(engine, 1), 100)
  })

  it.each([
    { hand: 'right', direction: 'across' },
    { hand: 'left', direction: 'downward' },
    { hand: 'left', direction: 'forward' },
  ] as const)('returns a small $direction swing with the $hand hand and only upper-body landmarks', ({ hand, direction }) => {
    const engine = createArcadeEngine('table-tennis', hand, 'Camera player')
    const snap = () => state(engine, 'table-tennis')
    engine.start()
    let hideWrist = false
    const advance = webcam(engine, 15, frame => {
      upperBodyOnly(frame)
      if (hideWrist) delete frame.sample.joints[`${hand}Wrist`]
    })
    until(() => snap().tracking === 'Swing now', () => advance(1), 160)
    expect(snap().target?.inTime).toBe(true)
    hideWrist = true
    advance(4)
    expect(snap().tracking).toBe('Swing now')
    hideWrist = false
    const stroke: Pose = {
      arms: hand, pump: direction === 'downward' ? -0.14 : 0,
      swing: { hand, travel: direction === 'across' ? 0.145 : 0, depth: direction === 'forward' ? 0.20 : 0, confidence: 0.53 },
    }
    advance(5, stroke)
    expect(snap().swing).toBeGreaterThan(0.75)
    until(() => stat(snap(), 'Rally') === '1', () => advance(1, stroke), 30)
    expect(snap().swing).toBeGreaterThan(0)
  })

  it('ignores the other hand and recognizes a quick backhand from across the chest', () => {
    const engine = createArcadeEngine('table-tennis', 'left', 'Camera player')
    const snap = () => state(engine, 'table-tennis')
    engine.start()
    const advance = webcam(engine, 20, upperBodyOnly)
    const windup = { hand: 'left' as const, travel: 1.23 }
    until(() => snap().tracking === 'Swing now', () => advance(1, { swing: windup }), 140)
    advance(5, index => ({ swing: windup, arms: 'right', pump: 0.15 * (index + 1) }))
    expect(snap().swing).toBe(0)
    advance(5, { swing: { hand: 'left', travel: 1.04 } })
    expect(snap().tracking).toBe('Backhand')
    until(() => stat(snap(), 'Rally') === '1', () => advance(1, { swing: { hand: 'left', travel: 1.04 } }), 15)
  })

  it('finishes a first-to-seven match and remains frozen until a rematch', () => {
    const engine = createArcadeEngine('table-tennis', 'right', 'Spectator')
    engine.start()
    keyboard(engine, 2400)
    expect(engine.snapshot()).toMatchObject({ finished: true, headline: '0 – 7' })
    const final = engine.snapshot()
    tap(engine, 'Space')
    keyboard(engine, 60)
    expect(engine.snapshot()).toEqual(final)
    engine.start()
    expect(engine.snapshot()).toMatchObject({ finished: false, headline: '0 – 0', bodyX: 0 })
  })

  it('can win a complete first-to-seven match with Space alone', () => {
    const engine = createArcadeEngine('table-tennis', 'right', 'Keyboard player')
    const snap = () => state(engine, 'table-tennis')
    engine.start()
    for (let tick = 0; tick < 6000 && !snap().finished; tick++) {
      const current = snap()
      if (current.target?.perfect && current.swing === 0) tap(engine, 'Space')
      keyboard(engine, 1)
    }
    expect(snap().finished).toBe(true)
    expect(stat(snap(), 'Winner')).toBe('You')
  })
})
