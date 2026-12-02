import { Canvas, useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { Group, Mesh, Vector2, Vector3, type Object3D } from 'three'
import type { BaseballSnapshot } from '../sports/baseball/match'
import type { BattingPose } from '../sports/baseball/motion'
import type { AvatarVariant } from '../championship/match'
import type { Side } from '../motion/types'
import { AthleteModel } from './AthleteModel'
import { BaseballPark } from './BaseballPark'

type Props={snapshot:RefObject<BaseballSnapshot>;motion:RefObject<BattingPose>;avatar:AvatarVariant;hand:Side}
const batProfile=[[0,-.15],[.048,-.15],[.051,-.125],[.027,-.09],[.03,.24],[.061,.50],[.071,.69],[.066,.75],[.048,.769],[0,.773]].map(([r,h])=>new Vector2(r,h))
const up=new Vector3(0,1,0)

function Helmet({color}:{color:string}){
  return <group position={[0,1.22,0]}>
    <mesh position={[0,.056,-.009]} scale={[.313,.277,.285]}><sphereGeometry args={[1,28,16,0,Math.PI*2,0,Math.PI*.55]}/><meshStandardMaterial color={color} roughness={.4}/></mesh>
    <mesh position={[0,.043,.206]} scale={[.26,.025,.177]}><sphereGeometry args={[1,24,10]}/><meshStandardMaterial color={color}/></mesh>
  </group>
}

function Shadow(){return <mesh position={[0,.012,0]} rotation={[-Math.PI/2,0,0]} scale={[.36,.22,1]}><circleGeometry args={[1,28]}/><meshBasicMaterial color="#986f51" transparent opacity={.26} depthWrite={false}/></mesh>}

function Players({snapshot,motion,avatar,hand}:Props) {
  const batter=useRef<Group>(null),pitcher=useRef<Group>(null),bat=useRef<Group>(null)
  const hands=useRef<Object3D[]>([]),lead=hand==='right'?1:-1
  const grip=useMemo(()=>new Vector3(),[]),dir=useMemo(()=>new Vector3(),[]),local=useMemo(()=>new Vector3(),[])
  useLayoutEffect(()=>{
    hands.current=[batter.current!.getObjectByName('aim-hand')!,batter.current!.getObjectByName('throw-hand')!,pitcher.current!.getObjectByName('throw-hand')!]
  },[avatar])
  useFrame(()=>{
    const s=snapshot.current,pose=motion.current
    const p=s.swingProgress
    const a=p*Math.PI
    const tracked=pose.tracking&&pose.wrist&&p===0?pose.wrist:null
    const sideOffset=tracked?Math.min(.19,Math.max(-.23,(tracked.x-.55)*.22)):0
    const height=tracked?Math.min(.22,Math.max(-.24,-tracked.y*.20)):0
    grip.set(lead*(-.55+.12*Math.sin(a)-sideOffset),.99+.10*Math.cos(2*a)+height,-.18+.41*Math.sin(a))
    // Cock the barrel over the shoulder, sweep level through the plate, then finish high.
    const angle=-2.24+p*5.27
    dir.set(lead*Math.cos(angle),.93*Math.abs(Math.cos(a))**2+.07,Math.sin(angle)).normalize()
    bat.current!.position.copy(grip)
    bat.current!.quaternion.setFromUnitVectors(up,dir)
    batter.current!.rotation.y=lead*(1.22-.87*Math.sin(a))
    batter.current!.updateWorldMatrix(true,false)
    for(let i=0;i<2;i++){
      local.copy(grip).addScaledVector(dir,(i===0)===(hand==='right')?.072:-.035)
      hands.current[i].position.copy(batter.current!.worldToLocal(local))
    }
    const pitch=s.phase==='pitch'||s.phase==='swinging'
    const t=pitch?Math.min(1,s.ballT*4):0
    hands.current[2].position.set(.30,.88+.39*Math.sin(t*Math.PI),.08+.37*Math.sin(t*Math.PI/2))
  })
  return <>
    <group position={[-lead*.85,0,-.03]}><Shadow/></group>
    <group ref={batter} position={[-lead*.85,0,-.03]}><AthleteModel variant={avatar} equipment={false}/><Helmet color="#2c6270"/></group>
    <group ref={bat}><mesh><latheGeometry args={[batProfile,24]}/><meshStandardMaterial color="#d59e65" roughness={.49}/></mesh>
      <mesh position={[0,-.019,0]}><cylinderGeometry args={[.033,.033,.14,16]}/><meshStandardMaterial color="#354e53"/></mesh>
      <mesh position={[0,.52,0]}><cylinderGeometry args={[.064,.064,.023,20]}/><meshStandardMaterial color="#854f3c"/></mesh>
    </group>
    <group position={[0,0,18]} rotation={[0,Math.PI,0]} ref={pitcher}><Shadow/><AthleteModel variant={avatar==='coral'?'violet':'coral'} equipment={false}/><Helmet color="#a9584c"/>
      <mesh position={[-.27,.62,.10]} scale={[.115,.128,.086]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color="#a16440"/></mesh>
    </group>
  </>
}

function BallAndCamera({snapshot,hand}:{snapshot:Props['snapshot'];hand:Side}) {
  const ball=useRef<Group>(null),trail=useRef<Group>(null),shadow=useRef<Mesh>(null)
  const dest=useMemo(()=>new Vector3(),[]),aim=useMemo(()=>new Vector3(),[]),look=useMemo(()=>new Vector3(),[])
  const first=useRef(true),reduced=useMemo(()=>matchMedia('(prefers-reduced-motion: reduce)'),[])
  const seam=useMemo(()=>Array.from({length:65},(_,i)=>{
    const a=i*Math.PI/32,b=.50*Math.sin(a*2)
    return new Vector3(.139*Math.cos(b)*Math.cos(a),.139*Math.sin(b),.139*Math.cos(b)*Math.sin(a))
  }),[])
  const lead=hand==='right'?1:-1
  useFrame(({camera,size},dt)=>{
    const s=snapshot.current,p=s.ball
    const pitch=s.phase==='pitch'||s.phase==='swinging'
    const chase=s.followBall&&s.contacted&&(s.phase==='flight'||s.phase==='celebrate')&&!reduced.matches
    ball.current!.position.set(p.x,p.y,p.z)
    ball.current!.visible=s.phase!=='over'
    ball.current!.rotation.x=(s.ballT*14+p.z*.42)
    shadow.current!.position.set(p.x,.015,p.z)
    shadow.current!.visible=ball.current!.visible&&p.y>.02&&p.z<34
    for(const [i,m] of trail.current!.children.entries()){
      m.visible=!reduced.matches&&(pitch||s.phase==='flight')&&p.y>0
      if(!m.visible)continue
      const lag=(i+1)*.018
      m.position.set(p.x-(pitch?0:s.ballVel.x)*lag,p.y-(pitch?0:s.ballVel.y)*lag,p.z-(pitch?-14:s.ballVel.z)*lag)
    }
    if(chase){
      dest.set(p.x*.55-lead*2.2,Math.max(2.4,p.y*.55+2.4),Math.min(p.z-10,22))
      aim.set(p.x,Math.max(1.2,p.y),p.z+2)
    }else{
      dest.set(-.10*lead,1.48,size.width<size.height?-4.25:-3.45)
      aim.set(0,1.18,7.8)
    }
    const blend=first.current?1:1-Math.exp(-5.4*dt)
    camera.position.lerp(dest,blend);look.lerp(aim,blend);camera.lookAt(look);first.current=false
  })
  return <>
    <group ref={trail}>{[0,1,2].map(i=><mesh key={i}><sphereGeometry args={[.104-i*.023,12,8]}/><meshBasicMaterial color="#fff0ac" transparent opacity={.37-i*.1} depthWrite={false}/></mesh>)}</group>
    <group ref={ball}><mesh><sphereGeometry args={[.138,22,14]}/><meshStandardMaterial color="#fff9e6" emissive="#fff4cd" emissiveIntensity={.3}/></mesh>
      <lineLoop><bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array(seam.flatMap(v=>v.toArray())),3]}/></bufferGeometry><lineBasicMaterial color="#b34135"/></lineLoop>
    </group>
    <mesh ref={shadow} rotation={[-Math.PI/2,0,0]}><circleGeometry args={[.115,20]}/><meshBasicMaterial color="#51684c" transparent opacity={.42} depthWrite={false}/></mesh>
  </>
}

export default function BaseballScene(props:Props){
  return <Canvas camera={{fov:47,near:.06,far:150}} gl={{antialias:true,alpha:false}} dpr={[1,1.5]} fallback={<p>Enable WebGL to see the ballpark.</p>}>
    <color attach="background" args={['#a9dae8']}/><fog attach="fog" args={['#d3e5d9',31,113]}/>
    <hemisphereLight args={['#fff8e6','#adc297',1.6]}/><directionalLight position={[-8,11,-7]} intensity={1.85} color="#fff0d8"/>
    <BaseballPark/><Players {...props}/><BallAndCamera snapshot={props.snapshot} hand={props.hand}/>
  </Canvas>
}
