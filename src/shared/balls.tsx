/** Correct sport balls for each game. */

export function SoccerBall({
  position,
  radius = 0.2,
}: {
  position: [number, number, number]
  radius?: number
}) {
  const y = position[1]
  return (
    <group position={position}>
      <mesh castShadow>
        <sphereGeometry args={[radius, 22, 22]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.4} />
      </mesh>
      <mesh rotation={[0.8, 0.3, 0.1]}>
        <sphereGeometry args={[radius + 0.001, 12, 12, 0, Math.PI * 0.7, 0.35, 1]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh rotation={[-0.6, -1.1, 0.4]}>
        <sphereGeometry args={[radius + 0.001, 12, 12, 0, Math.PI * 0.55, 0.4, 0.9]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      <mesh rotation={[0.2, 2.1, 0.7]}>
        <sphereGeometry args={[radius + 0.001, 12, 12, 0, Math.PI * 0.45, 0.5, 0.7]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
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
