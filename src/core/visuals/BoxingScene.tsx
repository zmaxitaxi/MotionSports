import { Canvas, useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { Group, Mesh, MeshBasicMaterial, Shape, Vector3, type Material, type Object3D } from 'three'
import type { AvatarVariant } from '../championship/match'
import type { BoxingSnapshot } from '../../sports/boxing/match'
import { AthleteModel } from './AthleteModel'
import { Batch, piece, type Piece } from './VenueBatch'
import { VenueSign } from './VenueSign'

type Props = {snapshot:RefObject<BoxingSnapshot>; avatar:AvatarVariant; finishProgress:RefObject<number>}
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const pulse=(age:number,peak:number,length:number)=>age<=peak?clamp(age/peak):clamp((length-age)/(length-peak))
const half=3.1
const bolt=new Shape()
bolt.moveTo(.27,.65)
for(const [x,y] of [[-.31,-.05],[-.04,-.03],[-.22,-.62],[.37,.15],[.08,.11]])bolt.lineTo(x,y)
bolt.closePath()
const crowdColors=['#77c3bd','#ecc590','#cc7c69','#ecd5b0','#728aab','#d59b85']

function Ring() {
  const {blocks,people}=useMemo(()=>{
    const blocks:Piece[]=[],people:Piece[]=[]
    blocks.push(piece([0,-.33,0],[6.42,.60,6.42],'#225365'),piece([0,-.035,0],[6.34,.07,6.34],'#8dc4c3'))
    for(const side of [-1,1]){
      blocks.push(piece([side*2.91,.006,0],[.035,.01,5.84],'#e9e2bd'),piece([0,.006,side*2.91],[5.84,.01,.035],'#e9e2bd'))
      for(const another of [-1,1]){
        const x=side*half,z=another*half
        blocks.push(piece([x,.53,z],[.16,1.1,.16],'#e1e0c5'),piece([x,.68,z],[.25,.78,.25],side===another?'#237f9a':'#d36855'))
      }
    }
    for(let side=0;side<4;side++){
      const a=side*Math.PI/2,s=Math.sin(a),c=Math.cos(a)
      for(let row=0;row<5;row++){
        const radius=5+row*.7,y=.05+row*.37
        blocks.push(piece([radius*s,y,radius*c],[11+row*.8,.39,.77],row%2?'#2c596d':'#345f73',[0,a,0]))
        for(let i=-11-row;i<=11+row;i++){
          const along=i*.45+((row%2)*.2)
          const x=along*c+radius*s,z=-along*s+radius*c
          const seed=Math.abs(i*17+row*31+side*19)
          people.push(piece([x,y+.35,z],[.17,.20,.14],crowdColors[seed%6]),
            piece([x,y+.57,z],[.095,.11,.096],['#ae785e','#e6b48e','#926149','#e4bd9d'][seed%4]))
        }
      }
      blocks.push(piece([8.8*s,4.45,8.8*c],[16,.18,.22],'#769a99',[0,a,0]))
      for(let i=-4;i<=4;i++)
        blocks.push(piece([i*1.6*c+8.65*s,4.37,-i*1.6*s+8.65*c],[.85,.13,.16],'#fff0c5',[0,a,0]))
    }
    return {blocks,people}
  },[])
  return <><Batch pieces={blocks}><boxGeometry/></Batch><Batch pieces={people} smooth><sphereGeometry args={[1,8,6]}/></Batch>
    {[-1,1].map(side=><group key={side}>{['#388ca2','#eee5cc','#e88768'].map((color,i)=><group key={color}>
      <mesh position={[side*half,.28+i*.29,0]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.023,.023,6.2,8]}/><meshStandardMaterial color={color}/></mesh>
      <mesh position={[0,.28+i*.29,side*half]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[.023,.023,6.2,8]}/><meshStandardMaterial color={color}/></mesh>
    </group>)}</group>)}
    <group rotation={[-Math.PI/2,0,0]} position={[0,.012,0]}>
      <mesh><ringGeometry args={[1.04,1.14,4,1,0]}/><meshBasicMaterial color="#6eabac"/></mesh>
      <mesh position={[0,0,.002]}><shapeGeometry args={[bolt]}/><meshBasicMaterial color="#d3d9bd"/></mesh>
    </group>
    <group position={[0,2.75,-7.8]}><VenueSign caption="COVE ATHLETIC CLUB" title="Motion Arena" width={5.4} height={1.2}/></group>
  </>
}

function Glove({player,side}:{player:boolean;side:number}) {
  const color=player?'#258eb5':'#de6456'
  return <group>
    <mesh position={[0,-.045,-.065]} rotation={[.6,0,0]}><cylinderGeometry args={[.085,.078,.12,16]}/><meshStandardMaterial color="#fff1c9"/></mesh>
    <mesh scale={[.14,.15,.161]}><sphereGeometry args={[1,20,14]}/><meshStandardMaterial color={color} roughness={.4}/></mesh>
    <mesh position={[-side*.10,-.018,.035]} scale={[.065,.081,.086]}><sphereGeometry args={[1,14,10]}/><meshStandardMaterial color={color}/></mesh>
  </group>
}

function Boxer({snapshot,avatar,finishProgress,local}:{local:boolean}&Props) {
  const root=useRef<Group>(null),tilt=useRef<Group>(null),athlete=useRef<Group>(null),gloves=useRef<Group>(null)
  const cue=useRef<Group>(null),flash=useRef<Group>(null),legs=useRef<Object3D[]>([])
  const reduced=useMemo(()=>matchMedia('(prefers-reduced-motion: reduce)'),[])
  useLayoutEffect(()=>{
    const rig=athlete.current!
    legs.current=['left-leg','right-leg'].map(n=>rig.getObjectByName(n)!)
    for(const name of ['aim-hand','throw-hand'])rig.getObjectByName(name)!.visible=false
    if(!local)return
    const depth=new MeshBasicMaterial({transparent:true,colorWrite:false,depthWrite:true})
    const meshes:Mesh[]=[], masks:Mesh[]=[], paints=new Set<Material>()
    rig.traverse(obj=>{if(obj instanceof Mesh)meshes.push(obj)})
    for(const mesh of meshes){
      const mask=new Mesh(mesh.geometry,depth)
      mask.renderOrder=1
      mesh.renderOrder=2
      mesh.add(mask)
      masks.push(mask)
      for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material])paints.add(mat)
    }
    for(const mat of paints){mat.transparent=true;mat.depthWrite=false;mat.opacity=.30;mat.needsUpdate=true}
    return ()=>{
      for(const mask of masks)mask.removeFromParent()
      for(const mesh of meshes)mesh.renderOrder=0
      for(const mat of paints){mat.transparent=false;mat.depthWrite=true;mat.opacity=1;mat.needsUpdate=true}
      depth.dispose()
    }
  },[local,avatar])
  useFrame(()=>{
    const s=snapshot.current,p=local?s.playerPosition:s.rivalPosition,side=(local?s.playerSide:s.rivalSide)==='left'?-1:1
    const phase=local?s.playerPhase:s.rivalPhase,recoil=local?s.playerRecoil:s.rivalRecoil,finish=finishProgress.current
    const loser=s.result===(local?'loss':'win'),fall=loser?clamp((finish-.1)/.76)**2:0
    const direction=Math.abs(p.x)>.25?-Math.sign(p.x):local?-1:1
    const jab=local&&phase==='punch'?pulse(s.actionAge+finish*26,7,23):!local&&phase==='recover'?clamp(1-(s.rivalCycle-90+finish*26)/14):0
    const guard=phase==='guard'?1:0,wind=phase==='windup'?clamp((s.rivalCycle-57)/26):0,dodge=phase==='dodge'?pulse(s.actionAge,4,15):0
    const stride=local?s.playerStride:s.rivalStride,gait=reduced.matches?0:Math.sin(stride*21)
    root.current!.position.set(p.x*2.3,0,(p.z-.5)*2.3)
    root.current!.rotation.y=local?s.playerYaw:s.rivalYaw
    tilt.current!.position.set(side*dodge*.18+direction*fall*.09,.035*fall,.035*jab)
    tilt.current!.rotation.set(recoil*.16-dodge*.10, side*jab*.23, direction*fall*Math.PI*.50 +side*dodge*.23)
    for(const [i,leg] of legs.current.entries()){const foot=gait*(i?-1:1);leg.position.z=foot*.085;leg.position.y=Math.max(0,foot)*.047}
    for(const [i,g] of gloves.current!.children.entries()){
      const h=i?1:-1,active=h===side
      g.position.set(h*(.30-.12*guard+(active?.10*wind-.09*jab:0)),.91+.20*guard+(active?.08*wind+.16*jab:0),.22+.04*guard+(active?.67*jab-.12*wind:0))
      g.rotation.z=h*(.16+(active?.35*wind-.40*jab:0))
    }
    cue.current!.visible=wind>.62
    cue.current!.position.set(side*.47,1.17,.22)
    flash.current!.visible=recoil>.05&&!reduced.matches&&finish<.25
    flash.current!.scale.setScalar(.62+.4*(1-recoil))
  })
  return <group ref={root}><mesh position={[0,.016,.02]} rotation={[-Math.PI/2,0,0]} scale={[.30,.19,1]}><circleGeometry args={[1,32]}/><meshBasicMaterial color="#456c71" transparent opacity={.24} depthWrite={false}/></mesh>
    <group ref={tilt}><group ref={athlete}><AthleteModel variant={avatar} equipment={false}/></group>
      <group ref={gloves}>{[-1,1].map(side=><group key={side}><Glove player={local} side={side}/></group>)}</group>
      <group ref={cue} visible={false}>{[-.1,.55].map(a=><mesh key={a} rotation={[0,0,a]} position={[a*.10,0,0]}><boxGeometry args={[.023,.09,.021]}/><meshBasicMaterial color="#fff1a6"/></mesh>)}</group>
      <group ref={flash} visible={false} position={[0,1.05,.29]}>{[0,1,2,3,4].map(i=><group key={i} rotation={[0,0,i*1.256]}><mesh position={[0,.28,0]}><boxGeometry args={[.025,.14,.025]}/><meshBasicMaterial color="#fff0a6"/></mesh></group>)}</group>
    </group></group>
}

function Lens({snapshot}:{snapshot:Props['snapshot']}) {
  const desired=useMemo(()=>new Vector3(),[]),look=useMemo(()=>new Vector3(),[]),target=useMemo(()=>new Vector3(),[])
  const first=useRef(true),reduced=useMemo(()=>matchMedia('(prefers-reduced-motion: reduce)'),[])
  useFrame(({camera,size},dt)=>{
    const {playerPosition:p,rivalPosition:r,playerYaw:yaw}=snapshot.current
    const d=size.width<size.height?4.1:3.17
    const heading=reduced.matches?Math.PI:yaw
    desired.set(p.x*2.3-Math.sin(heading)*d+.88*Math.cos(heading),2.64,(p.z-.5)*2.3-Math.cos(heading)*d-.88*Math.sin(heading))
    target.set((p.x+r.x)*1.15,.85,((p.z+r.z)*.5-.5)*2.3)
    const blend=first.current?1:1-Math.exp(-7*dt)
    camera.position.lerp(desired,blend);look.lerp(target,blend);camera.lookAt(look)
    first.current=false
  })
  return null
}

export default function BoxingScene(props:Props) {
  return <Canvas dpr={[1,1.5]} gl={{antialias:true,alpha:false}} camera={{fov:45,near:.08,far:60}} fallback={<p>Enable WebGL to see the boxing ring.</p>}>
    <color attach="background" args={['#29465c']}/><fog attach="fog" args={['#38576a',7,19]}/>
    <hemisphereLight args={['#fff3d9','#b1c8c1',1.65]}/><directionalLight position={[-3,8,4]} intensity={2.05}/>
    <Ring/><Boxer {...props} local/><Boxer {...props} avatar={props.avatar==='coral'?'violet':'coral'} local={false}/>
    <Lens snapshot={props.snapshot}/>
  </Canvas>
}
