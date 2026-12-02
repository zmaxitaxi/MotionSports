import { horizontalDraw } from './tracking'
import type { GripSample } from './hand'
import type { MotionPresentation } from '../visuals/MotionPresentation'
import { clamp, opposite } from './types'
import type { Calibration, Launch, MotionFrame, Side, Sport, Vec2 } from './types'

export type GestureUpdate = {
  preview: Launch | null
  launch: Launch | null
  armed: boolean
  cue?: 'hold' | 'backswing' | 'sweep' | 'reset' | 'pinch' | 'draw' | 'release' | 'open'
  swingSpeed?: number
  presentation?: MotionPresentation
}

export interface Gesture {
  update(frame: MotionFrame, grip?: GripSample): GestureUpdate
  reset(): void
}

const idle: GestureUpdate = { preview: null, launch: null, armed: false }
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)

function wristFlex(frame: MotionFrame, hand: Side) {
  const wrist = frame.joints[`${hand}Wrist`]?.position
  const elbow = frame.joints[`${hand}Elbow`]?.position
  const index = frame.joints[`${hand}Index`]?.position
  const pinky = frame.joints[`${hand}Pinky`]?.position
  if (!wrist || !elbow || !index || !pinky) return undefined
  const palm = { x: (index.x + pinky.x) / 2, y: (index.y + pinky.y) / 2 }
  const handLength = distance(palm, wrist)
  const armLength = distance(wrist, elbow)
  if (handLength < .045 || armLength < .10) return undefined
  return (palm.x - wrist.x) / handLength - (wrist.x - elbow.x) / armLength
}

function bowling(profile: Calibration): Gesture {
  const wristKey = `${profile.dominantHand}Wrist` as const
  const elbowKey = `${profile.dominantHand}Elbow` as const
  const { range, referenceSpeed } = profile.swing
  const still: Launch = { sport: 'bowling', laneX: 0, headingRad: 0, power: 0 }
  let phase: 'ready' | 'back' | 'loaded' | 'recovery' = 'ready'
  let stance: MotionFrame['joints'] | undefined
  let startedAt = 0
  let bottomY = 0
  let backDepth = 0
  let releaseAxis: 'up' | 'forward' = 'up'
  let backSamples = 0
  let forwardSamples = 0
  let previousRate = 0
  let peakSpeed = 0
  let heading = 0
  let previousFlex: { tMs: number; value: number } | undefined
  let flickAt = -Infinity
  let hook = 0

  function reset() {
    stance = undefined
    phase = 'ready'
    bottomY = 0
    backDepth = 0
    backSamples = 0
    forwardSamples = 0
    previousRate = 0
    peakSpeed = 0
    heading = 0
    previousFlex = undefined
    flickAt = -Infinity
    hook = 0
  }

  function load(tMs: number, axis: 'up' | 'forward') {
    phase = 'loaded'
    startedAt = tMs
    releaseAxis = axis
  }

  return {
    reset,
    update(frame) {
      if (frame.tracking === 'lost') reset()
      const wrist = frame.joints[wristKey]
      const elbow = frame.joints[elbowKey]
      const readyElbow = stance?.[elbowKey]
      const elbowBack = elbow?.depth === undefined || readyElbow?.depth === undefined
        ? 0 : (readyElbow.depth - elbow.depth) / range
      if (frame.tracking !== 'ready' || !wrist) {
        forwardSamples = 0
        previousRate = 0
        previousFlex = undefined
        flickAt = -Infinity
        if (frame.wristOccluded && phase === 'back' && elbowBack >= 0.64 && -backDepth >= 0.44) {
          load(frame.tMs, 'forward')
        }
        return idle
      }

      // The preparation gate has already verified a steady hand when the outline disappears.
      stance ??= frame.joints
      const ready = stance[wristKey] ?? wrist
      const y = (wrist.position.y - ready.position.y) / range
      const depth = wrist.depth === undefined || ready.depth === undefined ? 0 : (wrist.depth - ready.depth) / range
      const up = wrist.velocity.y / referenceSpeed
      const forward = (wrist.depthSpeed ?? 0) / referenceSpeed
      const flex = wristFlex(frame, profile.dominantHand)
      const flexDelta = flex !== undefined && previousFlex && frame.tMs - previousFlex.tMs <= 150
        ? flex - previousFlex.value : 0
      previousFlex = flex === undefined ? undefined : { tMs: frame.tMs, value: flex }
      if (phase === 'ready' && (y < -0.23 || depth < -0.26)) {
        phase = 'back'
        startedAt = frame.tMs
        bottomY = 0
        backDepth = 0
        backSamples = 0
      }
      if (phase === 'back' || phase === 'loaded') {
        bottomY = Math.min(bottomY, y)
        backDepth = Math.min(backDepth, depth)
      }
      if (phase === 'back') {
        const enoughTravel = y <= -0.91 || depth <= -1.00 || (y <= -0.58 && depth <= -0.67)
        const movingBack = y <= -0.66 || depth <= -0.71 || (y <= -0.37 && depth <= -0.47)
        backSamples = movingBack ? backSamples + 1 : 0
        if (enoughTravel && backSamples >= 2) load(frame.tMs, depth < y * 1.04 ? 'forward' : 'up')
        else if (frame.tMs - startedAt > 2600 || (y > -0.13 && depth > -0.13)) phase = 'ready'
      }
      if (phase === 'loaded' && frame.tMs - startedAt > 4200) phase = 'recovery'
      if (phase === 'recovery') {
        if (Math.abs(y) < 0.32 && Math.abs(depth) < 0.32 && Math.hypot(up, forward) < 0.4) reset()
        return { preview: still, launch: null, armed: false, cue: 'reset' }
      }
      if (phase !== 'loaded') return { preview: still, launch: null, armed: false, cue: 'backswing' }

      const rate = releaseAxis === 'forward' ? Math.max(0, forward) * 0.89 : Math.max(0, up)
      forwardSamples = rate > 0.14 ? forwardSamples + 1 : 0
      if (forwardSamples > 0 && Math.abs(flexDelta) >= .17) {
        const flick = Math.sign(flexDelta) * clamp((Math.abs(flexDelta) - .12) / .47)
        if (frame.tMs - flickAt > 160 || Math.abs(flick) > Math.abs(hook)) {
          hook = flick
          flickAt = frame.tMs
        }
      }
      const pairSpeed = forwardSamples >= 2 ? (rate + previousRate) / 2 : 0
      previousRate = rate
      if (pairSpeed > peakSpeed) {
        peakSpeed = pairSpeed
        const lateral = Math.sign(wrist.velocity.x) * Math.max(0, Math.abs(wrist.velocity.x) - 0.16)
        const direction = Math.atan2(lateral, Math.max(rate * referenceSpeed, 0.28))
        heading = clamp(direction * 0.075, -0.055, 0.055)
      }
      const swingSpeed = clamp(peakSpeed / 2.15)
      const roll = { ...still, headingRad: heading, power: clamp((peakSpeed - 0.16) / 1.85), spin: frame.tMs - flickAt <= 200 ? hook : 0 }
      const travel = releaseAxis === 'forward' ? depth - backDepth : y - bottomY
      if (travel >= 0.61 && peakSpeed >= 0.37 && forwardSamples >= 2) {
        phase = 'recovery'
        return { preview: roll, launch: roll, armed: false, cue: 'reset', swingSpeed }
      }
      return { preview: roll, launch: null, armed: true, cue: 'sweep', swingSpeed }
    },
  }
}

function archery(profile: Calibration): Gesture {
  let armSince: number | null = null
  let armed = false
  let lowDrawSince: number | null = null
  let last: { tMs: number; draw: Vec2; aim: Vec2; preview: Extract<Launch, { sport: 'archery' }> } | undefined
  let followThrough: typeof last
  let heldShot: typeof last
  let closed: { pinchGap?: number; tMs: number } | undefined
  let lastHandSample = -Infinity
  let lastOpen = -Infinity
  let openCount = 0
  const [readySpread, fullSpread] = profile.drawRange
  const extension = fullSpread - readySpread
  const aimKey = `${opposite(profile.dominantHand)}Wrist` as const
  const drawKey = `${profile.dominantHand}Wrist` as const
  const aimTolerance = clamp(extension * 0.60, 0.15, 0.29)
  const fall = Math.max(0.047, profile.swing.range * 0.21)

  function reset() {
    armSince = null
    armed = false
    lowDrawSince = null
    last = undefined
    followThrough = undefined
    heldShot = undefined
    closed = undefined
    lastHandSample = -Infinity
    lastOpen = -Infinity
    openCount = 0
  }

  return {
    reset,
    update(frame, grip) {
      if (frame.tracking !== 'ready') {
        if (frame.tracking === 'lost') reset()
        return idle
      }
      const aim = frame.joints[aimKey]
      const draw = frame.joints[drawKey]
      if (!aim || !draw) return idle

      const power = clamp((horizontalDraw(frame.joints, profile.dominantHand) - readySpread) / extension)
      const preview: Extract<Launch, { sport: 'archery' }> = {
        sport: 'archery',
        aim: {
          x: clamp((aim.position.x - profile.aimNeutral.x) / clamp(extension * 0.75, 0.20, 0.48), -1, 1),
          y: clamp((aim.position.y - profile.aimNeutral.y) / clamp(profile.swing.range, 0.20, 0.46), -1, 1),
        },
        power,
      }
      const current = { tMs: frame.tMs, draw: draw.position, aim: aim.position, preview }
      const elbow = frame.joints[`${opposite(profile.dominantHand)}Elbow`]
      const elbowSpeed = elbow ? Math.hypot(elbow.velocity.x, elbow.velocity.y) * 0.55 : 0
      const aimSpeed = Math.max(Math.hypot(aim.velocity.x, aim.velocity.y), elbowSpeed)
      if (closed && frame.tMs - closed.tMs > 700) {
        closed = undefined
        heldShot = undefined
        openCount = 0
      }
      if (!armed) {
        armSince = power >= 0.49 && aimSpeed < Math.max(0.45, extension * 1.25) ? (armSince ?? frame.tMs) : null
        if (armSince !== null && frame.tMs - armSince >= 110) {
          armed = true
          if (closed) heldShot = last && last.preview.power >= 0.47 ? last : current
        }
      }
      if (grip && grip.tMs > lastHandSample && Math.abs(frame.tMs - grip.tMs) <= 180) {
        lastHandSample = grip.tMs
        const gap = grip.pinchGap
        const pinching = gap !== undefined && gap <= 0.31
        const fist = grip.state === 'closed' && grip.confidence >= 0.66
        const palmOpen = grip.state === 'open' && grip.confidence >= 0.66
        const latchGap = closed?.pinchGap
        const opened = latchGap !== undefined && gap !== undefined ? gap >= Math.max(0.37, latchGap + 0.17) : palmOpen
        if (pinching || (fist && latchGap === undefined)) {
          closed = { pinchGap: pinching ? gap : undefined, tMs: grip.tMs }
          if (armed && power >= 0.40) heldShot = current
          openCount = 0
        } else if (opened && armed && heldShot && distance(aim.position, heldShot.aim) <= aimTolerance) {
          openCount = grip.tMs - lastOpen <= 300 ? openCount + 1 : 1
          lastOpen = grip.tMs
          if (openCount >= 2) {
            const launch = heldShot.preview
            reset()
            return { preview: launch, launch, armed: false, cue: 'pinch' }
          }
        }
      }
      if (armed && !heldShot) {
        if (!followThrough && last
          && (draw.velocity.y < -Math.max(0.15, fall * 1.85) || last.draw.y - draw.position.y > fall * 0.34)) {
          followThrough = last
        }
        if (followThrough) {
          const span = frame.tMs - followThrough.tMs
          if (span > 345 || distance(aim.position, followThrough.aim) > aimTolerance) {
            followThrough = undefined
          } else if (followThrough.draw.y - draw.position.y >= fall) {
            const launch = followThrough.preview
            reset()
            return { preview: launch, launch, armed: false }
          }
        }
      }
      lowDrawSince = armed && power < 0.29 ? (lowDrawSince ?? frame.tMs) : null
      if (lowDrawSince !== null && frame.tMs - lowDrawSince >= 350) reset()
      last = current
      return { preview, launch: null, armed, cue: armed ? (heldShot ? 'open' : 'release') : closed ? 'draw' : 'pinch' }
    },
  }
}

export function createGesture(sport: Sport, calibration: Calibration): Gesture {
  return sport === 'bowling' ? bowling(calibration) : archery(calibration)
}
