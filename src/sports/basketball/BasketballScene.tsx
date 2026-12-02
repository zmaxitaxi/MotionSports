import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import type { Mesh } from 'three'
import type { MiiCharacter } from '../../shared/characters'
import { BasketballAthlete } from './BasketballAthlete'
import type { BasketballSnapshot } from './match'

function Court({ rimScale }: { rimScale: number }) {
  const rimR = 0.45 * rimScale
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 4]} receiveShadow>
        <planeGeometry args={[14, 16]} />
        <meshStandardMaterial color="#c56b3a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 4]}>
        <planeGeometry args={[8.2, 14]} />
        <meshStandardMaterial color="#d9824a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0.8]}>
        <circleGeometry args={[1.6, 28]} />
        <meshStandardMaterial color="#e8a06a" />
      </mesh>
      {/* Key */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 6.2]}>
        <planeGeometry args={[3.2, 4.4]} />
        <meshStandardMaterial color="#b85f34" />
      </mesh>
      {/* Backboard + rim */}
      <mesh position={[0, 3.55, 8.55]}>
        <boxGeometry args={[2.2, 1.35, 0.12]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position={[0, 3.05, 8.2]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[rimR, 0.04, 10, 28]} />
        <meshStandardMaterial color="#f97316" metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh position={[0, 2.55, 8.2]}>
        <cylinderGeometry args={[rimR * 0.92, rimR * 0.7, 0.85, 16, 1, true]} />
        <meshStandardMaterial color="#fb923c" transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, 1.6, 8.55]}>
        <boxGeometry args={[0.18, 3.2, 0.18]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
    </group>
  )
}

function BasketballBall({
  position,
}: {
  position: [number, number, number]
}) {
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[0.22, 20, 20]} />
        <meshStandardMaterial color="#ea580c" roughness={0.55} />
      </mesh>
      <mesh rotation={[0.4, 0.2, 0]}>
        <torusGeometry args={[0.21, 0.012, 6, 20]} />
        <meshStandardMaterial color="#1c1917" />
      </mesh>
      <mesh rotation={[1.2, 1.1, 0.3]}>
        <torusGeometry args={[0.21, 0.012, 6, 20]} />
        <meshStandardMaterial color="#1c1917" />
      </mesh>
    </group>
  )
}

function Shooter({
  snap,
  character,
}: {
  snap: BasketballSnapshot
  character: MiiCharacter
}) {
  const crying = snap.over && snap.lost
  const lift =
    crying
      ? 0
      : snap.phase === 'set'
        ? 0.55
        : snap.phase === 'flying'
          ? 0.25
          : 0.15
  return (
    <BasketballAthlete
      color={character.jersey}
      accent={character.accent}
      skin={character.skin}
      position={[crying ? 0 : snap.aimX * 0.25, 0, 0.2]}
      // Face the court cam (−Z) so the lose zoom never goes behind the head.
      rotationY={crying ? Math.PI : 0}
      reach={lift}
      swing={snap.phase === 'flying' && !crying ? 0.6 : 0}
      scale={1.08}
      cry={crying}
    />
  )
}

function CameraRig({ snap }: { snap: BasketballSnapshot }) {
  useFrame((state) => {
    if (snap.over && snap.lost) {
      const face = { x: 0, y: 1.2, z: 0.2 }
      state.camera.position.x += (face.x - state.camera.position.x) * 0.1
      state.camera.position.y += (face.y + 0.12 - state.camera.position.y) * 0.1
      state.camera.position.z += (face.z - 1.35 - state.camera.position.z) * 0.1
      state.camera.lookAt(face.x, face.y - 0.08, face.z)
      return
    }
    if (snap.followBall && snap.phase === 'flying') {
      const t = snap.ball
      state.camera.position.x += (t.x * 0.35 - 0.2 - state.camera.position.x) * 0.08
      state.camera.position.y += (Math.max(2.1, t.y * 0.45 + 1.6) - state.camera.position.y) * 0.08
      state.camera.position.z += (Math.min(-0.4, t.z * 0.2 - 3.2) - state.camera.position.z) * 0.08
      state.camera.lookAt(t.x, Math.max(1.4, t.y), Math.max(4, t.z))
      return
    }
    state.camera.position.x += (snap.aimX * 0.2 - state.camera.position.x) * 0.08
    state.camera.position.y += (2.1 - state.camera.position.y) * 0.08
    state.camera.position.z += (-3.4 - state.camera.position.z) * 0.08
    state.camera.lookAt(0, 2.4, 7.5)
  })
  return null
}

function SwishFlash({ show }: { show: boolean }) {
  const mesh = useRef<Mesh>(null)
  useFrame((_, dt) => {
    if (!mesh.current) return
    mesh.current.visible = show
    if (show) mesh.current.rotation.z += dt * 1.2
  })
  if (!show) return null
  return (
    <mesh ref={mesh} position={[0, 3.2, 8.1]}>
      <torusGeometry args={[0.7, 0.08, 8, 24]} />
      <meshBasicMaterial color="#fde68a" transparent opacity={0.65} />
    </mesh>
  )
}

export function BasketballScene({
  snapshot,
  character,
}: {
  snapshot: BasketballSnapshot
  character: MiiCharacter
}) {
  return (
    <Canvas shadows camera={{ position: [0, 2.1, -3.4], fov: 46 }}>
      <color attach="background" args={['#7dd3fc']} />
      <ambientLight intensity={0.7} />
      <directionalLight
        castShadow
        intensity={1.15}
        position={[4, 10, -2]}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <Court rimScale={snapshot.rimScale} />
      <Shooter snap={snapshot} character={character} />
      <BasketballBall
        position={[snapshot.ball.x, snapshot.ball.y, snapshot.ball.z]}
      />
      <SwishFlash show={snapshot.lastMake === true && snapshot.phase === 'result'} />
      <CameraRig snap={snapshot} />
    </Canvas>
  )
}
