import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Mii } from '../../shared/Mii'
import type { TennisSnapshot } from './match'

export type TennisView = 'solo' | 'p1' | 'p2'

function Court() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[40, 48]} />
        <meshStandardMaterial color="#7ed957" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[10.5, 22]} />
        <meshStandardMaterial color="#5fbf4a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[8.2, 18]} />
        <meshStandardMaterial color="#6fd65a" />
      </mesh>
      {[
        [0, 0.02, -9, 8.2, 0.08],
        [0, 0.02, 9, 8.2, 0.08],
        [-4.1, 0.02, 0, 0.08, 18],
        [4.1, 0.02, 0, 0.08, 18],
        [0, 0.02, 0, 0.06, 18],
      ].map(([x, y, z, w, h], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, y, z]}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      <mesh position={[-4.2, 0.55, 0]}>
        <boxGeometry args={[0.12, 1.1, 0.12]} />
        <meshStandardMaterial color="#2a3344" />
      </mesh>
      <mesh position={[4.2, 0.55, 0]}>
        <boxGeometry args={[0.12, 1.1, 0.12]} />
        <meshStandardMaterial color="#2a3344" />
      </mesh>
      <mesh position={[0, 1.05, 0]}>
        <boxGeometry args={[8.4, 0.06, 0.06]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 0.55, 0]}>
        <planeGeometry args={[8.2, 0.95]} />
        <meshStandardMaterial color="#1a2433" transparent opacity={0.55} />
      </mesh>
      <mesh position={[0, 1.1, -12]}>
        <boxGeometry args={[18, 2.2, 0.4]} />
        <meshStandardMaterial color="#4cae3d" />
      </mesh>
      {[-7, -3.5, 0, 3.5, 7].map((x) => (
        <group key={x} position={[x, 0, -13.5]}>
          <mesh position={[0, 1.2, 0]}>
            <cylinderGeometry args={[0.18, 0.22, 2.4, 8]} />
            <meshStandardMaterial color="#8b5a2b" />
          </mesh>
          <mesh position={[0, 3.1, 0]}>
            <sphereGeometry args={[1.35, 12, 12]} />
            <meshStandardMaterial color="#3f9a36" />
          </mesh>
        </group>
      ))}
      <group position={[7.5, 0, 2]}>
        <mesh position={[0, 1.4, 0]}>
          <boxGeometry args={[3.2, 2.8, 6]} />
          <meshStandardMaterial color="#6bbf55" />
        </mesh>
        <mesh position={[0, 3.1, 0]}>
          <boxGeometry args={[3.6, 0.25, 6.4]} />
          <meshStandardMaterial color="#4f9a40" />
        </mesh>
      </group>
    </group>
  )
}

function Ball({ snap }: { snap: TennisSnapshot }) {
  const x = snap.ball.x * 3.6
  const z = snap.ball.z * 8.5
  const y = 0.35 + snap.ball.y * 1.4
  return (
    <group position={[x, y, z]}>
      <mesh castShadow>
        <sphereGeometry args={[0.14, 16, 16]} />
        <meshStandardMaterial color="#ffe566" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -y + 0.02, 0]}>
        <circleGeometry args={[0.16, 12]} />
        <meshBasicMaterial color="#000" transparent opacity={0.2} />
      </mesh>
    </group>
  )
}

function Players({ snap }: { snap: TennisSnapshot }) {
  const phase = useRef(0)
  useFrame((_, dt) => {
    phase.current += dt * (1.5 + Math.abs(snap.playerX) * 2)
  })
  const swing = Math.max(0, 1 - snap.swingCooldown / 0.35)
  return (
    <>
      <Mii
        color="#3b82f6"
        accent="#1d4ed8"
        position={[snap.playerX * 3.4, 0, -7.2]}
        rotationY={0}
        swing={snap.swingCooldown > 0 ? swing : 0}
        movePhase={phase.current}
      />
      <Mii
        color="#ef5b4d"
        accent="#c2410c"
        skin="#efd0b5"
        position={[snap.rivalX * 3.4, 0, 7.2]}
        rotationY={Math.PI}
        movePhase={phase.current * 0.9 + 1}
      />
    </>
  )
}

function CameraRig({
  snap,
  view,
}: {
  snap: TennisSnapshot
  view: TennisView
}) {
  useFrame((state) => {
    if (view === 'p2') {
      const targetX = snap.rivalX * 2.2
      state.camera.position.x += (targetX - state.camera.position.x) * 0.1
      state.camera.position.y = 3.4
      state.camera.position.z = 11.2
      state.camera.lookAt(snap.ball.x * 2.2, 1.1, snap.ball.z * 6)
      return
    }
    const targetX = snap.playerX * 2.2
    state.camera.position.x += (targetX - state.camera.position.x) * 0.08
    state.camera.position.y = 3.4
    state.camera.position.z = -11.2
    state.camera.lookAt(snap.ball.x * 2.2, 1.1, snap.ball.z * 6)
  })
  return null
}

export function TennisScene({
  snapshot,
  view = 'solo',
}: {
  snapshot: TennisSnapshot
  view?: TennisView
}) {
  const fog = useMemo(() => ['#9fd6ff', 18, 55] as [string, number, number], [])
  const cam =
    view === 'p2'
      ? ([0, 3.4, 11.2] as [number, number, number])
      : ([0, 3.4, -11.2] as [number, number, number])

  return (
    <Canvas
      shadows
      dpr={[1, 1.4]}
      camera={{ position: cam, fov: 42, near: 0.1, far: 80 }}
    >
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#b8e4ff', '#8fd46a', 0.55]} />
      <directionalLight
        castShadow
        intensity={1.15}
        position={view === 'p2' ? [-8, 14, 6] : [8, 14, -6]}
        shadow-mapSize={[1024, 1024]}
      />
      <mesh position={[10, 11, -20]}>
        <sphereGeometry args={[2.8, 16, 16]} />
        <meshBasicMaterial color="#ffe566" />
      </mesh>
      <Court />
      <Players snap={snapshot} />
      <Ball snap={snapshot} />
      <CameraRig snap={snapshot} view={view} />
    </Canvas>
  )
}
