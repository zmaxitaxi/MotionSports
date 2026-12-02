import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { BaseballBall } from '../../shared/balls'
import { Mii } from '../../shared/Mii'
import type { MiiCharacter } from '../../shared/characters'
import type { BaseballSnapshot } from './match'

function Stadium() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 8]} receiveShadow>
        <circleGeometry args={[48, 48]} />
        <meshStandardMaterial color="#6fcf5a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 4]} receiveShadow>
        <circleGeometry args={[14, 40, 0, Math.PI]} />
        <meshStandardMaterial color="#7ed957" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <circleGeometry args={[3.4, 28]} />
        <meshStandardMaterial color="#c4a574" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 18]}>
        <circleGeometry args={[1.4, 20]} />
        <meshStandardMaterial color="#b8956a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, -0.2]}>
        <planeGeometry args={[0.55, 0.55]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      {/* Foul lines */}
      <mesh rotation={[-Math.PI / 2, 0.55, 0]} position={[-6, 0.025, 10]}>
        <planeGeometry args={[0.08, 24]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, -0.55, 0]} position={[6, 0.025, 10]}>
        <planeGeometry args={[0.08, 24]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* Scoreboard wall */}
      <mesh position={[0, 4.2, 34]}>
        <boxGeometry args={[18, 5.5, 0.6]} />
        <meshStandardMaterial color="#3f7d52" />
      </mesh>
      <mesh position={[0, 4.4, 33.6]}>
        <boxGeometry args={[10, 2.8, 0.2]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      {/* Crowd ribbons */}
      {[-16, 16].map((x) => (
        <mesh key={x} position={[x, 3.2, 18]} rotation={[0, x > 0 ? -0.4 : 0.4, 0]}>
          <boxGeometry args={[8, 5, 14]} />
          <meshStandardMaterial color="#4cae3d" />
        </mesh>
      ))}
    </group>
  )
}

function Players({
  snap,
  character,
}: {
  snap: BaseballSnapshot
  character: MiiCharacter
}) {
  const phase = useRef(0)
  useFrame((_, dt) => {
    phase.current += dt
  })
  return (
    <>
      <Mii
        color={character.jersey}
        accent={character.accent}
        skin={character.skin}
        gear="bat"
        position={[0.15, 0, -0.35]}
        rotationY={0.35}
        swing={snap.swing}
        movePhase={phase.current}
      />
      <Mii
        color="#ef5b4d"
        accent="#7f1d1d"
        skin="#efd0b5"
        gear="none"
        position={[snap.ball.x * 0.15, 0, 17.6]}
        rotationY={Math.PI}
        movePhase={phase.current * 0.8}
        scale={0.95}
      />
    </>
  )
}

function Ball({ snap }: { snap: BaseballSnapshot }) {
  if (snap.phase === 'wait') return null
  const hitLift =
    snap.phase === 'result' && snap.quality && snap.quality !== 'miss'
      ? Math.min(1, (1.2 - snap.ball.z / 18) ) * (snap.distanceFt / 180)
      : 0
  const y =
    snap.phase === 'result' && snap.quality && snap.quality !== 'miss'
      ? 1.2 + hitLift * 4
      : snap.ball.y
  const z =
    snap.phase === 'result' && snap.quality && snap.quality !== 'miss'
      ? snap.ball.z + Math.min(28, snap.distanceFt * 0.06)
      : snap.ball.z
  return <BaseballBall position={[snap.ball.x, y, z]} />
}

function CameraRig({ snap }: { snap: BaseballSnapshot }) {
  useFrame((state) => {
    state.camera.position.x += (snap.ball.x * 0.15 - state.camera.position.x) * 0.06
    state.camera.position.y = 1.85
    state.camera.position.z = -3.4
    state.camera.lookAt(snap.ball.x * 0.2, 1.2, Math.max(4, snap.ball.z * 0.55))
  })
  return null
}

export function BaseballScene({
  snapshot,
  character,
}: {
  snapshot: BaseballSnapshot
  character: MiiCharacter
}) {
  const fog = useMemo(() => ['#9fd6ff', 20, 60] as [string, number, number], [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.4]}
      camera={{ position: [0, 1.85, -3.4], fov: 48, near: 0.1, far: 90 }}
    >
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#b8e4ff', '#8fd46a', 0.55]} />
      <directionalLight castShadow intensity={1.15} position={[8, 14, -4]} />
      <Stadium />
      <Players snap={snapshot} character={character} />
      <Ball snap={snapshot} />
      <CameraRig snap={snapshot} />
    </Canvas>
  )
}
