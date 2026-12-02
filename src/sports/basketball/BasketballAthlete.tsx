import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'

type Props = {
  color: string
  accent?: string
  skin?: string
  position?: [number, number, number]
  rotationY?: number
  swing?: number
  reach?: number
  scale?: number
  cry?: boolean
}

/** Basketball-only avatar (cry + reach). Leaves shared Mii / other sports untouched. */
export function BasketballAthlete({
  color,
  accent = '#1d4ed8',
  skin = '#f3c7a5',
  position = [0, 0, 0],
  rotationY = 0,
  swing = 0,
  reach = 0,
  scale = 1,
  cry = false,
}: Props) {
  const group = useRef<Group>(null)
  const handL = useRef<Group>(null)
  const handR = useRef<Group>(null)
  const tear = useRef<Group>(null)

  useFrame((state) => {
    if (!group.current) return
    const sniffle = cry ? Math.sin(state.clock.elapsedTime * 2.4) * 0.025 : 0
    group.current.position.set(
      position[0],
      position[1] + reach * 0.18 + sniffle,
      position[2],
    )
    group.current.rotation.y = rotationY
    group.current.rotation.z = cry ? sniffle * 0.8 : 0

    if (handR.current) {
      handR.current.position.set(0.42, 0.55 + reach * 0.55, 0.2 + reach * 0.25)
      handR.current.rotation.set(-0.3 - reach * 0.8 - swing * 0.6, 0, -0.2)
    }
    if (handL.current) {
      handL.current.position.set(-0.42, 0.55 + reach * 0.55, 0.15 + reach * 0.25)
      handL.current.rotation.set(-0.3 - reach * 0.8, 0, 0.2)
    }
    if (tear.current) {
      tear.current.visible = cry
      if (cry) {
        const cycle = (state.clock.elapsedTime % 1.4) / 1.4
        tear.current.position.set(0.13, 1.14 - cycle * 0.14, 0.34)
        tear.current.scale.setScalar(0.55 + cycle * 0.55)
      }
    }
  })

  return (
    <group ref={group} position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[0.45, 20]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.18} />
      </mesh>
      <mesh position={[0, 0.55, 0]} castShadow>
        <capsuleGeometry args={[0.32, 0.35, 6, 12]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.15, 0.02]} castShadow>
        <sphereGeometry args={[0.34, 22, 22]} />
        <meshStandardMaterial color={skin} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.32, 0]}>
        <sphereGeometry args={[0.3, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      <mesh position={[-0.11, 1.18, 0.3]}>
        <sphereGeometry args={[0.045, 10, 10]} />
        <meshStandardMaterial color="#1d2430" />
      </mesh>
      <mesh position={[0.11, 1.18, 0.3]}>
        <sphereGeometry args={[0.045, 10, 10]} />
        <meshStandardMaterial color="#1d2430" />
      </mesh>
      {cry ? (
        <>
          <mesh position={[-0.15, 1.27, 0.31]} rotation={[0.1, 0, 0.55]}>
            <boxGeometry args={[0.14, 0.028, 0.02]} />
            <meshStandardMaterial color="#1d2430" />
          </mesh>
          <mesh position={[0.15, 1.27, 0.31]} rotation={[0.1, 0, -0.55]}>
            <boxGeometry args={[0.14, 0.028, 0.02]} />
            <meshStandardMaterial color="#1d2430" />
          </mesh>
          <mesh position={[0, 1.01, 0.33]} scale={[1.15, 0.85, 0.55]}>
            <sphereGeometry args={[0.07, 14, 14]} />
            <meshStandardMaterial color="#5a1820" roughness={0.55} />
          </mesh>
          <mesh position={[0, 1.035, 0.345]} rotation={[1.2, 0, 0]}>
            <torusGeometry args={[0.075, 0.016, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#c45b4a" />
          </mesh>
        </>
      ) : (
        <mesh position={[0, 1.05, 0.32]} rotation={[0.25, 0, 0]}>
          <torusGeometry args={[0.07, 0.015, 8, 12, Math.PI]} />
          <meshStandardMaterial color="#c45b4a" />
        </mesh>
      )}
      <group ref={tear} visible={false}>
        <mesh>
          <sphereGeometry args={[0.028, 10, 10]} />
          <meshStandardMaterial
            color="#7dd3fc"
            transparent
            opacity={0.92}
            roughness={0.12}
          />
        </mesh>
      </group>
      <group ref={handL} position={[-0.48, 0.55, 0.15]}>
        <mesh castShadow>
          <sphereGeometry args={[0.14, 14, 14]} />
          <meshStandardMaterial color="#fff7e8" />
        </mesh>
      </group>
      <group ref={handR} position={[0.48, 0.55, 0.2]}>
        <mesh castShadow>
          <sphereGeometry args={[0.14, 14, 14]} />
          <meshStandardMaterial color="#fff7e8" />
        </mesh>
      </group>
      <mesh position={[-0.18, 0.08, 0.05]} castShadow>
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshStandardMaterial color="#f4f1ea" />
      </mesh>
      <mesh position={[0.18, 0.08, 0.05]} castShadow>
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshStandardMaterial color="#f4f1ea" />
      </mesh>
    </group>
  )
}
