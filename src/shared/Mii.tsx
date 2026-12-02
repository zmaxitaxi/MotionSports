import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'

type MiiProps = {
  color: string
  accent?: string
  skin?: string
  position?: [number, number, number]
  rotationY?: number
  /** 0 idle … 1 swinging */
  swing?: number
  movePhase?: number
  crouch?: number
  scale?: number
}

/** Chubby Wii-style avatar: big head, stubby body, floating hands/shoes. */
export function Mii({
  color,
  accent = '#1d4ed8',
  skin = '#f3c7a5',
  position = [0, 0, 0],
  rotationY = 0,
  swing = 0,
  movePhase = 0,
  crouch = 0,
  scale = 1,
}: MiiProps) {
  const group = useRef<Group>(null)
  const handL = useRef<Group>(null)
  const handR = useRef<Group>(null)

  useFrame(() => {
    if (!group.current) return
    const bob = Math.sin(movePhase) * 0.03
    group.current.position.y = position[1] + bob - crouch * 0.35
    if (handR.current) {
      handR.current.rotation.x = -0.4 - swing * 1.4
      handR.current.rotation.z = -0.2 - swing * 0.5
      handR.current.position.y = 0.55 + swing * 0.35
      handR.current.position.z = 0.25 + swing * 0.35
    }
    if (handL.current) {
      handL.current.rotation.x = -0.2 + Math.sin(movePhase) * 0.15
    }
  })

  return (
    <group
      ref={group}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={scale}
    >
      {/* shadow disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <circleGeometry args={[0.45, 20]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.18} />
      </mesh>
      {/* body */}
      <mesh position={[0, 0.55, 0]} castShadow>
        <capsuleGeometry args={[0.32, 0.35, 6, 12]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      {/* head */}
      <mesh position={[0, 1.15, 0.02]} castShadow>
        <sphereGeometry args={[0.34, 22, 22]} />
        <meshStandardMaterial color={skin} roughness={0.4} />
      </mesh>
      {/* hair cap */}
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
      <mesh position={[0, 1.05, 0.32]} rotation={[0.25, 0, 0]}>
        <torusGeometry args={[0.07, 0.015, 8, 12, Math.PI]} />
        <meshStandardMaterial color="#c45b4a" />
      </mesh>
      {/* floating hands */}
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
        {/* racket / paddle attach point */}
        <group name="gear" position={[0.05, 0.05, 0.12]} rotation={[0.2, 0, -0.4]}>
          <mesh>
            <cylinderGeometry args={[0.03, 0.035, 0.35, 8]} />
            <meshStandardMaterial color="#d6b089" />
          </mesh>
          <mesh position={[0, 0.28, 0]} rotation={[0, 0, 0.1]}>
            <torusGeometry args={[0.16, 0.03, 8, 18]} />
            <meshStandardMaterial color="#c0c6d0" metalness={0.35} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.28, 0]}>
            <circleGeometry args={[0.14, 18]} />
            <meshStandardMaterial color="#f4f7ff" transparent opacity={0.65} />
          </mesh>
        </group>
      </group>
      {/* floating shoes */}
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
