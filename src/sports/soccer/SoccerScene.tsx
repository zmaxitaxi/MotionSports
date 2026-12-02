import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Mii } from '../../shared/Mii'
import type { SoccerSnapshot } from './match'

function Pitch() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[30, 40]} />
        <meshStandardMaterial color="#6fcf5a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2]} receiveShadow>
        <planeGeometry args={[16, 22]} />
        <meshStandardMaterial color="#5fbf4a" />
      </mesh>
      {/* penalty box lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 5.5]}>
        <planeGeometry args={[8, 0.08]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* goal */}
      <mesh position={[-2.2, 1.2, 8.2]}>
        <boxGeometry args={[0.12, 2.4, 0.12]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[2.2, 1.2, 8.2]}>
        <boxGeometry args={[0.12, 2.4, 0.12]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[0, 2.35, 8.2]}>
        <boxGeometry args={[4.52, 0.12, 0.12]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[0, 1.15, 8.35]}>
        <planeGeometry args={[4.3, 2.2]} />
        <meshStandardMaterial color="#e2e8f0" transparent opacity={0.35} />
      </mesh>
    </group>
  )
}

function Ball({ snap }: { snap: SoccerSnapshot }) {
  const x = snap.ball.x * 2.1
  const y = snap.ball.y
  const z = 1.2 + snap.ball.z * 5.5
  return (
    <group position={[x, y, z]}>
      <mesh castShadow>
        <sphereGeometry args={[0.18, 16, 16]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -y + 0.02, 0]}>
        <circleGeometry args={[0.2, 12]} />
        <meshBasicMaterial color="#000" transparent opacity={0.2} />
      </mesh>
    </group>
  )
}

function Players({ snap }: { snap: SoccerSnapshot }) {
  const phase = useRef(0)
  useFrame((_, dt) => {
    phase.current += dt * 2
  })
  const kickSwing =
    snap.phase === 'flight' && snap.kicker === 'player' ? 0.8 : snap.aimX * 0.15
  return (
    <>
      <Mii
        color="#3b82f6"
        accent="#1d4ed8"
        position={[snap.kicker === 'player' ? snap.aimX * 0.4 : 0, 0, 0.6]}
        rotationY={0}
        swing={kickSwing}
        movePhase={phase.current}
      />
      <Mii
        color="#ef5b4d"
        accent="#c2410c"
        skin="#efd0b5"
        position={[snap.diveX * 1.8, 0, 7.6]}
        rotationY={Math.PI}
        crouch={Math.abs(snap.diveX) > 0.55 ? 0.35 : 0}
        movePhase={phase.current * 0.7}
        scale={1.05}
      />
    </>
  )
}

function CameraRig() {
  useFrame((state) => {
    state.camera.position.set(0, 3.2, -4.5)
    state.camera.lookAt(0, 1.2, 5)
  })
  return null
}

export function SoccerScene({ snapshot }: { snapshot: SoccerSnapshot }) {
  const fog = useMemo(() => ['#9fd6ff', 14, 48] as [string, number, number], [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 3.2, -4.5], fov: 45, near: 0.1, far: 70 }}
    >
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.85} />
      <directionalLight castShadow intensity={1.15} position={[6, 12, -2]} />
      <Pitch />
      <Players snap={snapshot} />
      <Ball snap={snapshot} />
      <CameraRig />
    </Canvas>
  )
}
