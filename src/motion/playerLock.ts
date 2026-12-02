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

/** P1 claims on the left half of the mirrored preview; P2 on the right. */
export const CLAIM_ZONE = {
  p1MaxX: 0.46,
  p2MinX: 0.54,
  minSeparation: 0.18,
} as const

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

/** True when either wrist is clearly raised above the shoulders. */
export function handIsRaised(frame: MotionFrame): boolean {
  const mid = shoulderMid(frame)
  if (!mid) return false
  const wrists = [frame.joints.leftWrist, frame.joints.rightWrist]
  for (const wrist of wrists) {
    if (!wrist || wrist.confidence < 0.35) continue
    // Screen y grows downward — raised hand has smaller y than shoulders.
    if (wrist.position.y < mid.y - 0.16) return true
  }
  return false
}

export function handIsLowered(frame: MotionFrame): boolean {
  return !handIsRaised(frame)
}

/**
 * Court lean relative to the player's claimed home position so two people
 * side-by-side are not stuck on absolute left/right of the frame.
 */
export function relativeLean(frame: MotionFrame, lock: LockedSlot): number {
  const mid = shoulderMid(frame)
  if (!mid) return 0
  const span = Math.max(0.14, lock.shoulderWidth * 2.1)
  return Math.max(-1, Math.min(1, ((mid.x - lock.homeX) / span) * 1.5))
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
   * Match live detections to locked identities by nearest last/home position.
   * Never assigns the same detection to both slots.
   */
  function bind(result: MultiPoseResult): BoundPlayers {
    const available = result.players.map((pose, index) => ({ pose, index }))
    const bound: Array<PlayerPose | null> = [null, null]
    const used = new Set<number>()

    // Score every lock×pose pair, assign greedily best-first to avoid swaps.
    const pairs: Array<{ slot: 0 | 1; index: number; score: number }> = []
    for (const slot of [0, 1] as const) {
      const lock = locks[slot]
      if (!lock) continue
      for (const { pose, index } of available) {
        const mid = shoulderMid(pose.frame) ?? {
          x: pose.centerX,
          y: 0.45,
        }
        const dx = mid.x - lock.lastX
        const dy = mid.y - lock.lastY
        const dist = dx * dx + dy * dy * 0.4
        const homePull = (mid.x - lock.homeX) ** 2 * 0.55
        pairs.push({ slot, index, score: dist + homePull })
      }
    }
    pairs.sort((a, b) => a.score - b.score)

    const slotTaken = new Set<number>()
    for (const pair of pairs) {
      if (used.has(pair.index) || slotTaken.has(pair.slot)) continue
      // Hard reject if absurdly far from home while another pose exists.
      const lock = locks[pair.slot]!
      const pose = result.players[pair.index]!
      const mid = shoulderMid(pose.frame) ?? { x: pose.centerX, y: 0.45 }
      const homeDist = Math.abs(mid.x - lock.homeX)
      if (homeDist > 0.38 && result.players.length >= 2 && pair.score > 0.16) {
        continue
      }
      used.add(pair.index)
      slotTaken.add(pair.slot)
      lock.lastX = lock.lastX * 0.65 + mid.x * 0.35
      lock.lastY = lock.lastY * 0.65 + mid.y * 0.35
      const taggedOverlay = pose.overlay.map((joint) => ({
        ...joint,
        player: pair.slot,
      }))
      bound[pair.slot] = {
        ...pose,
        overlay: taggedOverlay,
      }
    }

    return {
      p1: bound[0],
      p2: bound[1],
      overlay: [...(bound[0]?.overlay ?? []), ...(bound[1]?.overlay ?? [])],
    }
  }

  /**
   * Zone + raised-hand claim.
   * P1 must stand in the left half; P2 in the right half.
   * P2 cannot be near P1's locked position.
   */
  function findRaisedHand(
    result: MultiPoseResult,
    forSlot: 0 | 1,
  ): { pose: PlayerPose; reason?: string } | null {
    const other = locks[forSlot === 0 ? 1 : 0]

    // Need two bodies visible before locking the second player.
    if (forSlot === 1 && result.count < 2) {
      return null
    }

    const candidates = result.players.filter((pose) => {
      if (!handIsRaised(pose.frame)) return false
      const mid = shoulderMid(pose.frame) ?? { x: pose.centerX, y: 0.45 }
      if (forSlot === 0 && mid.x > CLAIM_ZONE.p1MaxX) return false
      if (forSlot === 1 && mid.x < CLAIM_ZONE.p2MinX) return false
      if (other) {
        const dist = Math.hypot(mid.x - other.homeX, mid.y - other.homeY)
        if (dist < CLAIM_ZONE.minSeparation) return false
      }
      return true
    })

    if (candidates.length === 0) return null

    // Prefer the person deepest in their zone (leftmost for P1, rightmost for P2).
    candidates.sort((a, b) =>
      forSlot === 0 ? a.centerX - b.centerX : b.centerX - a.centerX,
    )
    return { pose: candidates[0]! }
  }

  function claimStatus(
    result: MultiPoseResult,
    forSlot: 0 | 1,
  ): string {
    if (result.count === 0) return 'Step into the camera so we can see you.'
    if (forSlot === 1 && result.count < 2) {
      return 'Both people need to be in frame. P1 stay left; P2 stand on the right.'
    }
    const inZone = result.players.filter((pose) => {
      const mid = shoulderMid(pose.frame) ?? { x: pose.centerX, y: 0.45 }
      return forSlot === 0
        ? mid.x <= CLAIM_ZONE.p1MaxX
        : mid.x >= CLAIM_ZONE.p2MinX
    })
    if (inZone.length === 0) {
      return forSlot === 0
        ? 'P1: stand on the LEFT side of the camera view.'
        : 'P2: stand on the RIGHT side of the camera view.'
    }
    const raised = inZone.some((pose) => handIsRaised(pose.frame))
    if (!raised) {
      return forSlot === 0
        ? 'P1 (left): raise one hand high above your head.'
        : 'P2 (right): raise one hand high — P1 keep your hand down.'
    }
    if (forSlot === 1 && locks[0]) {
      const onlyP1Raising = result.players.every((pose) => {
        const mid = shoulderMid(pose.frame) ?? { x: pose.centerX, y: 0.45 }
        if (!handIsRaised(pose.frame)) return true
        return Math.hypot(mid.x - locks[0]!.homeX, mid.y - locks[0]!.homeY) < 0.14
      })
      if (onlyP1Raising) {
        return 'That’s still P1. P1 lower your hand — only P2 on the right should raise.'
      }
    }
    return 'Hold your hand up…'
  }

  return {
    claim,
    clear,
    get,
    bothReady,
    bind,
    findRaisedHand,
    claimStatus,
  }
}

export type PlayerLocker = ReturnType<typeof createPlayerLocker>
