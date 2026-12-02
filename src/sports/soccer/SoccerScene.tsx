import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { SoccerBall } from '../../shared/balls'
import { Mii } from '../../shared/Mii'
import type { SoccerSnapshot } from './match'

function Line({
  position,
  size,
}: {
  position: [number, number, number]
  size: [number, number]
}) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={position}>
      <planeGeometry args={size} />
      <meshStandardMaterial color="#f8fafc" />
    </mesh>
  )
}

function Pitch() {
  return (
    <group>
      {/* Outer grass */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 4]} receiveShadow>
        <circleGeometry args={[36, 48]} />
        <meshStandardMaterial color="#4f9a3d" />
      </mesh>

      {/* Striped pitch */}
      {Array.from({ length: 10 }, (_, i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.01, i * 1.6 - 0.4]}
          receiveShadow
        >
          <planeGeometry args={[14, 1.6]} />
          <meshStandardMaterial color={i % 2 === 0 ? '#62b84f' : '#58a948'} />
        </mesh>
      ))}

      {/* Touchlines / goal line */}
      <Line position={[0, 0.02, -0.5]} size={[12.2, 0.08]} />
      <Line position={[0, 0.02, 11.2]} size={[12.2, 0.08]} />
      <Line position={[-6.1, 0.02, 5.35]} size={[0.08, 11.8]} />
      <Line position={[6.1, 0.02, 5.35]} size={[0.08, 11.8]} />

      {/* Penalty box */}
      <Line position={[0, 0.025, 8.4]} size={[8.2, 0.07]} />
      <Line position={[-4.1, 0.025, 9.8]} size={[0.07, 2.9]} />
      <Line position={[4.1, 0.025, 9.8]} size={[0.07, 2.9]} />
      <Line position={[0, 0.025, 11.15]} size={[8.2, 0.07]} />

      {/* 6-yard box */}
      <Line position={[0, 0.028, 10.2]} size={[3.6, 0.06]} />
      <Line position={[-1.8, 0.028, 10.7]} size={[0.06, 1.05]} />
      <Line position={[1.8, 0.028, 10.7]} size={[0.06, 1.05]} />

      {/* Penalty spot */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 7.2]}>
        <circleGeometry args={[0.12, 16]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>

      {/* Penalty arc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.026, 7.2]}>
        <ringGeometry args={[1.65, 1.72, 28, 1, Math.PI * 0.15, Math.PI * 0.7]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>

      {/* Center-ish mark near kicker */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0.9]}>
        <circleGeometry args={[0.14, 16]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>

      {/* Goal frame */}
      <mesh position={[-2.35, 1.25, 11.25]} castShadow>
        <boxGeometry args={[0.14, 2.5, 0.14]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.2} roughness={0.35} />
      </mesh>
      <mesh position={[2.35, 1.25, 11.25]} castShadow>
        <boxGeometry args={[0.14, 2.5, 0.14]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.2} roughness={0.35} />
      </mesh>
      <mesh position={[0, 2.45, 11.25]}>
        <boxGeometry args={[4.84, 0.14, 0.14]} />
        <meshStandardMaterial color="#f8fafc" metalness={0.2} roughness={0.35} />
      </mesh>
      {/* Goal depth posts */}
      <mesh position={[-2.35, 1.25, 12.05]}>
        <boxGeometry args={[0.12, 2.5, 0.12]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[2.35, 1.25, 12.05]}>
        <boxGeometry args={[0.12, 2.5, 0.12]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[0, 2.45, 12.05]}>
        <boxGeometry args={[4.84, 0.12, 0.12]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      {/* Net */}
      <mesh position={[0, 1.2, 11.65]}>
        <boxGeometry args={[4.6, 2.35, 0.78]} />
        <meshStandardMaterial color="#dbe4f0" transparent opacity={0.28} />
      </mesh>

      {/* Simple stands */}
      <mesh position={[0, 1.6, 14.5]}>
        <boxGeometry args={[16, 3.2, 1.2]} />
        <meshStandardMaterial color="#3f7d52" />
      </mesh>
      <mesh position={[-8.2, 1.8, 6]}>
        <boxGeometry args={[1.4, 3.6, 12]} />
        <meshStandardMaterial color="#3a734c" />
      </mesh>
      <mesh position={[8.2, 1.8, 6]}>
        <boxGeometry args={[1.4, 3.6, 12]} />
        <meshStandardMaterial color="#3a734c" />
      </mesh>
    </group>
  )
}

function Ball({ snap }: { snap: SoccerSnapshot }) {
  const x = snap.ball.x * 2.15
  const y = 0.2 + snap.ball.y
  const z = 1.0 + snap.ball.z * 8.4
  return <SoccerBall position={[x, y, z]} radius={0.2} />
}

function Players({ snap }: { snap: SoccerSnapshot }) {
  const phase = useRef(0)
  useFrame((_, dt) => {
    phase.current += dt * 2
  })
  const kickerKick =
    snap.kickAmount > 0.05
      ? snap.kickAmount
      : Math.min(0.35, Math.abs(snap.aimX) * 0.25)
  const keeperDive = snap.diveX
  const keeperReach = Math.max(snap.reach, snap.diveY)
  return (
    <>
      <Mii
        color="#1d4ed8"
        accent="#172554"
        gear="none"
        position={[
          snap.kicker === 'player' ? snap.aimX * 0.55 : snap.aimX * 0.35,
          0,
          0.75,
        ]}
        rotationY={0}
        kick={kickerKick}
        kickSide={snap.kickSide}
        movePhase={phase.current}
      />
      <Mii
        color="#dc2626"
        accent="#7f1d1d"
        skin="#efd0b5"
        gear="none"
        position={[snap.diveX * 1.9, 0, 10.55]}
        rotationY={Math.PI}
        dive={keeperDive}
        reach={keeperReach}
        crouch={keeperReach > 0.55 ? 0 : Math.min(0.35, Math.abs(keeperDive) * 0.2)}
        movePhase={phase.current * 0.7}
        scale={1.05}
      />
    </>
  )
}

function CameraRig({ snap }: { snap: SoccerSnapshot }) {
  useFrame((state) => {
    const ballZ = 1.0 + snap.ball.z * 8.4
    const ballX = snap.ball.x * 2.15
    // Slightly elevated broadcast angle behind the penalty spot.
    state.camera.position.x += (ballX * 0.15 - state.camera.position.x) * 0.06
    state.camera.position.y = 3.6
    state.camera.position.z = -3.2
    state.camera.lookAt(ballX * 0.35, 1.1, Math.max(4.5, ballZ * 0.75))
  })
  return null
}

export function SoccerScene({ snapshot }: { snapshot: SoccerSnapshot }) {
  const fog = useMemo(() => ['#87c6ff', 16, 52] as [string, number, number], [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 3.6, -3.2], fov: 46, near: 0.1, far: 80 }}
    >
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.8} />
      <hemisphereLight args={['#b9e0ff', '#6faf55', 0.55]} />
      <directionalLight castShadow intensity={1.2} position={[7, 14, 2]} />
      <mesh position={[9, 10, -8]}>
        <sphereGeometry args={[2.4, 16, 16]} />
        <meshBasicMaterial color="#ffe566" />
      </mesh>
      <Pitch />
      <Players snap={snapshot} />
      <Ball snap={snapshot} />
      <CameraRig snap={snapshot} />
    </Canvas>
  )
}
