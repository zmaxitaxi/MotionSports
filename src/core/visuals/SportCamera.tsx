import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { Round } from '../app/round'
import { drawFocus } from './MotionPresentation'
import type { GestureUpdate } from '../motion/gestures'
import type { Sport } from '../motion/types'

interface CameraProps {
  sport: Sport
  round: Round
  display: RefObject<GestureUpdate>
}

export function SportCamera({ sport, round, display }: CameraProps) {
  const camera = useThree(state => state.camera)
  const shot = useMemo(() => ({
    eye: new Vector3(), focus: new Vector3(), currentFocus: new Vector3(),
  }), [])
  const reduced = useRef(false)
  const previous = useRef('')
  const introElapsed = useRef(0)
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => { reduced.current = preference.matches }
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])
  useLayoutEffect(() => {
    previous.current = ''
    introElapsed.current = 0
  }, [round, sport])

  useFrame((_, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const { eye, focus, currentFocus } = shot
    const phase = round.phase()
    const ready = phase === 'ready'
    const fixed = reduced.current
    const narrow = MathUtils.clamp((.85 - camera.aspect) / .48, 0, 1)
    let fieldOfView = 39
    if (sport === 'bowling') {
      eye.set(0, 1.47, 5.12 + 1.55 * narrow)
      focus.set(0, .38, -5.9)
      if (!fixed && !ready) {
        const ball = round.bowling!.ball.translation()
        const travel = phase === 'flight' ? MathUtils.clamp((.92 - ball.z) / 9.72, 0, 1) : 1
        const x = MathUtils.clamp(ball.x, -.75, .75)
        eye.set(.18 * (1 - Math.abs(x) / .75) + x * .43, 1.04 - .30 * travel, 3.1 - 8.9 * travel)
        focus.set(x * .76, .15, Math.max(-9.1, ball.z - 2.4))
        if (phase !== 'flight') focus.set(0, .17, -9.1)
        fieldOfView = 41
      }
    } else {
      eye.set(.16, 1.57, 5.65 + 1.8 * narrow)
      focus.set(0, .83, -8)
      if (ready && !fixed) {
        const zoom = MathUtils.smoothstep(drawFocus(display.current), 0, 1)
        eye.x *= 1 - zoom
        eye.y = MathUtils.lerp(eye.y, 1.68, zoom)
        eye.z = MathUtils.lerp(eye.z, 2.48 + .9 * narrow, zoom)
        focus.y = MathUtils.lerp(focus.y, 1.5, zoom)
        focus.z = MathUtils.lerp(focus.z, -11, zoom)
        fieldOfView = MathUtils.lerp(39, 26, zoom)
      } else if (!ready && !fixed) {
        const flight = round.flight()
        const travel = flight ? MathUtils.smoothstep(flight.elapsed / flight.path.flightTime, 0, 1) : 1
        const impactDistance = Math.max(3.98, 1.48 / (Math.tan(MathUtils.degToRad(22)) * camera.aspect))
        eye.set(.18 * travel, 1.68 + travel * .12, MathUtils.lerp(2.48 + .9 * narrow, -11 + impactDistance, travel))
        focus.set(0, 1.5, -11)
        fieldOfView = 26 + 18 * travel
      }
    }
    // The venue establishing shot runs under the first countdown. A live
    // aiming sample, even on the first frame, always takes precedence.
    if (!ready || fixed || display.current.preview) introElapsed.current = 1.5
    if (introElapsed.current < 1.5) {
      const weight = 1 - MathUtils.smoothstep(introElapsed.current, .14, 1.4)
      if (sport === 'bowling') {
        eye.x += 3.4 * weight
        eye.y += 1.02 * weight
        eye.z += 1.0 * weight
      } else {
        eye.x += 4.5 * weight
        eye.y += 1.8 * weight
        eye.z += 1.2 * weight
      }
      introElapsed.current += delta
    }
    // A new attempt restores the aiming view immediately. During the shot the
    // camera eases toward the ball or target without changing the launch input.
    const snap = !previous.current || fixed || (ready && previous.current !== 'ready')
    const blend = snap ? 1 : 1 - Math.exp(-Math.min(delta, .15) * (ready ? 8 : 12))
    camera.position.lerp(eye, blend)
    currentFocus.lerp(focus, blend)
    camera.lookAt(currentFocus)
    const nextFov = MathUtils.lerp(camera.fov, fieldOfView, blend)
    if (Math.abs(nextFov - camera.fov) > .001) {
      camera.fov = nextFov
      camera.updateProjectionMatrix()
    }
    previous.current = phase
  })
  return null
}
