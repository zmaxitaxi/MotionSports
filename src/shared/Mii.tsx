import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'

export type MiiGear = 'none' | 'racket' | 'paddle' | 'bat'

type MiiProps = {
  color: string
  accent?: string
  skin?: string
  position?: [number, number, number]
  rotationY?: number
  /** 0 idle … 1 arm swing (tennis/table) */
  swing?: number
  movePhase?: number
  crouch?: number
  scale?: number
  gear?: MiiGear
  /** Soccer: kicking leg forward (0..1) */
  kick?: number
  /** Soccer: which leg kicks */
  kickSide?: 'left' | 'right'
  /** Soccer: goalie dive lean -1..1 and reach 0..1 */
  dive?: number
  reach?: number
  /** Lose cam: sad face + looping tear. */
  cry?: boolean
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
  gear = 'racket',
  kick = 0,
  kickSide = 'right',
  dive = 0,
  reach = 0,
  cry = false,
}: MiiProps) {
  const group = useRef<Group>(null)
  const handL = useRef<Group>(null)
  const handR = useRef<Group>(null)
  const footL = useRef<Group>(null)
  const footR = useRef<Group>(null)
  const tear = useRef<Group>(null)
  const mouth = useRef<Group>(null)

  useFrame((state) => {
    if (!group.current) return
    const bob = Math.sin(movePhase) * 0.03
    const diveLean = dive * 0.55
    const sniffle = cry ? Math.sin(state.clock.elapsedTime * 2.4) * 0.025 : 0
    group.current.position.x = position[0] + dive * 0.15
    group.current.position.y =
      position[1] +
      bob -
      crouch * 0.35 +
      Math.abs(dive) * 0.12 +
      reach * 0.18 +
      sniffle
    group.current.rotation.z = -diveLean + (cry ? sniffle * 0.8 : 0)

    if (tear.current) {
      tear.current.visible = cry
      if (cry) {
        // Keep the drop on the cheek — never fall onto the jersey.
        const cycle = (state.clock.elapsedTime % 1.4) / 1.4
        const drop = cycle * 0.14
        tear.current.position.set(0.13, 1.14 - drop, 0.34)
        tear.current.scale.setScalar(0.55 + cycle * 0.55)
      }
    }
    if (mouth.current) {
      mouth.current.visible = !cry
      mouth.current.scale.set(1, 1, 1)
      mouth.current.rotation.set(0.25, 0, 0)
      mouth.current.position.set(0, 1.05, 0.32)
    }

    if (handR.current) {
      if (gear === 'none') {
        // Goalie / free hands: reach toward dive side.
        handR.current.position.set(
          0.42 + Math.max(0, dive) * 0.35,
          0.55 + reach * 0.55,
          0.2 + reach * 0.25,
        )
        handR.current.rotation.set(-0.3 - reach * 0.8, 0, -0.2 - dive * 0.4)
      } else if (gear === 'bat') {
        // Right-handed batter: bat cocked over the RIGHT shoulder, then
        // rips across the body (right → left) toward the pitcher.
        const s = Math.max(0, Math.min(1, swing))
        handR.current.position.set(
          0.62 - s * 1.35,
          1.05 - s * 0.28,
          -0.22 + s * 1.05,
        )
        handR.current.rotation.set(
          -0.35 - s * 0.55,
          0.55 - s * 2.4,
          0.35 - s * 2.6,
        )
        // Open to first base, then rotate through toward the pitcher.
        group.current.rotation.y = rotationY - s * 1.15
        group.current.rotation.z = -diveLean - s * 0.35
        group.current.position.x = position[0] + dive * 0.15 - s * 0.18
      } else {
        handR.current.position.set(0.48, 0.55 + swing * 0.35, 0.2 + swing * 0.35)
        handR.current.rotation.x = -0.4 - swing * 1.4
        handR.current.rotation.z = -0.2 - swing * 0.5
      }
    }
    if (handL.current) {
      if (gear === 'none') {
        handL.current.position.set(
          -0.42 + Math.min(0, dive) * 0.35,
          0.55 + reach * 0.55,
          0.15 + reach * 0.25,
        )
        handL.current.rotation.set(-0.3 - reach * 0.8, 0, 0.2 - dive * 0.4)
      } else if (gear === 'bat') {
        const s = Math.max(0, Math.min(1, swing))
        // Lead (left) hand stacked on the righty grip, then pulls through.
        handL.current.position.set(
          0.28 - s * 1.15,
          0.92 - s * 0.12,
          -0.08 + s * 0.95,
        )
        handL.current.rotation.set(-0.25 - s * 0.5, 0.35 - s * 1.6, 0.45 - s * 1.8)
      } else {
        handL.current.position.set(-0.48, 0.55, 0.15)
        handL.current.rotation.x = -0.2 + Math.sin(movePhase) * 0.15
      }
    }

    if (footR.current) {
      const k = kickSide === 'right' ? kick : 0
      footR.current.position.set(0.18 + k * 0.05, 0.08 + k * 0.12, 0.05 + k * 0.55)
      footR.current.rotation.x = -k * 1.1
    }
    if (footL.current) {
      const k = kickSide === 'left' ? kick : 0
      footL.current.position.set(-0.18 - k * 0.05, 0.08 + k * 0.12, 0.05 + k * 0.55)
      footL.current.rotation.x = -k * 1.1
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
          {/* Sad brows: outer ends clearly down */}
          <mesh position={[-0.15, 1.27, 0.31]} rotation={[0.1, 0, 0.55]}>
            <boxGeometry args={[0.14, 0.028, 0.02]} />
            <meshStandardMaterial color="#1d2430" />
          </mesh>
          <mesh position={[0.15, 1.27, 0.31]} rotation={[0.1, 0, -0.55]}>
            <boxGeometry args={[0.14, 0.028, 0.02]} />
            <meshStandardMaterial color="#1d2430" />
          </mesh>
          {/* Open wail mouth — dedicated cry geometry, not a flipped smile */}
          <mesh position={[0, 1.01, 0.33]} scale={[1.15, 0.85, 0.55]}>
            <sphereGeometry args={[0.07, 14, 14]} />
            <meshStandardMaterial color="#5a1820" roughness={0.55} />
          </mesh>
          <mesh position={[0, 1.035, 0.345]} rotation={[1.2, 0, 0]}>
            <torusGeometry args={[0.075, 0.016, 8, 16, Math.PI]} />
            <meshStandardMaterial color="#c45b4a" />
          </mesh>
        </>
      ) : null}
      <group ref={mouth} position={[0, 1.05, 0.32]} rotation={[0.25, 0, 0]}>
        <mesh>
          <torusGeometry args={[0.07, 0.015, 8, 12, Math.PI]} />
          <meshStandardMaterial color="#c45b4a" />
        </mesh>
      </group>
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
        {gear === 'paddle' && (
          <group position={[0.02, 0.02, 0.1]} rotation={[0.5, 0, 0.3]}>
            <mesh>
              <boxGeometry args={[0.22, 0.02, 0.28]} />
              <meshStandardMaterial color="#e11d48" />
            </mesh>
            <mesh position={[0, 0, -0.2]}>
              <cylinderGeometry args={[0.02, 0.025, 0.14, 8]} />
              <meshStandardMaterial color="#e8c9a0" />
            </mesh>
          </group>
        )}
      </group>

      <group ref={handR} position={[0.48, 0.55, 0.2]}>
        <mesh castShadow>
          <sphereGeometry args={[0.14, 14, 14]} />
          <meshStandardMaterial color="#fff7e8" />
        </mesh>
        {gear === 'racket' && (
          <group position={[0.05, 0.05, 0.12]} rotation={[0.2, 0, -0.4]}>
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
        )}
        {gear === 'paddle' && (
          <group position={[0.02, 0.02, 0.1]} rotation={[0.5, 0, -0.3]}>
            <mesh>
              <boxGeometry args={[0.22, 0.02, 0.28]} />
              <meshStandardMaterial color="#2563eb" />
            </mesh>
            <mesh position={[0, 0, -0.2]}>
              <cylinderGeometry args={[0.02, 0.025, 0.14, 8]} />
              <meshStandardMaterial color="#e8c9a0" />
            </mesh>
          </group>
        )}
        {gear === 'bat' && (
          // Barrel up over the right shoulder for a clear righty silhouette.
          <group position={[0.06, 0.12, 0.05]} rotation={[0.15, 0.35, -1.15]}>
            <mesh position={[0, 0.58, 0]} castShadow>
              <cylinderGeometry args={[0.06, 0.04, 1.2, 12]} />
              <meshStandardMaterial color="#d4a574" roughness={0.45} />
            </mesh>
            <mesh position={[0, -0.1, 0]}>
              <cylinderGeometry args={[0.03, 0.035, 0.22, 8]} />
              <meshStandardMaterial color="#6b3f22" />
            </mesh>
            <mesh position={[0, 1.1, 0]}>
              <sphereGeometry args={[0.055, 10, 10]} />
              <meshStandardMaterial color="#c4925a" />
            </mesh>
          </group>
        )}
      </group>

      <group ref={footL} position={[-0.18, 0.08, 0.05]}>
        <mesh castShadow>
          <sphereGeometry args={[0.14, 12, 12]} />
          <meshStandardMaterial color={gear === 'none' ? '#111827' : '#f4f1ea'} />
        </mesh>
      </group>
      <group ref={footR} position={[0.18, 0.08, 0.05]}>
        <mesh castShadow>
          <sphereGeometry args={[0.14, 12, 12]} />
          <meshStandardMaterial color={gear === 'none' ? '#111827' : '#f4f1ea'} />
        </mesh>
      </group>
    </group>
  )
}
