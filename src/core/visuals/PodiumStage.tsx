import type {} from '@react-three/fiber'
import { AthleteModel } from './AthleteModel'
import type { AvatarVariant } from './Console'

const steps: { x: number; height: number; medal: string; avatar: AvatarVariant }[] = [
  { x: -1.35, height: .68, medal: '#b2c6d2', avatar: 'mint' },
  { x: 0, height: .98, medal: '#e4b956', avatar: 'coral' },
  { x: 1.35, height: .42, medal: '#b79078', avatar: 'violet' },
]

/** A sample awards ceremony for the championship menu preview. */
export function PodiumStage() {
  return <>
    <color attach="background" args={['#b4dce4']}/>
    <fog attach="fog" args={['#b4dce4',8,23]}/>
    <hemisphereLight args={['#fff6e6','#a4bad2',2]}/>
    <directionalLight position={[-3,6,5]} intensity={2.4} color="#fff4d4"/>
    <mesh position={[0,-.06,-1]}><boxGeometry args={[30,.12,24]}/><meshStandardMaterial color="#8fa8b4"/></mesh>
    {[0,1,2,3].map(i=><mesh key={i} position={[0,.15+i*.26,-3.6-i*.6]}><boxGeometry args={[16,.35+i*.38,.95]}/><meshStandardMaterial color={i%2?'#8bb6c3':'#6aa1b3'}/></mesh>)}
    {steps.map(({ x, height, medal, avatar })=><group key={avatar} position={[x,0,0]}>
      <mesh position={[0,(height-.07)/2,0]}><boxGeometry args={[1.32,height-.07,1.29]}/><meshStandardMaterial color="#547e92"/></mesh>
      <mesh position={[0,height-.036,0]}><boxGeometry args={[1.326,.072,1.296]}/><meshStandardMaterial color={medal}/></mesh>
      <mesh position={[0,height/2,.651]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.13,.13,.025,10]}/><meshStandardMaterial color={medal}/></mesh>
      <mesh position={[0,height+.002,0]} rotation={[-Math.PI/2,0,0]} scale={[.36,.17,1]}><circleGeometry args={[1,24]}/><meshBasicMaterial color="#413b40" opacity={.14} transparent depthWrite={false}/></mesh>
      <group position={[0,height,0]} rotation={[0,-x*.12,0]}><AthleteModel variant={avatar} pose={x===0?'celebrate':'idle'}/></group>
    </group>)}
  </>
}
