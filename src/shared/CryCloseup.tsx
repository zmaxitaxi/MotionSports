import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import type { Mesh } from 'three'
import type { MiiCharacter } from './characters'

type Props = {
  character: MiiCharacter
  title?: string
  detail?: string
  onAgain?: () => void
  onBack?: () => void
}

function CryingHead({
  skin,
  accent,
  jersey,
}: {
  skin: string
  accent: string
  jersey: string
}) {
  const tear = useRef<Mesh>(null)
  const head = useRef<Mesh>(null)
  const t0 = useMemo(() => performance.now(), [])

  useFrame(() => {
    const t = (performance.now() - t0) / 1000
    if (head.current) {
      head.current.rotation.z = Math.sin(t * 2.2) * 0.04
      head.current.position.y = 0.02 + Math.sin(t * 1.6) * 0.012
    }
    if (tear.current) {
      // Tear forms under the eye, then drops and loops.
      const cycle = (t % 1.8) / 1.8
      const drop = cycle < 0.2 ? cycle * 0.15 : 0.03 + (cycle - 0.2) * 0.55
      tear.current.position.set(0.12, 0.08 - drop, 0.34)
      tear.current.scale.setScalar(cycle < 0.15 ? 0.4 + cycle * 3 : 1)
      const mat = tear.current.material as { opacity: number }
      mat.opacity = cycle > 0.85 ? 1 - (cycle - 0.85) / 0.15 : 0.9
    }
  })

  return (
    <group position={[0, -0.15, 0]}>
      {/* Shoulders hint */}
      <mesh position={[0, -0.55, -0.05]}>
        <capsuleGeometry args={[0.38, 0.2, 6, 12]} />
        <meshStandardMaterial color={jersey} />
      </mesh>
      <group ref={head}>
        <mesh castShadow>
          <sphereGeometry args={[0.42, 28, 28]} />
          <meshStandardMaterial color={skin} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <sphereGeometry args={[0.36, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={accent} />
        </mesh>
        {/* Sad eyes */}
        <mesh position={[-0.13, 0.06, 0.38]}>
          <sphereGeometry args={[0.055, 12, 12]} />
          <meshStandardMaterial color="#1d2430" />
        </mesh>
        <mesh position={[0.13, 0.06, 0.38]}>
          <sphereGeometry args={[0.055, 12, 12]} />
          <meshStandardMaterial color="#1d2430" />
        </mesh>
        {/* Brow tilt */}
        <mesh position={[-0.14, 0.16, 0.37]} rotation={[0, 0, 0.35]}>
          <boxGeometry args={[0.14, 0.025, 0.02]} />
          <meshStandardMaterial color="#1d2430" />
        </mesh>
        <mesh position={[0.14, 0.16, 0.37]} rotation={[0, 0, -0.35]}>
          <boxGeometry args={[0.14, 0.025, 0.02]} />
          <meshStandardMaterial color="#1d2430" />
        </mesh>
        {/* Frown */}
        <mesh position={[0, -0.12, 0.39]} rotation={[0.4, 0, Math.PI]}>
          <torusGeometry args={[0.08, 0.018, 8, 16, Math.PI]} />
          <meshStandardMaterial color="#c45b4a" />
        </mesh>
        {/* Tear */}
        <mesh ref={tear} position={[0.12, 0.05, 0.34]}>
          <sphereGeometry args={[0.035, 10, 10]} />
          <meshStandardMaterial
            color="#7dd3fc"
            transparent
            opacity={0.9}
            roughness={0.15}
          />
        </mesh>
      </group>
    </group>
  )
}

/** Full-screen lose moment: zoomed Mii face + falling tear. */
export function LoseCryOverlay({
  character,
  title = 'You lose…',
  detail = 'So close — try again!',
  onAgain,
  onBack,
}: Props) {
  return (
    <div className="lose-cry" role="dialog" aria-label={title}>
      <div className="lose-cry-stage" aria-hidden>
        <Canvas camera={{ position: [0, 0.05, 1.35], fov: 32 }}>
          <color attach="background" args={['#6b8cae']} />
          <ambientLight intensity={0.75} />
          <directionalLight position={[1.5, 2.2, 2]} intensity={1.1} />
          <CryingHead
            skin={character.skin}
            accent={character.accent}
            jersey={character.jersey}
          />
        </Canvas>
      </div>
      <div className="lose-cry-copy">
        <p className="wii-kicker">Motion Sports</p>
        <h2>{title}</h2>
        <p>{detail}</p>
        <div className="wii-actions">
          {onAgain && (
            <button type="button" className="wii-btn wii-btn-go" onClick={onAgain}>
              Try again
            </button>
          )}
          {onBack && (
            <button type="button" className="wii-btn wii-btn-ghost" onClick={onBack}>
              ← Plaza
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
