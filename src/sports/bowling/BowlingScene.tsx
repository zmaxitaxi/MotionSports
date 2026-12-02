import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { BowlingBall } from '../../shared/balls'
import { Mii } from '../../shared/Mii'
import type { MiiCharacter } from '../../shared/characters'
import type { BowlingSnapshot } from './match'

const PIN_SPOTS = [
  [0, -16.2],
  [-0.28, -16.75],
  [0.28, -16.75],
  [-0.55, -17.3],
  [0, -17.3],
  [0.55, -17.3],
  [-0.82, -17.85],
  [-0.28, -17.85],
  [0.28, -17.85],
  [0.82, -17.85],
] as const

function Lane() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -6]} receiveShadow>
        <planeGeometry args={[30, 40]} />
        <meshStandardMaterial color="#8eb157" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -7]} receiveShadow>
        <planeGeometry args={[2.4, 24]} />
        <meshStandardMaterial color="#e8c9a0" />
      </mesh>
      {[-1.35, 1.35].map((x) => (
        <mesh key={x} position={[x, 0.05, -7]}>
          <boxGeometry args={[0.35, 0.12, 24]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
      ))}
      <mesh position={[0, 0.9, -19.2]}>
        <boxGeometry args={[3.2, 1.8, 0.4]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {/* Gutters */}
      {[-1.55, 1.55].map((x) => (
        <mesh key={`g-${x}`} position={[x, -0.08, -7]}>
          <boxGeometry args={[0.55, 0.08, 24]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
      ))}
    </group>
  )
}

function Pin({
  position,
  up,
}: {
  position: [number, number, number]
  up: boolean
}) {
  if (!up) {
    return (
      <group position={[position[0] + 0.25, 0.08, position[2]]} rotation={[0, 0, Math.PI / 2]}>
        <mesh>
          <capsuleGeometry args={[0.07, 0.28, 4, 8]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      </group>
    )
  }
  return (
    <group position={position}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <capsuleGeometry args={[0.08, 0.28, 4, 10]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[0, 0.42, 0.02]}>
        <torusGeometry args={[0.055, 0.012, 6, 12]} />
        <meshStandardMaterial color="#dc2626" />
      </mesh>
    </group>
  )
}

function Players({
  snap,
  character,
}: {
  snap: BowlingSnapshot
  character: MiiCharacter
}) {
  const phase = useRef(0)
  useFrame((_, dt) => {
    phase.current += dt
  })
  const swing =
    snap.phase === 'charge'
      ? snap.power * 0.85
      : snap.phase === 'roll'
        ? 0.9
        : 0
  return (
    <Mii
      color={character.jersey}
      accent={character.accent}
      skin={character.skin}
      gear="none"
      position={[snap.aimX * 0.45, 0, 3.1]}
      rotationY={Math.PI}
      swing={swing}
      movePhase={phase.current}
    />
  )
}

function CameraRig({ snap }: { snap: BowlingSnapshot }) {
  useFrame((state) => {
    const follow =
      snap.phase === 'roll' || snap.phase === 'result'
        ? snap.ball.z
        : 2.5
    state.camera.position.x += (snap.ball.x * 0.35 - state.camera.position.x) * 0.08
    state.camera.position.y = 2.4
    state.camera.position.z += (follow + 5.5 - state.camera.position.z) * 0.08
    state.camera.lookAt(snap.ball.x * 0.4, 0.6, Math.min(-2, follow - 4))
  })
  return null
}

export function BowlingScene({
  snapshot,
  character,
}: {
  snapshot: BowlingSnapshot
  character: MiiCharacter
}) {
  const fog = useMemo(() => ['#9fd6ff', 18, 48] as [string, number, number], [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.4]}
      camera={{ position: [0, 2.4, 8], fov: 46, near: 0.1, far: 80 }}
    >
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#b8e4ff', '#8eb157', 0.5]} />
      <directionalLight castShadow intensity={1.1} position={[6, 12, 4]} />
      <Lane />
      {PIN_SPOTS.map(([x, z], i) => (
        <Pin key={i} position={[x, 0, z]} up={snapshot.pins[i] ?? false} />
      ))}
      <Players snap={snapshot} character={character} />
      {(snapshot.phase === 'roll' ||
        snapshot.phase === 'result' ||
        snapshot.phase === 'charge' ||
        snapshot.phase === 'aim') && (
        <BowlingBall
          position={[
            snapshot.phase === 'aim' || snapshot.phase === 'charge'
              ? snapshot.aimX * 0.35
              : snapshot.ball.x,
            0.22,
            snapshot.phase === 'aim' || snapshot.phase === 'charge'
              ? 2.2
              : snapshot.ball.z,
          ]}
          color={character.accent}
        />
      )}
      <CameraRig snap={snapshot} />
    </Canvas>
  )
}
