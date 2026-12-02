import { describe, expect, it } from 'vitest'
import {
  createPlayerLocker,
  handIsRaised,
  relativeLean,
} from '../src/motion/playerLock'
import type { MotionFrame } from '../src/motion/types'
import type { MultiPoseResult, PlayerPose } from '../src/motion/poseTracker'

function frameWith(
  midX: number,
  wristY: number,
  shoulderY = 0.45,
): MotionFrame {
  return {
    tMs: 0,
    tracking: 'ready',
    joints: {
      leftShoulder: {
        position: { x: midX - 0.08, y: shoulderY },
        confidence: 0.9,
        velocity: { x: 0, y: 0 },
      },
      rightShoulder: {
        position: { x: midX + 0.08, y: shoulderY },
        confidence: 0.9,
        velocity: { x: 0, y: 0 },
      },
      rightWrist: {
        position: { x: midX + 0.05, y: wristY },
        confidence: 0.9,
        velocity: { x: 0, y: 0 },
      },
    },
  }
}

function pose(midX: number, wristY: number): PlayerPose {
  const frame = frameWith(midX, wristY)
  return {
    centerX: midX,
    frame,
    overlay: [],
  }
}

function multi(players: PlayerPose[]): MultiPoseResult {
  return {
    tMs: 0,
    tracking: 'ready',
    count: players.length,
    players,
  }
}

describe('playerLock', () => {
  it('detects a raised hand', () => {
    expect(handIsRaised(frameWith(0.3, 0.2))).toBe(true)
    expect(handIsRaised(frameWith(0.3, 0.55))).toBe(false)
  })

  it('claims P1/P2 and keeps identity when order flips', () => {
    const locker = createPlayerLocker()
    const left = pose(0.28, 0.18)
    const right = pose(0.72, 0.2)
    expect(locker.findRaisedHand(multi([left, right]), 0)).toBeTruthy()
    locker.claim(0, left)
    locker.claim(1, right)

    // Swap detection order — still bind by last position / home.
    const bound = locker.bind(multi([right, left]))
    expect(bound.p1?.centerX).toBeCloseTo(0.28, 1)
    expect(bound.p2?.centerX).toBeCloseTo(0.72, 1)
  })

  it('uses relative lean from home so side-by-side players can both move', () => {
    const locker = createPlayerLocker()
    const home = pose(0.3, 0.5)
    const lock = locker.claim(0, home)
    const leaned = frameWith(0.38, 0.5)
    expect(relativeLean(leaned, lock)).toBeGreaterThan(0.2)
  })
})
