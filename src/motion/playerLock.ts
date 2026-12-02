import type { MotionFrame } from './types'
import type { MultiPoseResult, OverlayJoint, PlayerPose } from './poseTracker'

export type LockedSlot = {
  slot: 0 | 1
  label: 'P1' | 'P2'
  /** Mirrored preview shoulder midpoint when claimed. */
  homeX: number
  homeY: number
  shoulderWidth: number
  lastX: number
  lastY: number
  color: string
}

export type BoundPlayers = {
  p1: PlayerPose | null
  p2: PlayerPose | null
  overlay: OverlayJoint[]
}

function shoulderMid(frame: MotionFrame): { x: number; y: number } | null {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs || ls.confidence < 0.25 || rs.confidence < 0.25) return null
  return {
    x: (ls.position.x + rs.position.x) / 2,
    y: (ls.position.y + rs.position.y) / 2,
  }
}

function shoulderWidth(frame: MotionFrame): number {
  const ls = frame.joints.leftShoulder
  const rs = frame.joints.rightShoulder
  if (!ls || !rs) return 0.2
  return Math.max(
    0.08,
    Math.hypot(ls.position.x - rs.position.x, ls.position.y - rs.position.y),
  )
}

/** True when either wrist is clearly raised above the shoulders (Kinect-style claim). */
export function handIsRaised(frame: MotionFrame): boolean {
  const mid = shoulderMid(frame)
  if (!mid) return false
  const wrists = [frame.joints.leftWrist, frame.joints.rightWrist]
  for (const wrist of wrists) {
    if (!wrist || wrist.confidence < 0.3) continue
    // Screen y grows downward — raised hand has smaller y than shoulders.
    if (wrist.position.y < mid.y - 0.12) return true
  }
  return false
}

/**
 * Court lean relative to the player's claimed home position so two people
 * side-by-side are not stuck on absolute left/right of the frame.
 */
export function relativeLean(frame: MotionFrame, lock: LockedSlot): number {
  const mid = shoulderMid(frame)
  if (!mid) return 0
  const span = Math.max(0.12, lock.shoulderWidth * 1.8)
  return Math.max(-1, Math.min(1, ((mid.x - lock.homeX) / span) * 1.35))
}

export function createPlayerLocker() {
  const locks: Array<LockedSlot | null> = [null, null]

  function claim(slot: 0 | 1, pose: PlayerPose): LockedSlot {
    const mid = shoulderMid(pose.frame) ?? { x: pose.centerX, y: 0.45 }
    const lock: LockedSlot = {
      slot,
      label: slot === 0 ? 'P1' : 'P2',
      homeX: mid.x,
      homeY: mid.y,
      shoulderWidth: shoulderWidth(pose.frame),
      lastX: mid.x,
      lastY: mid.y,
      color: slot === 0 ? '#4ea1ff' : '#ff8a3d',
    }
    locks[slot] = lock
    return lock
  }

  function clear() {
    locks[0] = null
    locks[1] = null
  }

  function get(slot: 0 | 1): LockedSlot | null {
    return locks[slot]
  }

  function bothReady(): boolean {
    return Boolean(locks[0] && locks[1])
  }

  /**
   * Match live detections to locked identities by nearest last position
   * (not raw left/right sort), then tag overlays with the locked slot.
   */
  function bind(result: MultiPoseResult): BoundPlayers {
    const available = [...result.players]
    const bound: Array<PlayerPose | null> = [null, null]

    for (const slot of [0, 1] as const) {
      const lock = locks[slot]
      if (!lock || available.length === 0) continue

      let bestIndex = 0
      let bestScore = Number.POSITIVE_INFINITY
      for (let i = 0; i < available.length; i += 1) {
        const pose = available[i]!
        const mid = shoulderMid(pose.frame) ?? {
          x: pose.centerX,
          y: 0.45,
        }
        const dx = mid.x - lock.lastX
        const dy = mid.y - lock.lastY
        const dist = dx * dx + dy * dy * 0.35
        // Soft preference to stay near home so players don't swap when crossing.
        const homePull = (mid.x - lock.homeX) ** 2 * 0.25
        const score = dist + homePull
        if (score < bestScore) {
          bestScore = score
          bestIndex = i
        }
      }

      // Reject absurd snaps (other person across the room).
      if (bestScore > 0.22 && available.length > 1) {
        // Still take nearest — better than dropping input entirely.
      }

      const chosen = available.splice(bestIndex, 1)[0]!
      const mid = shoulderMid(chosen.frame) ?? {
        x: chosen.centerX,
        y: 0.45,
      }
      // Smooth tracking so brief glitches don't flip identity.
      lock.lastX = lock.lastX * 0.72 + mid.x * 0.28
      lock.lastY = lock.lastY * 0.72 + mid.y * 0.28

      const taggedOverlay = chosen.overlay.map((joint) => ({
        ...joint,
        player: slot,
      }))
      bound[slot] = {
        ...chosen,
        overlay: taggedOverlay,
        frame: chosen.frame,
      }
    }

    const overlay = [
      ...(bound[0]?.overlay ?? []),
      ...(bound[1]?.overlay ?? []),
    ]

    return { p1: bound[0], p2: bound[1], overlay }
  }

  /**
   * During claim, pick the person currently raising a hand who is not
   * already locked as the other slot.
   */
  function findRaisedHand(result: MultiPoseResult, forSlot: 0 | 1): PlayerPose | null {
    const other = locks[forSlot === 0 ? 1 : 0]
    const candidates = result.players.filter((pose) => {
      if (!handIsRaised(pose.frame)) return false
      if (!other) return true
      const mid = shoulderMid(pose.frame) ?? { x: pose.centerX, y: 0.45 }
      const dist = Math.hypot(mid.x - other.lastX, mid.y - other.lastY)
      return dist > 0.12
    })
    if (candidates.length === 0) return null
    // Prefer the most centered raised candidate for that claim step.
    candidates.sort((a, b) => Math.abs(a.centerX - 0.5) - Math.abs(b.centerX - 0.5))
    return candidates[0] ?? null
  }

  return { claim, clear, get, bothReady, bind, findRaisedHand }
}

export type PlayerLocker = ReturnType<typeof createPlayerLocker>
