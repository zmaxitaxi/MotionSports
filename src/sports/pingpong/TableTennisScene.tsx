import { useMemo } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import type { PingPongSnapshot } from './match'

const TABLE_Y = 0.76

function Room() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial color="#c4a574" />
      </mesh>
      <mesh position={[0, 2.4, -4.5]}>
        <planeGeometry args={[14, 5]} />
        <meshStandardMaterial color="#b45a45" />
      </mesh>
      <mesh position={[-5.5, 2.4, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[12, 5]} />
        <meshStandardMaterial color="#a85240" />
      </mesh>
      <mesh position={[5.5, 2.4, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[12, 5]} />
        <meshStandardMaterial color="#a85240" />
      </mesh>
    </group>
  )
}

function Table() {
  return (
    <group>
      <mesh position={[0, TABLE_Y, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.52, 0.05, 2.74]} />
        <meshStandardMaterial color="#2f9fdb" />
      </mesh>
      {/* white lines */}
      <mesh position={[0, TABLE_Y + 0.028, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.5, 2.72]} />
        <meshStandardMaterial color="#2f9fdb" />
      </mesh>
      <mesh position={[0, TABLE_Y + 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.03, 2.7]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* border */}
      {[
        [0, 1.35],
        [0, -1.35],
      ].map(([x, z], i) => (
        <mesh
          key={`hz-${i}`}
          position={[x, TABLE_Y + 0.031, z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[1.5, 0.03]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      {[
        [0.75, 0],
        [-0.75, 0],
      ].map(([x, z], i) => (
        <mesh
          key={`vt-${i}`}
          position={[x, TABLE_Y + 0.031, z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[0.03, 2.72]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      {/* legs */}
      {[
        [-0.65, -1.15],
        [0.65, -1.15],
        [-0.65, 1.15],
        [0.65, 1.15],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x, TABLE_Y / 2, z]}>
          <boxGeometry args={[0.08, TABLE_Y, 0.08]} />
          <meshStandardMaterial color="#6b7280" />
        </mesh>
      ))}
      {/* net */}
      <mesh position={[-0.78, TABLE_Y + 0.08, 0]}>
        <boxGeometry args={[0.04, 0.16, 0.04]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0.78, TABLE_Y + 0.08, 0]}>
        <boxGeometry args={[0.04, 0.16, 0.04]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0, TABLE_Y + 0.15, 0]}>
        <boxGeometry args={[1.56, 0.02, 0.03]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[0, TABLE_Y + 0.08, 0]}>
        <planeGeometry args={[1.52, 0.14]} />
        <meshStandardMaterial color="#111827" transparent opacity={0.55} />
      </mesh>
    </group>
  )
}

function Paddle({
  x,
  y,
  z,
  color,
  scale = 1,
}: {
  x: number
  y: number
  z: number
  color: string
  scale?: number
}) {
  return (
    <group position={[x, TABLE_Y + y, z]} scale={scale} rotation={[0.35, 0, 0.15]}>
      <mesh position={[0, 0, 0]} castShadow>
        <boxGeometry args={[0.28, 0.02, 0.32]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0, -0.22]} rotation={[0.2, 0, 0]}>
        <cylinderGeometry args={[0.025, 0.03, 0.18, 8]} />
        <meshStandardMaterial color="#e8c9a0" />
      </mesh>
    </group>
  )
}

function Ball({ snap }: { snap: PingPongSnapshot }) {
  return (
    <group position={[snap.ball.x, snap.ball.y, snap.ball.z]}>
      <mesh castShadow>
        <sphereGeometry args={[0.028, 14, 14]} />
        <meshStandardMaterial color="#ffffff" emissive="#fff7e0" emissiveIntensity={0.15} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, TABLE_Y + 0.031 - snap.ball.y, 0]}
      >
        <circleGeometry args={[0.04, 12]} />
        <meshBasicMaterial color="#000" transparent opacity={0.25} />
      </mesh>
    </group>
  )
}

function CameraRig({ snap }: { snap: PingPongSnapshot }) {
  useFrame((state) => {
    const tx = snap.player.x * 0.35
    state.camera.position.x += (tx - state.camera.position.x) * 0.1
    state.camera.position.y = 1.35
    state.camera.position.z = -2.35
    state.camera.lookAt(snap.ball.x * 0.4, TABLE_Y + 0.15, snap.ball.z * 0.55)
  })
  return null
}

export function TableTennisScene({ snapshot }: { snapshot: PingPongSnapshot }) {
  const fog = useMemo(() => ['#d7c4a8', 6, 16] as [string, number, number], [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 1.35, -2.35], fov: 55, near: 0.05, far: 40 }}
    >
      <color attach="background" args={['#d7c4a8']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.7} />
      <directionalLight castShadow intensity={1.1} position={[3, 6, -2]} />
      <Room />
      <Table />
      <Paddle
        x={snapshot.player.x}
        y={snapshot.player.y}
        z={-1.25}
        color="#e11d48"
        scale={1.15}
      />
      <Paddle
        x={snapshot.rival.x}
        y={snapshot.rival.y}
        z={1.25}
        color="#2563eb"
        scale={0.95}
      />
      <Ball snap={snapshot} />
      <CameraRig snap={snapshot} />
    </Canvas>
  )
}
