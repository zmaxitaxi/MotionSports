import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import type { Group, Mesh } from 'three'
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
      <mesh rotation={[-Math.PI / 2, 0.55, 0]} position={[-6, 0.025, 10]}>
        <planeGeometry args={[0.08, 24]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, -0.55, 0]} position={[6, 0.025, 10]}>
        <planeGeometry args={[0.08, 24]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0, 4.2, 34]}>
        <boxGeometry args={[18, 5.5, 0.6]} />
        <meshStandardMaterial color="#3f7d52" />
      </mesh>
      <mesh position={[0, 4.4, 33.6]}>
        <boxGeometry args={[10, 2.8, 0.2]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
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
  // Exaggerate the swing input for a big readable slash.
  const slash = Math.min(1, snap.swing * 1.35)
  return (
    <>
      <Mii
        color={character.jersey}
        accent={character.accent}
        skin={character.skin}
        gear="bat"
        position={[0.15, 0, -0.35]}
        rotationY={0.35}
        swing={slash}
        movePhase={phase.current}
        scale={1.08}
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

function SwingWhoosh({ amount }: { amount: number }) {
  const mesh = useRef<Mesh>(null)
  useFrame(() => {
    if (!mesh.current) return
    const a = Math.max(0, Math.min(1, amount))
    mesh.current.visible = a > 0.08
    mesh.current.scale.set(0.6 + a * 1.8, 0.2 + a * 0.5, 0.6 + a * 1.8)
    mesh.current.rotation.y = -a * 2.2
    const mat = mesh.current.material as { opacity: number }
    mat.opacity = a * 0.45
  })
  return (
    <mesh ref={mesh} position={[0.1, 0.95, 0.4]} rotation={[0.2, 0, 0.4]}>
      <torusGeometry args={[0.85, 0.08, 8, 24, Math.PI * 1.2]} />
      <meshBasicMaterial color="#ffe566" transparent opacity={0.4} />
    </mesh>
  )
}

function Ball({ snap }: { snap: BaseballSnapshot }) {
  const trail = useRef<Group>(null)
  const hit =
    snap.phase === 'result' && snap.quality && snap.quality !== 'miss'
  const hitLift = hit
    ? Math.min(1, 1.2 - snap.ball.z / 18) * (snap.distanceFt / 180)
    : 0
  const y = hit ? 1.2 + hitLift * 4 : snap.ball.y
  const z = hit
    ? snap.ball.z + Math.min(28, snap.distanceFt * 0.06)
    : snap.phase === 'wait'
      ? 17.2
      : snap.ball.z
  const x = snap.phase === 'wait' ? 0 : snap.ball.x

  useFrame(() => {
    if (!trail.current) return
    trail.current.visible = snap.phase === 'pitch'
  })

  return (
    <group>
      <BaseballBall position={[x, y, z]} radius={0.22} />
      {/* Motion streak while the pitch is coming in. */}
      <group ref={trail} position={[x, y, z]}>
        {[0.35, 0.7, 1.05].map((back, i) => (
          <mesh key={i} position={[0, 0, back]}>
            <sphereGeometry args={[0.14 - i * 0.03, 10, 10]} />
            <meshBasicMaterial
              color="#fff7c2"
              transparent
              opacity={0.35 - i * 0.1}
            />
          </mesh>
        ))}
      </group>
    </group>
  )
}

function CameraRig({ snap }: { snap: BaseballSnapshot }) {
  useFrame((state) => {
    const ballZ = snap.phase === 'wait' ? 12 : snap.ball.z
    const ballX = snap.ball.x
    // Stay behind the batter but keep the pitch locked in view.
    state.camera.position.x += (ballX * 0.25 - state.camera.position.x) * 0.1
    state.camera.position.y = 2.05
    state.camera.position.z = -2.6
    state.camera.lookAt(
      ballX * 0.35,
      Math.max(1.1, snap.ball.y),
      Math.max(2.5, ballZ * 0.65),
    )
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
  const fog = useMemo(() => ['#9fd6ff', 22, 65] as [string, number, number], [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 2.05, -2.6], fov: 50, near: 0.1, far: 90 }}
    >
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.95} />
      <hemisphereLight args={['#b8e4ff', '#8fd46a', 0.65]} />
      <directionalLight castShadow intensity={1.25} position={[8, 14, -4]} />
      <pointLight position={[0, 3, 4]} intensity={0.55} color="#fff1c2" />
      <Stadium />
      <Players snap={snapshot} character={character} />
      <SwingWhoosh amount={snapshot.swing} />
      <Ball snap={snapshot} />
      <CameraRig snap={snapshot} />
    </Canvas>
  )
}
