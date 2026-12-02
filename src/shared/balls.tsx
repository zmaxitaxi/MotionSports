/** Correct sport balls for each game. */

export function BaseballBall({
  position,
  radius = 0.2,
}: {
  position: [number, number, number]
  radius?: number
}) {
  const y = position[1]
  return (
    <group position={position}>
      {/* Soft glow halo so the pitch stays readable. */}
      <mesh>
        <sphereGeometry args={[radius * 1.55, 16, 16]} />
        <meshBasicMaterial color="#ffe566" transparent opacity={0.22} />
      </mesh>
      <mesh castShadow>
        <sphereGeometry args={[radius, 20, 20]} />
        <meshStandardMaterial
          color="#fffdf5"
          emissive="#ffe8a3"
          emissiveIntensity={0.45}
          roughness={0.35}
        />
      </mesh>
      <mesh rotation={[0.4, 0.2, 0.6]}>
        <torusGeometry args={[radius * 0.88, 0.014, 6, 22, Math.PI * 1.15]} />
        <meshStandardMaterial color="#c45b4a" />
      </mesh>
      <mesh rotation={[-0.5, 2.1, 0.2]}>
        <torusGeometry args={[radius * 0.88, 0.014, 6, 22, Math.PI * 1.15]} />
        <meshStandardMaterial color="#c45b4a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -y + 0.02, 0]}>
        <circleGeometry args={[radius * 1.25, 14]} />
        <meshBasicMaterial color="#000" transparent opacity={0.28} />
      </mesh>
    </group>
  )
}

export function BowlingBall({
  position,
  radius = 0.22,
  color = '#1f2937',
}: {
  position: [number, number, number]
  radius?: number
  color?: string
}) {
  const y = position[1]
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[radius, 20, 20]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.15} />
      </mesh>
      {[
        [0.06, 0.12, 0.14],
        [-0.02, 0.14, 0.14],
        [0.02, 0.08, 0.16],
      ].map(([x, yy, z], i) => (
        <mesh key={i} position={[x, yy, z]}>
          <sphereGeometry args={[0.025, 8, 8]} />
          <meshStandardMaterial color="#0b1220" />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -y + 0.02, 0]}>
        <circleGeometry args={[radius * 1.05, 14]} />
        <meshBasicMaterial color="#000" transparent opacity={0.22} />
      </mesh>
    </group>
  )
}

export function TennisBall({
  position,
  radius = 0.14,
}: {
  position: [number, number, number]
  radius?: number
}) {
  const y = position[1]
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[radius, 18, 18]} />
        <meshStandardMaterial color="#d4f531" roughness={0.7} />
      </mesh>
      {/* classic curved seam */}
      <mesh rotation={[0.4, 0.2, 0.8]}>
        <torusGeometry args={[radius * 0.92, 0.012, 8, 24, Math.PI * 1.2]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-0.5, 2.2, 0.3]}>
        <torusGeometry args={[radius * 0.92, 0.012, 8, 24, Math.PI * 1.2]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -y + 0.02, 0]}>
        <circleGeometry args={[radius * 1.1, 12]} />
        <meshBasicMaterial color="#000" transparent opacity={0.2} />
      </mesh>
    </group>
  )
}

export function TableTennisBall({
  position,
  radius = 0.028,
}: {
  position: [number, number, number]
  radius?: number
}) {
  const y = position[1]
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[radius, 14, 14]} />
        <meshStandardMaterial
          color="#ffffff"
          emissive="#fff7e0"
          emissiveIntensity={0.12}
          roughness={0.35}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -y + 0.76 + 0.031, 0]}>
        <circleGeometry args={[radius * 1.3, 12]} />
        <meshBasicMaterial color="#000" transparent opacity={0.25} />
      </mesh>
    </group>
  )
}
