import { useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Athlete } from './Athlete'
import { FINISH_M, MARKER_M, TRACK_LENGTH, TRACK_SCALE } from './constants'
import type { SprintSnapshot } from './race'

type SprintSceneProps = {
  snapshot: SprintSnapshot
}

const LANE_X = { rivalA: -2.1, player: 0, rivalB: 2.1 } as const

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

function FinishArch() {
  const z = -TRACK_LENGTH
  return (
    <group position={[0, 0, z]}>
      <mesh position={[-3.4, 2.2, 0]}>
        <boxGeometry args={[0.28, 4.4, 0.28]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[3.4, 2.2, 0]}>
        <boxGeometry args={[0.28, 4.4, 0.28]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 4.3, 0]}>
        <boxGeometry args={[7.2, 0.55, 0.35]} />
        <meshStandardMaterial color="#ff8a3d" />
      </mesh>
      <mesh position={[0, 4.3, 0.22]}>
        <boxGeometry args={[4.4, 0.28, 0.08]} />
        <meshStandardMaterial color="#ffd84d" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <planeGeometry args={[6.8, 0.45]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  )
}

function DistancePosts() {
  return (
    <group>
      {Array.from({ length: FINISH_M / MARKER_M }, (_, i) => {
        const meters = (i + 1) * MARKER_M
        const z = -meters * TRACK_SCALE
        const isFinish = meters === FINISH_M
        return (
          <group key={meters} position={[3.7, 0, z]}>
            <mesh position={[0, 0.55, 0]}>
              <boxGeometry args={[0.12, 1.1, 0.12]} />
              <meshStandardMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0.35, 1.05, 0]}>
              <boxGeometry args={[0.7, 0.38, 0.08]} />
              <meshStandardMaterial color={isFinish ? '#ff8a3d' : '#4ea1ff'} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

function Track() {
  return (
    <group>
      {/* Huge ground so the grass meets the sky without a hard cut. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, -TRACK_LENGTH / 2]} receiveShadow>
        <circleGeometry args={[120, 48]} />
        <meshStandardMaterial color="#8fe36a" />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, -TRACK_LENGTH / 2]}
        receiveShadow
      >
        <planeGeometry args={[44, TRACK_LENGTH + 34]} />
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
      {Array.from({ length: FINISH_M / MARKER_M - 1 }, (_, i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.015, -((i + 1) * MARKER_M * TRACK_SCALE)]}
        >
          <planeGeometry args={[6.3, 0.05]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.55} />
        </mesh>
      ))}
      <FinishArch />
      <DistancePosts />
    </group>
  )
}

function Skyfield() {
  return (
    <>
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={['#9fd6ff', 24, 90]} />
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
      <Cloud position={[0, 11, -52]} scale={1.7} />
    </>
  )
}

function CameraRig({ followDistance }: { followDistance: number }) {
  const camera = useThree((state) => state.camera)
  const lastDistance = useRef(followDistance)
  useFrame(() => {
    const targetZ = -followDistance * TRACK_SCALE
    const desired = {
      x: 0,
      y: 5.4,
      z: targetZ + 8.2,
    }
    // Snap instantly on reset / Play Again so the view doesn't whip back.
    const resetJump = lastDistance.current - followDistance > 8
    lastDistance.current = followDistance
    if (resetJump) {
      camera.position.set(desired.x, desired.y, desired.z)
    } else {
      camera.position.x += (desired.x - camera.position.x) * 0.08
      camera.position.y += (desired.y - camera.position.y) * 0.08
      camera.position.z += (desired.z - camera.position.z) * 0.12
    }
    camera.lookAt(0, 1.25, targetZ - 5)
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
  const followDistance = Math.max(
    byId.player.distance,
    byId.rivalA.human ? byId.rivalA.distance : byId.player.distance,
  )

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{
        position: [0, 5.4, 8.2],
        fov: 42,
        near: 0.1,
        far: 140,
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
      <CameraRig followDistance={followDistance} />
    </Canvas>
  )
}
