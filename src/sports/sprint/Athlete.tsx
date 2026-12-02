import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'

type AthleteProps = {
  color: string
  accent: string
  laneX: number
  distance: number
  speed: number
  finished: boolean
}

const TRACK_SCALE = 0.42

export function Athlete({
  color,
  accent,
  laneX,
  distance,
  speed,
  finished,
}: AthleteProps) {
  const group = useRef<Group>(null)
  const phase = useRef(0)

  useFrame((_, delta) => {
    if (!group.current) return
    group.current.position.x = laneX
    group.current.position.z = -distance * TRACK_SCALE
    if (!finished && speed > 0.15) {
      phase.current += delta * (2.4 + speed * 0.55)
    }
    const swing = finished ? 0 : Math.sin(phase.current) * 0.35
    const leftArm = group.current.getObjectByName('leftArm')
    const rightArm = group.current.getObjectByName('rightArm')
    const leftLeg = group.current.getObjectByName('leftLeg')
    const rightLeg = group.current.getObjectByName('rightLeg')
    if (leftArm) leftArm.rotation.x = swing
    if (rightArm) rightArm.rotation.x = -swing
    if (leftLeg) leftLeg.rotation.x = -swing * 0.9
    if (rightLeg) rightLeg.rotation.x = swing * 0.9
  })

  return (
    <group ref={group} position={[laneX, 0.95, 0]}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <capsuleGeometry args={[0.28, 0.7, 4, 8]} />
        <meshStandardMaterial color={color} roughness={0.45} metalness={0.08} />
      </mesh>
      <mesh position={[0, 1.25, 0]} castShadow>
        <sphereGeometry args={[0.22, 16, 16]} />
        <meshStandardMaterial color={accent} roughness={0.4} />
      </mesh>
      <group name="leftArm" position={[-0.38, 0.75, 0]}>
        <mesh position={[0, -0.28, 0]}>
          <capsuleGeometry args={[0.08, 0.36, 3, 6]} />
          <meshStandardMaterial color={accent} />
        </mesh>
      </group>
      <group name="rightArm" position={[0.38, 0.75, 0]}>
        <mesh position={[0, -0.28, 0]}>
          <capsuleGeometry args={[0.08, 0.36, 3, 6]} />
          <meshStandardMaterial color={accent} />
        </mesh>
      </group>
      <group name="leftLeg" position={[-0.14, 0.05, 0]}>
        <mesh position={[0, -0.32, 0]}>
          <capsuleGeometry args={[0.1, 0.4, 3, 6]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
      <group name="rightLeg" position={[0.14, 0.05, 0]}>
        <mesh position={[0, -0.32, 0]}>
          <capsuleGeometry args={[0.1, 0.4, 3, 6]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    </group>
  )
}
