import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Athlete } from './Athlete'
import type { SprintSnapshot } from './race'

type SprintSceneProps = {
  snapshot: SprintSnapshot
}

const LANE_X = { rivalA: -2.1, player: 0, rivalB: 2.1 } as const
const TRACK_SCALE = 0.42
const TRACK_LENGTH = 100 * TRACK_SCALE

function Cloud({
  position,
  scale = 1,
}: {
  position: [number, number, number]
  scale?: number
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[1.1, 12, 12]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </mesh>
      <mesh position={[0.9, -0.1, 0.1]}>
        <sphereGeometry args={[0.85, 12, 12]} />
        <meshStandardMaterial color="#ffffff" roughness={1} />
      </mesh>
      <mesh position={[-0.85, -0.15, -0.05]}>
        <sphereGeometry args={[0.75, 12, 12]} />
        <meshStandardMaterial color="#f7fbff" roughness={1} />
      </mesh>
    </group>
  )
}

function Track() {
  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, -TRACK_LENGTH / 2]}
        receiveShadow
      >
        <planeGeometry args={[40, TRACK_LENGTH + 30]} />
        <meshStandardMaterial color="#7ed957" />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, -TRACK_LENGTH / 2]}
        receiveShadow
      >
        <planeGeometry args={[7.4, TRACK_LENGTH + 8]} />
        <meshStandardMaterial color="#3cb878" />
      </mesh>
      {([-3.2, -1.07, 1.07, 3.2] as const).map((x) => (
        <mesh
          key={x}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[x, 0.012, -TRACK_LENGTH / 2]}
        >
          <planeGeometry args={[0.08, TRACK_LENGTH + 4]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0.45]}>
        <planeGeometry args={[6.6, 0.22]} />
        <meshStandardMaterial color="#ffd84d" />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.02, -TRACK_LENGTH]}
      >
        <planeGeometry args={[6.6, 0.28]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {Array.from({ length: 10 }, (_, i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.015, -((i + 1) * 10 * TRACK_SCALE)]}
        >
          <planeGeometry args={[6.3, 0.05]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.55} />
        </mesh>
      ))}
    </group>
  )
}

function Skyfield() {
  return (
    <>
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={['#9fd6ff', 22, 78]} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#b8e4ff', '#8fd46a', 0.55]} />
      <directionalLight
        castShadow
        intensity={1.2}
        position={[10, 16, 8]}
        shadow-mapSize={[1024, 1024]}
      />
      <mesh position={[10, 12, -40]}>
        <sphereGeometry args={[3.6, 18, 18]} />
        <meshBasicMaterial color="#ffe566" />
      </mesh>
      <Cloud position={[-8, 9, -28]} scale={1.4} />
      <Cloud position={[7, 10, -34]} scale={1.1} />
      <Cloud position={[0, 11, -46]} scale={1.7} />
    </>
  )
}

function CameraRig({ playerDistance }: { playerDistance: number }) {
  const camera = useThree((state) => state.camera)
  useFrame(() => {
    const targetZ = -playerDistance * TRACK_SCALE
    camera.position.x += (0 - camera.position.x) * 0.08
    camera.position.y += (5.2 - camera.position.y) * 0.08
    camera.position.z += (targetZ + 7.8 - camera.position.z) * 0.12
    camera.lookAt(0, 1.2, targetZ - 4)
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
      dpr={[1, 1.5]}
      camera={{
        position: [0, 5.2, 7.8],
        fov: 42,
        near: 0.1,
        far: 120,
      }}
    >
      <Skyfield />
      <Track />
      <Athlete
        color="#3b82f6"
        accent="#1d4ed8"
        laneX={LANE_X.player}
        distance={byId.player.distance}
        speed={byId.player.speed}
        finished={byId.player.finishTimeMs !== null}
      />
      <Athlete
        color="#ef5b4d"
        accent="#c2410c"
        skin="#efd0b5"
        laneX={LANE_X.rivalA}
        distance={byId.rivalA.distance}
        speed={byId.rivalA.speed}
        finished={byId.rivalA.finishTimeMs !== null}
      />
      <Athlete
        color="#22c55e"
        accent="#15803d"
        skin="#e8c2a0"
        laneX={LANE_X.rivalB}
        distance={byId.rivalB.distance}
        speed={byId.rivalB.speed}
        finished={byId.rivalB.finishTimeMs !== null}
      />
      <CameraRig playerDistance={byId.player.distance} />
    </Canvas>
  )
}
