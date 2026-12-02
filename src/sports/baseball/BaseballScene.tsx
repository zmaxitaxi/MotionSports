import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import type { Mesh } from 'three'
import { BaseballBall } from '../../shared/balls'
import { Mii } from '../../shared/Mii'
import type { MiiCharacter } from '../../shared/characters'
import type { BaseballSnapshot } from './match'

function Stadium() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 10]} receiveShadow>
        <circleGeometry args={[52, 48]} />
        <meshStandardMaterial color="#6fcf5a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 6]} receiveShadow>
        <circleGeometry args={[16, 40, 0, Math.PI]} />
        <meshStandardMaterial color="#7ed957" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <circleGeometry args={[3.6, 28]} />
        <meshStandardMaterial color="#c4a574" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 18]}>
        <circleGeometry args={[1.45, 20]} />
        <meshStandardMaterial color="#b8956a" />
      </mesh>
      {/* Home plate */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0.05]}>
        <planeGeometry args={[0.5, 0.5]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0.55, 0]} position={[-7, 0.025, 12]}>
        <planeGeometry args={[0.08, 28]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, -0.55, 0]} position={[7, 0.025, 12]}>
        <planeGeometry args={[0.08, 28]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* Outfield wall / seats */}
      <mesh position={[0, 3.4, 34]}>
        <boxGeometry args={[26, 6.8, 1.2]} />
        <meshStandardMaterial color="#3f7d52" />
      </mesh>
      <mesh position={[0, 5.2, 33.2]}>
        <boxGeometry args={[12, 2.6, 0.25]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh position={[0, 5.35, 33]}>
        <boxGeometry args={[9.5, 1.4, 0.1]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      {[-18, 18].map((x) => (
        <mesh key={x} position={[x, 3.4, 20]} rotation={[0, x > 0 ? -0.45 : 0.45, 0]}>
          <boxGeometry args={[10, 6.5, 16]} />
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
  // Right-handed batter: third-base (left) box, chest open to first,
  // bat cocked over the right shoulder from the catcher cam.
  const slash = Math.max(snap.swing, snap.swingProgress)
  const crying = snap.over && snap.lost
  return (
    <>
      <Mii
        color={character.jersey}
        accent={character.accent}
        skin={character.skin}
        gear="bat"
        position={[-0.78, 0, -0.05]}
        // Face the catcher cam on lose so the zoom never clips the back of the head.
        rotationY={crying ? Math.PI : 1.05}
        swing={crying ? 0 : Math.min(1, slash * 1.2)}
        movePhase={phase.current}
        scale={1.1}
        cry={crying}
      />
      <Mii
        color="#ef5b4d"
        accent="#7f1d1d"
        skin="#efd0b5"
        gear="none"
        position={[snap.phase === 'pitch' || snap.phase === 'swinging' ? snap.ball.x * 0.1 : 0, 0, 17.6]}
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
    mesh.current.visible = a > 0.1
    // Arc follows a righty cut: from the right shoulder across the plate.
    mesh.current.position.set(0.35 - a * 0.85, 1.15 - a * 0.1, 0.35 + a * 0.45)
    mesh.current.scale.set(0.75 + a * 2.0, 0.28 + a * 0.5, 0.75 + a * 2.0)
    mesh.current.rotation.y = -0.2 - a * 2.2
    const mat = mesh.current.material as { opacity: number }
    mat.opacity = a * 0.5
  })
  return (
    <mesh ref={mesh} rotation={[0.2, 0.4, -0.55]}>
      <torusGeometry args={[0.95, 0.09, 8, 24, Math.PI * 1.25]} />
      <meshBasicMaterial color="#ffe566" transparent opacity={0.45} />
    </mesh>
  )
}

function Ball({ snap }: { snap: BaseballSnapshot }) {
  const showTrail =
    snap.phase === 'pitch' ||
    snap.phase === 'swinging' ||
    (snap.phase === 'flight' && snap.contacted)
  return (
    <group>
      <BaseballBall
        position={[snap.ball.x, snap.ball.y, snap.ball.z]}
        radius={0.22}
      />
      {showTrail && (
        <group position={[snap.ball.x, snap.ball.y, snap.ball.z]}>
          {[0.4, 0.85, 1.3].map((back, i) => {
            const dirZ = snap.contacted ? -1 : 1
            return (
              <mesh key={i} position={[0, 0, back * dirZ]}>
                <sphereGeometry args={[0.15 - i * 0.03, 10, 10]} />
                <meshBasicMaterial
                  color="#fff7c2"
                  transparent
                  opacity={0.38 - i * 0.1}
                />
              </mesh>
            )
          })}
        </group>
      )}
      {/* Contact spark when bat meets ball */}
      {snap.contacted && snap.phase === 'flight' && snap.swing > 0.55 && (
        <mesh position={[snap.ball.x, snap.ball.y, snap.ball.z]}>
          <sphereGeometry args={[0.38, 12, 12]} />
          <meshBasicMaterial color="#ffe566" transparent opacity={0.35} />
        </mesh>
      )}
    </group>
  )
}

function CameraRig({ snap }: { snap: BaseballSnapshot }) {
  useFrame((state) => {
    const { ball } = snap
    // Lose cam: stay on the catcher side and push in on the crying face.
    if (snap.over && snap.lost) {
      const face = { x: -0.78, y: 1.22, z: -0.05 }
      state.camera.position.x += (face.x - state.camera.position.x) * 0.1
      state.camera.position.y += (face.y + 0.12 - state.camera.position.y) * 0.1
      state.camera.position.z += (face.z - 1.35 - state.camera.position.z) * 0.1
      state.camera.lookAt(face.x, face.y - 0.08, face.z)
      return
    }
    if (snap.followBall && (snap.phase === 'flight' || snap.phase === 'celebrate')) {
      // Wii-style chase: sit behind/beside the ball as it travels.
      const targetX = ball.x * 0.55 - 2.2
      const targetY = Math.max(2.2, ball.y * 0.55 + 2.4)
      const targetZ = Math.min(ball.z - 10, 22)
      state.camera.position.x += (targetX - state.camera.position.x) * 0.08
      state.camera.position.y += (targetY - state.camera.position.y) * 0.08
      state.camera.position.z += (targetZ - state.camera.position.z) * 0.08
      state.camera.lookAt(ball.x, Math.max(1.2, ball.y), ball.z + 2)
      return
    }

    // Batter cam for pitch / wait.
    state.camera.position.x += (-0.35 + ball.x * 0.12 - state.camera.position.x) * 0.08
    state.camera.position.y += (2.05 - state.camera.position.y) * 0.08
    state.camera.position.z += (-2.45 - state.camera.position.z) * 0.08
    state.camera.lookAt(ball.x * 0.3, Math.max(1.05, ball.y), Math.max(3, ball.z * 0.7))
  })
  return null
}

function HomeRunBanner({ show }: { show: boolean }) {
  const mesh = useRef<Mesh>(null)
  useFrame((_, dt) => {
    if (!mesh.current) return
    mesh.current.visible = show
    if (!show) return
    mesh.current.rotation.z += dt * 0.4
  })
  if (!show) return null
  return (
    <mesh ref={mesh} position={[0, 8.5, 28]}>
      <boxGeometry args={[8, 1.6, 0.3]} />
      <meshStandardMaterial color="#ffd84d" emissive="#ffb703" emissiveIntensity={0.4} />
    </mesh>
  )
}

export function BaseballScene({
  snapshot,
  character,
}: {
  snapshot: BaseballSnapshot
  character: MiiCharacter
}) {
  const fog = useMemo(() => ['#9fd6ff', 24, 70] as [string, number, number], [])
  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [-0.35, 2.05, -2.45], fov: 50, near: 0.1, far: 100 }}
    >
      <color attach="background" args={['#74c7ff']} />
      <fog attach="fog" args={fog} />
      <ambientLight intensity={0.95} />
      <hemisphereLight args={['#b8e4ff', '#8fd46a', 0.65]} />
      <directionalLight castShadow intensity={1.25} position={[8, 14, -4]} />
      <pointLight position={[0, 4, 6]} intensity={0.6} color="#fff1c2" />
      <Stadium />
      <Players snap={snapshot} character={character} />
      <SwingWhoosh amount={Math.max(snapshot.swing, snapshot.swingProgress)} />
      <Ball snap={snapshot} />
      <HomeRunBanner show={snapshot.phase === 'celebrate'} />
      <CameraRig snap={snapshot} />
    </Canvas>
  )
}
