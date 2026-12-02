import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { Group, Material, Mesh, Object3D, Vector3 } from 'three'
import { clamp, type Side, type Sport, type Vec2 } from '../motion/types'
import type { GestureUpdate } from '../motion/gestures'

export type AthleteTracking = { display: RefObject<GestureUpdate>; hand: Side; sport: Sport }
type Props = AthleteTracking & { root: RefObject<Group | null> }

/** Live tracking is mounted only on the active player. Portraits and spectators use their authored poses. */
export function AthleteTrackingRig({ root, display, hand, sport }: Props) {
  const parts = useRef<{ aiming: Object3D; throwing: Object3D; strings?: Object3D; materials: Material[] } | null>(null)
  const scratch = useMemo(() => ({ a: new Vector3(), b: new Vector3(), end: new Vector3(), axis: new Vector3(), up: new Vector3(0,1,0) }),[])
  const faded = useRef(false)
  useLayoutEffect(() => {
    const actor = root.current
    const aiming = actor?.getObjectByName('aim-hand')
    const throwing = actor?.getObjectByName('throw-hand')
    if (!actor || !aiming || !throwing) return
    const materials = new Set<Material>()
    actor.traverse(node => {
      if (!(node instanceof Mesh)) return
      for (let ancestor: Object3D | null = node; ancestor; ancestor = ancestor.parent) {
        if (ancestor.name === 'held-equipment') return
        if (ancestor === actor) break
      }
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) materials.add(mat)
    })
    parts.current = { aiming, throwing, strings: actor.getObjectByName('bow-strings'), materials: [...materials] }
    faded.current = false
    return () => {
      for (const mat of materials) { mat.opacity = 1; mat.transparent = false; mat.needsUpdate = true }
      parts.current = null
    }
  }, [root, sport, hand])
  useFrame((_, dt) => {
    const rig = parts.current
    if (!rig) return
    const input = display.current
    const pose = input.presentation
    const fade = pose ? pose.stage !== 'adjust' : input.armed
    if (fade !== faded.current) {
      for (const mat of rig.materials) { mat.transparent = fade; mat.opacity = fade ? .30 : 1; mat.needsUpdate = true }
      faded.current = fade
    }
    const dominant = hand === 'right' ? pose?.rightHand : pose?.leftHand
    const other = hand === 'right' ? pose?.leftHand : pose?.rightHand
    const handedness = hand === 'right' ? 1 : -1
    const blend = 1 - Math.exp(-dt * 24)
    const write = (point: Vec2 | null | undefined, throwing: boolean, out: Vector3) => {
      const fallback = throwing ? rig.throwing : rig.aiming
      const rest = fallback.userData.rest as [number, number, number]
      if (!point) { out.set(...rest); return }
      const lateral = clamp(point.x * handedness, -1.95, 1.95)
      const height = clamp(.79 + point.y * .36, .12, 1.58)
      if (sport === 'bowling') out.set(lateral * .36, height, .19)
      else out.set(throwing ? -.19 + (pose?.focus ?? 0) * .42 : -.50, height, .10 - lateral * .30)
    }
    write(other, false, scratch.a)
    write(dominant, true, scratch.b)
    rig.aiming.position.lerp(scratch.a, blend)
    rig.throwing.position.lerp(scratch.b, blend)
    if (rig.strings) {
      const a = rig.aiming.position, b = rig.throwing.position
      rig.strings.children.forEach((line,i) => {
        scratch.end.set(a.x + .09,a.y + (i ? -.34 : .34),a.z)
        scratch.axis.subVectors(b,scratch.end)
        line.position.copy(scratch.end).lerp(b,.5)
        line.scale.y = scratch.axis.length()
        line.quaternion.setFromUnitVectors(scratch.up,scratch.axis.normalize())
      })
    }
  })
  return null
}
