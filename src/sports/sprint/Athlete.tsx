import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { TRACK_SCALE } from './constants'

type AthleteProps = {
  color: string
  accent: string
  skin?: string
  laneX: number
  distance: number
  speed: number
  finished: boolean
}

/** Chubby Mii-style runner facing the finish line (-Z). */
export function Athlete({
  color,
  accent,
  skin = '#f3c7a5',
  laneX,
  distance,
  speed,
  finished,
}: AthleteProps) {
  const group = useRef<Group>(null)
  const phase = useRef(Math.random() * Math.PI * 2)

  useFrame((_, delta) => {
    if (!group.current) return
    group.current.position.x = laneX
    group.current.position.z = -distance * TRACK_SCALE
    // Face the finish line (travel direction is -Z).
    group.current.rotation.y = Math.PI

    if (!finished && speed > 0.15) {
      phase.current += delta * (2.6 + speed * 0.6)
    }
    const swing = finished ? 0 : Math.sin(phase.current) * 0.55
    const bob = finished ? 0 : Math.abs(Math.sin(phase.current)) * 0.06
    group.current.position.y = 0.95 + bob

    const leftArm = group.current.getObjectByName('leftArm')
    const rightArm = group.current.getObjectByName('rightArm')
    const leftLeg = group.current.getObjectByName('leftLeg')
    const rightLeg = group.current.getObjectByName('rightLeg')
    if (leftArm) leftArm.rotation.x = swing
    if (rightArm) rightArm.rotation.x = -swing
    if (leftLeg) leftLeg.rotation.x = -swing * 0.85
    if (rightLeg) rightLeg.rotation.x = swing * 0.85
  })

  return (
    <group ref={group} position={[laneX, 0.95, 0]} rotation={[0, Math.PI, 0]}>
      <mesh position={[0, 0.42, 0]} castShadow>
        <capsuleGeometry args={[0.34, 0.55, 6, 10]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.18, 0.02]} castShadow>
        <sphereGeometry args={[0.32, 20, 20]} />
        <meshStandardMaterial color={skin} roughness={0.45} />
      </mesh>
      <mesh position={[0, 1.38, 0]}>
        <sphereGeometry args={[0.28, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      <mesh position={[-0.1, 1.2, 0.28]}>
        <sphereGeometry args={[0.05, 10, 10]} />
        <meshStandardMaterial color="#1d2430" />
      </mesh>
      <mesh position={[0.1, 1.2, 0.28]}>
        <sphereGeometry args={[0.05, 10, 10]} />
        <meshStandardMaterial color="#1d2430" />
      </mesh>
      <mesh position={[0, 1.08, 0.3]} rotation={[0.2, 0, 0]}>
        <torusGeometry args={[0.08, 0.018, 8, 12, Math.PI]} />
        <meshStandardMaterial color="#c45b4a" />
      </mesh>
      <group name="leftArm" position={[-0.42, 0.7, 0]}>
        <mesh position={[0, -0.28, 0]}>
          <capsuleGeometry args={[0.1, 0.34, 4, 8]} />
          <meshStandardMaterial color={skin} />
        </mesh>
      </group>
      <group name="rightArm" position={[0.42, 0.7, 0]}>
        <mesh position={[0, -0.28, 0]}>
          <capsuleGeometry args={[0.1, 0.34, 4, 8]} />
          <meshStandardMaterial color={skin} />
        </mesh>
      </group>
      <group name="leftLeg" position={[-0.16, 0.02, 0]}>
        <mesh position={[0, -0.3, 0]}>
          <capsuleGeometry args={[0.12, 0.36, 4, 8]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
      <group name="rightLeg" position={[0.16, 0.02, 0]}>
        <mesh position={[0, -0.3, 0]}>
          <capsuleGeometry args={[0.12, 0.36, 4, 8]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    </group>
  )
}
