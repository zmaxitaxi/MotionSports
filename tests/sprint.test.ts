import { describe, expect, it } from 'vitest'
import { createStrideRecognizer } from '../src/sports/sprint/motion'
import { createSprintRace } from '../src/sports/sprint/race'
import {
  DEMO_CALIBRATION,
  frameAt,
  runFrames,
  strideCycle,
} from './fixtures'

describe('createStrideRecognizer', () => {
  it('accepts alternating sides and ignores same-side repeats', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    const left = strideCycle(0, 'left')
    const sameLeft = strideCycle(250, 'left')
    const right = strideCycle(500, 'right')

    const first = runFrames(recognizer.update, left).filter(Boolean)
    const blocked = runFrames(recognizer.update, sameLeft).filter(Boolean)
    const second = runFrames(recognizer.update, right).filter(Boolean)

    expect(first).toHaveLength(1)
    expect(first[0]).toMatchObject({ side: 'left' })
    expect(blocked).toHaveLength(0)
    expect(second).toHaveLength(1)
    expect(second[0]).toMatchObject({ side: 'right' })
  })

  it('does not re-fire while a wrist stays high', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    const rise = DEMO_CALIBRATION.swing.range * 0.4
    const speed = DEMO_CALIBRATION.swing.referenceSpeed * 0.7
    const low = 0.55
    const high = low - rise
    const frames = [
      frameAt(0, { y: low, vy: 0 }, { y: low, vy: 0 }),
      frameAt(50, { y: low, vy: 0 }, { y: low, vy: 0 }),
      frameAt(100, { y: high, vy: -speed }, { y: low, vy: 0 }),
      frameAt(150, { y: high, vy: -speed }, { y: low, vy: 0 }),
      frameAt(200, { y: high, vy: -speed }, { y: low, vy: 0 }),
      frameAt(250, { y: high, vy: -speed }, { y: low, vy: 0 }),
    ]
    const hits = runFrames(recognizer.update, frames).filter(Boolean)
    expect(hits).toHaveLength(1)
  })

  it('rejects a 119 ms gap and accepts 120 ms', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    expect(recognizer.keyStride('left', 0)).toMatchObject({ side: 'left' })
    expect(recognizer.keyStride('right', 119)).toBeNull()

    recognizer.reset()
    expect(recognizer.keyStride('left', 0)).toMatchObject({ side: 'left' })
    expect(recognizer.keyStride('right', 120)).toMatchObject({ side: 'right' })
  })

  it('clears the cadence window after 650 ms and restarts after 651 ms', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    expect(recognizer.keyStride('left', 0)).toMatchObject({ side: 'left' })
    expect(recognizer.keyStride('left', 650)).toBeNull()

    recognizer.reset()
    expect(recognizer.keyStride('left', 0)).toMatchObject({ side: 'left' })
    expect(recognizer.keyStride('left', 651)).toMatchObject({ side: 'left' })
  })

  it('clears detectors on occlusion / lost tracking', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    const rise = DEMO_CALIBRATION.swing.range * 0.4
    const speed = DEMO_CALIBRATION.swing.referenceSpeed * 0.7
    const low = 0.55

    recognizer.update(frameAt(0, { y: low, vy: 0 }, { y: low, vy: 0 }))
    recognizer.update(
      frameAt(
        50,
        { y: low - rise * 0.5, vy: -speed * 0.2 },
        { y: low, vy: 0 },
      ),
    )
    expect(
      recognizer.update(
        frameAt(100, { y: low, vy: 0 }, { y: low, vy: 0 }, 'lost'),
      ),
    ).toBeNull()

    const hits = runFrames(recognizer.update, strideCycle(200, 'left')).filter(
      Boolean,
    )
    expect(hits).toHaveLength(1)
  })

  it.each([15, 20] as const)(
    'emits strides from %s Hz synthetic input',
    (hz) => {
      const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
      const left = strideCycle(0, 'left', DEMO_CALIBRATION, hz)
      const gap = 1000 / hz
      const rightStart = left[left.length - 1]!.tMs + Math.max(120, gap * 3)
      const right = strideCycle(rightStart, 'right', DEMO_CALIBRATION, hz)
      const hits = [
        ...runFrames(recognizer.update, left),
        ...runFrames(recognizer.update, right),
      ].filter(Boolean)
      expect(hits).toHaveLength(2)
    },
  )

  it('ignores OS key repeats', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    expect(recognizer.keyStride('left', 0, false)).toMatchObject({
      side: 'left',
    })
    expect(recognizer.keyStride('right', 200, true)).toBeNull()
  })
})

describe('createSprintRace', () => {
  function driveRace(gapsMs: number[]) {
    const race = createSprintRace()
    race.start()
    let tMs = 0
    let side: 'left' | 'right' = 'left'
    race.acceptStride({ side, tMs })

    let gapIndex = 0
    const maxSteps = 60 * 55
    for (let step = 0; step < maxSteps; step += 1) {
      race.step()
      const snap = race.snapshot()
      if (snap.playerFinished) return snap

      const nextStrideAt = gapsMs[gapIndex]
      if (
        nextStrideAt !== undefined &&
        snap.elapsedMs >= tMs + nextStrideAt
      ) {
        tMs = snap.elapsedMs
        side = side === 'left' ? 'right' : 'left'
        race.acceptStride({ side, tMs })
        gapIndex = Math.min(gapIndex + 1, gapsMs.length - 1)
      }
    }
    return race.snapshot()
  }

  it('replays a deterministic stride sequence with identical results', () => {
    const gaps = Array.from({ length: 140 }, () => 260)
    const first = driveRace(gaps)
    const second = driveRace(gaps)

    expect(first.playerFinished).toBe(true)
    expect(second.playerFinished).toBe(true)
    expect(first.runners[0]!.finishTimeMs).toBeCloseTo(
      second.runners[0]!.finishTimeMs!,
      5,
    )
    expect(first.place).toBe(second.place)
  })

  it('lets a keyboard cadence finish the race', () => {
    const race = createSprintRace()
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    race.start()

    let side: 'left' | 'right' = 'left'
    let nextKeyAt = 0
    for (let step = 0; step < 60 * 50; step += 1) {
      const snap = race.snapshot()
      if (snap.playerFinished) break
      if (snap.elapsedMs >= nextKeyAt) {
        const stride = recognizer.keyStride(side, snap.elapsedMs, false)
        if (stride) race.acceptStride(stride)
        side = side === 'left' ? 'right' : 'left'
        nextKeyAt = snap.elapsedMs + 260
      }
      race.step()
    }

    const finalSnap = race.snapshot()
    expect(finalSnap.playerFinished).toBe(true)
    expect(finalSnap.place).toBeGreaterThanOrEqual(1)
    expect(finalSnap.place).toBeLessThanOrEqual(3)
  })

  it('coasts and slows after 700 ms without a stride', () => {
    const race = createSprintRace()
    race.start()
    race.acceptStride({ side: 'left', tMs: 0 })
    for (let i = 0; i < 30; i += 1) race.step()
    const moving = race.snapshot().runners[0]!
    expect(moving.speed).toBeGreaterThan(1)

    for (let i = 0; i < 60; i += 1) race.step()
    const coasting = race.snapshot().runners[0]!
    expect(coasting.speed).toBeLessThan(moving.speed)
  })

  it('ranks by finish time after the player crosses', () => {
    const race = createSprintRace()
    race.start()
    let t = 0
    let side: 'left' | 'right' = 'left'
    for (let i = 0; i < 120; i += 1) {
      race.acceptStride({ side, tMs: t })
      for (let s = 0; s < 8; s += 1) race.step()
      t = race.snapshot().elapsedMs
      side = side === 'left' ? 'right' : 'left'
      if (race.snapshot().playerFinished) break
    }
    const snap = race.snapshot()
    expect(snap.playerFinished).toBe(true)
    expect(snap.place).toBe(1)
  })

  it('supports same-Mac versus with two human cadence tracks', () => {
    const race = createSprintRace({ mode: 'versus' })
    race.start()
    let t = 0
    let side: 'left' | 'right' = 'left'
    for (let i = 0; i < 160; i += 1) {
      race.acceptStride({ side, tMs: t }, 'player')
      race.acceptStride({ side, tMs: t + 5 }, 'player2')
      for (let s = 0; s < 6; s += 1) race.step()
      t = race.snapshot().elapsedMs
      side = side === 'left' ? 'right' : 'left'
      if (race.snapshot().humansFinished) break
    }
    const snap = race.snapshot()
    expect(snap.mode).toBe('versus')
    expect(snap.playerFinished).toBe(true)
    expect(snap.player2Finished).toBe(true)
    expect(snap.humansFinished).toBe(true)
    expect(snap.runners.filter((runner) => runner.human)).toHaveLength(2)
  })
})

it.each(['solo', 'versus'] as const)('finishes every Hard %s CPU inside 11 seconds', mode => {
  const race = createSprintRace({ mode, difficulty: 'Hard' })
  race.start()
  for (let tick = 0; tick < 11 * 60; tick++) race.step()
  const rivals = race.snapshot().runners.filter(runner => !runner.human)
  expect(rivals).toHaveLength(mode === 'solo' ? 2 : 1)
  for (const rival of rivals) {
    expect(rival.distance).toBe(200)
    expect(rival.finishTimeMs).toBeGreaterThan(0)
    expect(rival.finishTimeMs).toBeLessThanOrEqual(11000)
  }
})

it('lets a sustained fast cadence beat both Hard rivals while a slower cadence trails them', () => {
  for (const [strideTicks, expectedPlace] of [[12, 1], [20, 3]] as const) {
    const race = createSprintRace({ difficulty: 'Hard' })
    race.start()
    for (let tick = 0; tick < 1200; tick++) {
      if (tick % strideTicks === 0) {
        const side = tick % (2 * strideTicks) === 0 ? 'left' : 'right'
        race.acceptStride({ side, tMs: tick * 1000 / 60 })
      }
      race.step()
    }
    const result = race.snapshot()
    expect(result.playerFinished).toBe(true)
    expect(result.place).toBe(expectedPlace)
    for (const rival of result.runners.filter(runner => !runner.human)) {
      expect(rival.finishTimeMs).toBeGreaterThan(0)
      expect(rival.finishTimeMs).toBeLessThan(11000)
    }
  }
})
