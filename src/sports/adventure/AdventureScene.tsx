import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Mii } from '../../shared/Mii'
import type { AdventureSnapshot } from './run'

const LANE_X = { [-1]: -1.6, 0: 0, 1: 1.6 } as const

function Trail({ snap }: { snap: AdventureSnapshot }) {
  const offset = (snap.distance * 0.35) % 4
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -8]} receiveShadow>
        <planeGeometry args={[40, 60]} />
        <meshStandardMaterial color="#6fcf5a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -6]} receiveShadow>
        <planeGeometry args={[5.2, 40]} />
        <meshStandardMaterial color="#c4a574" />
      </mesh>
      {[-2.5, 2.5].map((x) => (
        <mesh key={x} position={[x, 0.05, -6]}>
          <boxGeometry args={[0.18, 0.1, 40]} />
          <meshStandardMaterial color="#8b5a2b" />
        </mesh>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.01, -i * 4 + offset]}
        >
          <planeGeometry args={[0.35, 1.4]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      ))}
    </group>
  )
}

function Obstacles({ snap }: { snap: AdventureSnapshot }) {
  return (
    <group>
      {snap.obstacles.map((obs) => {
        const x = LANE_X[obs.lane]
        if (obs.kind === 'rock') {
          return (
            <mesh key={obs.id} position={[x, 0.35, obs.z]} castShadow>
              <dodecahedronGeometry args={[0.45, 0]} />
              <meshStandardMaterial color="#78716c" />
            </mesh>
          )
        }
        return (
          <mesh key={obs.id} position={[x, 0.85, obs.z]} castShadow>
            <boxGeometry args={[1.1, 1.5, 0.25]} />
            <meshStandardMaterial color="#f59e0b" />
          </mesh>
        )
      })}
    </group>
  )
}

function Runner({ snap }: { snap: AdventureSnapshot }) {
  const phase = useRef(0)
  useFrame((_, dt) => {
    phase.current += dt * (2 + snap.speed * 0.25)
  })
  return (
    <Mii
      color="#22c55e"
      accent="#15803d"
      position={[LANE_X[snap.lane], snap.y, 0.4]}
      rotationY={Math.PI}
      movePhase={phase.current}
      crouch={snap.crouching ? 1 : 0}
      swing={snap.jumping ? 0.4 : 0}
    />
  )
}

function CameraRig({ snap }: { snap: AdventureSnapshot }) {
  useFrame((state) => {
    const x = LANE_X[snap.lane] * 0.35
    state.camera.position.x += (x - state.camera.position.x) * 0.08
    state.camera.position.y = 2.8 + snap.y * 0.2
    state.camera.position.z = 5.5
    state.camera.lookAt(LANE_X[snap.lane] * 0.2, 1 + snap.y, -4)
  })
  return null
}

export function AdventureScene({ snapshot }: { snapshot: AdventureSnapshot }) {
  const fog = useMemo(() => ['#9fd6ff', 10, 42] as [string, number, number], [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 2.8, 5.5], fov: 50, near: 0.1, far: 70 }}
    >
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.85} />
      <directionalLight castShadow intensity={1.1} position={[6, 10, 4]} />
      <Trail snap={snapshot} />
      <Obstacles snap={snapshot} />
      <Runner snap={snapshot} />
      <CameraRig snap={snapshot} />
    </Canvas>
  )
}
