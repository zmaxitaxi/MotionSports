import { describe, expect, it } from 'vitest'
import type { CameraFrame } from '../../src/core/motion/camera'
import type { Side } from '../../src/core/motion/types'
import { createBaseballMatch, FENCE_Z, PITCHES, SWING_CUE } from '../../src/core/sports/baseball/match'
import { createBattingMotion } from '../../src/core/sports/baseball/motion'

function pose(tMs: number, hand: Side, wrist: number, width = .24): CameraFrame {
  const sign = hand === 'right' ? 1 : -1
  const point = (x: number, y: number) => ({ position: { x: x * width, y: y * width }, confidence: 1 })
  return { aspect: 4 / 3, inferenceMs: 0, sample: { tMs, joints: {
    leftShoulder: point(-.5, 0), rightShoulder: point(.5, 0),
    [`${hand}Wrist`]: point(sign * wrist, .23), [`${hand}Elbow`]: point(sign * (wrist + .15), -.2),
    [hand === 'right' ? 'leftWrist' : 'rightWrist']: point(-sign * .2, .2),
  } } }
}

describe('batting motion', () => {
  it.each(['right', 'left'] as const)('follows the %s wrist through the cross-body swing', hand => {
    for (const width of [.14, .34]) {
      const motion = createBattingMotion(hand)
      const read = (t: number, x: number) => motion.update(pose(t, hand, x, width), t, true)
      expect(read(0, .61).ready).toBe(true)
      expect(read(50, .33).swing).toBe(false)
      expect(read(100, -.36).swing).toBe(true)
      expect(read(100, -.36).swing).toBe(false)
      expect(read(150, -.59).swing).toBe(false)
    }
  })

  it('requires a new stance after an early swing or tracking loss', () => {
    const motion = createBattingMotion('right')
    const read = (t: number, x: number, window: boolean) => motion.update(pose(t, 'right', x), t, window)
    expect(read(0, .61, false).swing).toBe(false)
    expect(read(50, .42, false).swing).toBe(false)
    expect(read(100, -.43, true).swing).toBe(false)
    expect(read(150, .61, true).swing).toBe(false)
    expect(read(200, .34, true).swing).toBe(false)
    expect(motion.update(null, 235, true).tracking).toBe(false)
    expect(read(250, -.42, true).swing).toBe(false)
    expect(read(300, .61, true).swing).toBe(false)
    expect(read(350, .38, true).swing).toBe(false)
    expect(read(400, .34, true).swing).toBe(false)
    expect(read(450, .31, true).swing).toBe(false)
  })
})

describe('baseball batting round', () => {
  it('lets early gestures pass and tracks a timed home run to the wall', () => {
    const match = createBaseballMatch()
    for (let tick = 0; tick < 42; tick++) match.step()
    expect(match.snapshot()).toMatchObject({ phase: 'pitch', pitchesLeft: PITCHES })
    expect(match.swingBat()).toBe(false)
    for (let tick = 0; tick < 80 && match.snapshot().ballT < SWING_CUE; tick++) match.step()
    expect(match.swingBat()).toBe(true)
    expect(match.swingBat()).toBe(false)
    for (let tick = 0; tick < 200 && match.snapshot().phase !== 'celebrate'; tick++) match.step()
    const result = match.snapshot()
    expect(result).toMatchObject({ phase: 'celebrate', score: 100, pitchesLeft: PITCHES - 1, homeRuns: 1, contacted: true, followBall: true })
    expect(result.ball.z).toBeGreaterThanOrEqual(FENCE_Z)
  })

  it('finishes after eight pitches even when the ball passes the plate every time', () => {
    const match = createBaseballMatch()
    for (let tick = 0; tick < 2200 && !match.snapshot().over; tick++) match.step()
    expect(match.snapshot()).toMatchObject({ phase: 'over', score: 0, pitchesLeft: 0, homeRuns: 0 })
    match.reset()
    expect(match.snapshot()).toMatchObject({ phase: 'wait', score: 0, pitchesLeft: PITCHES, homeRuns: 0 })
  })
})
