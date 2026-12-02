import type { Difficulty } from '../../shared/difficulty'
import type { CameraFrame } from '../../motion/camera'
import { clamp } from '../../motion/types'
import { createBoxingInput } from './input'
import { BOXING_STEP, createBoxingMatch } from '../../../sports/boxing/match'
import type { BoxingAction, BoxingSnapshot, RingPosition } from '../../../sports/boxing/match'
import type { Calibration } from '../../../sports/boxing/motion'

export type BoxingSessionInput = {
  /** Elapsed play time in seconds. */
  dt: number
  /** Same clock as the camera sample timestamp. */
  nowMs: number
  mode: 'camera' | 'keyboard'
  pose: CameraFrame | null
  /** Keyboard direction in ring coordinates. Positive x is right, positive z is back. */
  movement?: RingPosition
  guard?: boolean
  /** One discrete button or key press. */
  action?: Omit<BoxingAction, 'tMs'>
}

export type BoxingSessionUpdate = {
  snapshot: BoxingSnapshot
  tracking: string
  trackingReady: boolean
  playerLanded: boolean
  rivalLanded: boolean
}

export function createBoxingSession(calibration?: Calibration) {
  const input = createBoxingInput(calibration)
  let match = createBoxingMatch()
  let inputMode: BoxingSessionInput['mode'] | null = null
  let accumulator = 0

  function clearInput() {
    input.reset()
    match.moveTo(null)
    match.setGuard(false)
  }

  return {
    snapshot: () => match.snapshot(),
    reset(difficulty: Difficulty = 'Medium') {
      match = createBoxingMatch(1, difficulty)
      accumulator = 0
      inputMode = null
      clearInput()
    },
    clearInput,
    update({ dt, nowMs, mode, pose, movement, guard, action }: BoxingSessionInput): BoxingSessionUpdate {
      if (inputMode !== mode) clearInput()
      inputMode = mode
      const reading = mode === 'camera' ? input.update(pose, nowMs) : null
      let target = reading?.position ?? null
      if (mode === 'keyboard' && movement && (movement.x || movement.z)) {
        const { playerPosition } = match.snapshot()
        target = { x: playerPosition.x + clamp(movement.x, -1, 1) * .25, z: playerPosition.z + clamp(movement.z, -1, 1) * .25 }
      }
      match.moveTo(target)
      match.setGuard(Boolean(guard || reading?.guard))
      if (action) match.acceptAction({ ...action, tMs: nowMs })
      else if (reading?.action) match.acceptAction(reading.action)

      let playerLanded = false
      let rivalLanded = false
      accumulator += clamp(dt, 0, .1)
      while (accumulator >= BOXING_STEP) {
        if (match.step()) {
          const snapshot = match.snapshot()
          playerLanded ||= snapshot.playerImpact
          rivalLanded ||= snapshot.contact
        }
        accumulator -= BOXING_STEP
      }
      return {
        snapshot: match.snapshot(),
        tracking: reading?.message ?? 'Keyboard controls active',
        trackingReady: reading?.ready ?? true,
        playerLanded,
        rivalLanded,
      }
    },
  }
}
