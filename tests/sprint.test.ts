import { describe, expect, it } from 'vitest'
import {
  createStrideRecognizer,
  legsVisible,
} from '../src/sports/sprint/motion'
import { createSprintRace } from '../src/sports/sprint/race'
import {
  DEMO_CALIBRATION,
  frameAt,
  legFrameAt,
  legStrideCycle,
  runFrames,
  strideCycle,
} from './fixtures'

describe('createStrideRecognizer', () => {
  it('ignores arm-only pumps and requires legs', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    const left = strideCycle(0, 'left')
    const right = strideCycle(500, 'right')
    const hits = [
      ...runFrames(recognizer.update, left),
      ...runFrames(recognizer.update, right),
    ].filter(Boolean)
    expect(hits).toHaveLength(0)
  })

  it('accepts alternating leg lifts and ignores same-side repeats', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    const left = legStrideCycle(0, 'left')
    const sameLeft = legStrideCycle(250, 'left')
    const right = legStrideCycle(500, 'right')

    const first = runFrames(recognizer.update, left).filter(Boolean)
    const blocked = runFrames(recognizer.update, sameLeft).filter(Boolean)
    const second = runFrames(recognizer.update, right).filter(Boolean)

    expect(first).toHaveLength(1)
    expect(first[0]).toMatchObject({ side: 'left' })
    expect(blocked).toHaveLength(0)
    expect(second).toHaveLength(1)
    expect(second[0]).toMatchObject({ side: 'right' })
  })

  it('does not re-fire while a leg stays high', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    const rise = DEMO_CALIBRATION.swing.range * 0.35
    const speed = DEMO_CALIBRATION.swing.referenceSpeed * 0.65
    const low = 0.82
    const high = low - rise
    const frames = [
      legFrameAt(0, { y: low, vy: 0 }, { y: low, vy: 0 }),
      legFrameAt(50, { y: low, vy: 0 }, { y: low, vy: 0 }),
      legFrameAt(100, { y: high, vy: -speed }, { y: low, vy: 0 }),
      legFrameAt(150, { y: high, vy: -speed }, { y: low, vy: 0 }),
      legFrameAt(200, { y: high, vy: -speed }, { y: low, vy: 0 }),
      legFrameAt(250, { y: high, vy: -speed }, { y: low, vy: 0 }),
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
    const leftPrep = legStrideCycle(0, 'left').slice(0, 2)
    runFrames(recognizer.update, leftPrep)
    expect(
      recognizer.update({
        ...leftPrep[0]!,
        tMs: 100,
        tracking: 'lost',
      }),
    ).toBeNull()

    const hits = runFrames(
      recognizer.update,
      legStrideCycle(200, 'left'),
    ).filter(Boolean)
    expect(hits).toHaveLength(1)
  })

  it.each([15, 20] as const)(
    'emits strides from %s Hz synthetic leg input',
    (hz) => {
      const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
      const left = legStrideCycle(0, 'left', DEMO_CALIBRATION, hz)
      const gap = 1000 / hz
      const rightStart = left[left.length - 1]!.tMs + Math.max(120, gap * 3)
      const right = legStrideCycle(rightStart, 'right', DEMO_CALIBRATION, hz)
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

  it('accepts strides from leg lifts with no wrists', () => {
    const recognizer = createStrideRecognizer(DEMO_CALIBRATION)
    const left = legStrideCycle(0, 'left')
    const right = legStrideCycle(500, 'right')
    const hits = [
      ...runFrames(recognizer.update, left),
      ...runFrames(recognizer.update, right),
    ].filter(Boolean)
    expect(hits).toHaveLength(2)
    expect(hits[0]).toMatchObject({ side: 'left' })
    expect(hits[1]).toMatchObject({ side: 'right' })
  })

  it('reports legsVisible only when ankles/knees are present', () => {
    expect(legsVisible(frameAt(0, { y: 0.5, vy: 0 }, { y: 0.5, vy: 0 }))).toBe(
      false,
    )
    expect(legsVisible(legStrideCycle(0, 'left')[0]!)).toBe(true)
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

  it('loses speed quickly when strides stop', () => {
    const race = createSprintRace()
    race.start()
    race.acceptStride({ side: 'left', tMs: 0 })
    race.acceptStride({ side: 'right', tMs: 180 })
    for (let i = 0; i < 12; i += 1) race.step()
    const moving = race.snapshot().runners[0]!
    expect(moving.speed).toBeGreaterThan(1)

    // ~350 ms with no stride — target already 0 and hard brake engaged.
    for (let i = 0; i < 21; i += 1) race.step()
    const coasting = race.snapshot().runners[0]!
    expect(coasting.speed).toBeLessThan(moving.speed * 0.45)

    // Another ~250 ms — nearly stopped so you must keep striding.
    for (let i = 0; i < 15; i += 1) race.step()
    expect(race.snapshot().runners[0]!.speed).toBeLessThan(0.75)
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
