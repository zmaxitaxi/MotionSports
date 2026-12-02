import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Athlete } from './Athlete'
import type { SprintSnapshot } from './race'

type SprintSceneProps = {
  snapshot: SprintSnapshot
}

const LANE_X = { rivalA: -2.1, player: 0, rivalB: 2.1 } as const
const TRACK_SCALE = 0.42
const TRACK_LENGTH = 100 * TRACK_SCALE

function Track() {
  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, -TRACK_LENGTH / 2]}
        receiveShadow
      >
        <planeGeometry args={[7.2, TRACK_LENGTH + 8]} />
        <meshStandardMaterial color="#1f6b4a" />
      </mesh>
      {([-3.15, -1.05, 1.05, 3.15] as const).map((x) => (
        <mesh
          key={x}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[x, 0.01, -TRACK_LENGTH / 2]}
        >
          <planeGeometry args={[0.06, TRACK_LENGTH + 4]} />
          <meshStandardMaterial color="#f4f0e4" />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0.4]}>
        <planeGeometry args={[6.4, 0.18]} />
        <meshStandardMaterial
          color="#f7d448"
          emissive="#9a7a10"
          emissiveIntensity={0.35}
        />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.02, -TRACK_LENGTH]}
      >
        <planeGeometry args={[6.4, 0.22]} />
        <meshStandardMaterial
          color="#f2f5ff"
          emissive="#dce7ff"
          emissiveIntensity={0.25}
        />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => {
        const z = -((i + 1) * 10 * TRACK_SCALE)
        return (
          <mesh
            key={i}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.015, z]}
          >
            <planeGeometry args={[6.2, 0.05]} />
            <meshStandardMaterial color="#d8c9a2" transparent opacity={0.55} />
          </mesh>
        )
      })}
    </group>
  )
}

function Skyfield() {
  return (
    <>
      <color attach="background" args={['#87b7ff']} />
      <fog attach="fog" args={['#9fc4ff', 18, 70]} />
      <ambientLight intensity={0.72} />
      <directionalLight
        castShadow
        intensity={1.35}
        position={[8, 14, 6]}
        shadow-mapSize={[1024, 1024]}
      />
      <mesh position={[0, 8, -48]}>
        <sphereGeometry args={[3.2, 16, 16]} />
        <meshBasicMaterial color="#ffe29a" />
      </mesh>
    </>
  )
}

function CameraRig({ playerDistance }: { playerDistance: number }) {
  const camera = useThree((state) => state.camera)
  useFrame(() => {
    const targetZ = -playerDistance * TRACK_SCALE
    camera.position.x += (0 - camera.position.x) * 0.08
    camera.position.y += (5.4 - camera.position.y) * 0.08
    camera.position.z += (targetZ + 7.5 - camera.position.z) * 0.12
    camera.lookAt(0, 1.1, targetZ - 4)
  })
  return null
}

export function SprintScene({ snapshot }: SprintSceneProps) {
  const byId = Object.fromEntries(
    snapshot.runners.map((runner) => [runner.id, runner]),
  ) as Record<
    'player' | 'rivalA' | 'rivalB',
    SprintSnapshot['runners'][number]
  >

  return (
    <Canvas
      shadows
      camera={{
        position: [0, 5.4, 7.5],
        fov: 42,
        near: 0.1,
        far: 120,
      }}
    >
      <Skyfield />
      <Track />
      <Athlete
        color="#2f6fed"
        accent="#9ec1ff"
        laneX={LANE_X.player}
        distance={byId.player.distance}
        speed={byId.player.speed}
        finished={byId.player.finishTimeMs !== null}
      />
      <Athlete
        color="#d4552f"
        accent="#ffb39a"
        laneX={LANE_X.rivalA}
        distance={byId.rivalA.distance}
        speed={byId.rivalA.speed}
        finished={byId.rivalA.finishTimeMs !== null}
      />
      <Athlete
        color="#2f9e6b"
        accent="#9dffc8"
        laneX={LANE_X.rivalB}
        distance={byId.rivalB.distance}
        speed={byId.rivalB.speed}
        finished={byId.rivalB.finishTimeMs !== null}
      />
      <CameraRig playerDistance={byId.player.distance} />
    </Canvas>
  )
}
