import { Canvas, useFrame } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { BackSide, Color, Group, MathUtils, Object3D, Mesh, MeshBasicMaterial, AlwaysStencilFunc, NotEqualStencilFunc, ReplaceStencilOp, type BufferGeometry, type Material } from 'three'
import type { ArcadeSnapshot } from '../sports/arcade/engine'
import { TABLE_HEIGHT } from '../sports/pingpong/match'
import type { AvatarVariant } from './Console'
import { AthleteModel } from './AthleteModel'
import { SprintVenue, TableVenue } from './ArcadeVenues'

type State = RefObject<ArcadeSnapshot>
type Cast = 'player' | 'rival' | 'second-rival'

function Shadow({size=1}: {size?:number}) {
  return <mesh rotation={[-Math.PI/2,0,0]} position={[0,.014,0]} scale={[size,size*.59,1]}>
    <circleGeometry args={[.37,22]}/><meshBasicMaterial color="#504a3d" transparent opacity={.19} depthWrite={false}/>
  </mesh>
}

const Athlete = memo(AthleteModel)
function Runner({state, variant, actor}: {state:State; variant:AvatarVariant; actor:Cast}) {
  const anchor=useRef<Group>(null), model=useRef<Group>(null)
  const joints=useRef<Object3D[]>([])
  useLayoutEffect(()=>{
    joints.current=['left-leg','right-leg','aim-hand','throw-hand'].map(name=>model.current!.getObjectByName(name)!)
  },[])
  useFrame(()=>{
    const snap=state.current, root=anchor.current!, body=model.current!
    if(snap.sport!=='sprint')return
    const index=actor==='player'?0:actor==='rival'?1:2
    const runner=snap.runners[index]
    if(!runner){root.visible=false;return}
    const {distance,speed}=runner
    root.position.set([0,-2.3,2.3][index],0,-distance*.42)
    const cycle=Math.sin(distance*1.65)*Math.min(1,speed/4)
    body.position.y=.055*Math.abs(cycle)
    body.rotation.x=-.055*Math.min(1,speed/5)
    joints.current.forEach((joint,i)=>{
      const wave=cycle*(i%2===0?1:-1)
      if(i<2){joint.position.z=.22*wave;joint.position.y=.115*Math.max(0,wave)}
      else {joint.position.z=.07-.24*wave;joint.position.y=.63+.12*Math.max(0,-wave)}
    })
  })
  return <group ref={anchor}><Shadow/><group ref={model} rotation={[0,Math.PI,0]}><Athlete variant={variant} equipment={false}/></group></group>
}

function Bat({color}: {color:string}) {
  return <group rotation={[0,0,-.24]}>
    <mesh position={[0,.064,0]} scale={[.112,.145,.015]}><sphereGeometry args={[1,22,14]}/><meshStandardMaterial color="#cb9a68"/></mesh>
    <mesh position={[0,.065,.009]} scale={[.108,.139,.012]}><sphereGeometry args={[1,22,14]}/><meshStandardMaterial color={color}/></mesh>
    <mesh position={[0,.065,-.009]} scale={[.108,.139,.012]}><sphereGeometry args={[1,22,14]}/><meshStandardMaterial color="#303e47"/></mesh>
    <mesh position={[0,-.10,0]}><capsuleGeometry args={[.026,.10,4,8]}/><meshStandardMaterial color="#996a49"/></mesh>
  </group>
}

function racketSweep(progress: number) {
  if (progress < 0.15) return 0.30 * MathUtils.smoothstep(progress, 0, 0.15)
  if (progress < 0.59) return MathUtils.lerp(0.30, -0.48, MathUtils.smoothstep(progress, 0.15, 0.59))
  return MathUtils.lerp(-0.48, 0, MathUtils.smoothstep(progress, 0.59, 1))
}

const shotColors = { slow: '#3297fa', green: '#6cf3a5', slam: '#ff6055' }

function TableGame({state,variant,leftHand}: {state:State;variant:AvatarVariant;leftHand:boolean}){
  const ball=useRef<Mesh>(null), spot=useRef<Group>(null), near=useRef<Group>(null), far=useRef<Group>(null)
  const nearBat=useRef<Group>(null), farBat=useRef<Group>(null)
  const outline=useRef<Mesh>(null), outlinePaint=useRef<MeshBasicMaterial>(null)
  const targetRing=useRef<Mesh>(null), ringColor=useRef<MeshBasicMaterial>(null)
  const flightTrail=useRef<Group>(null)
  const grip=useRef<Object3D|null>(null), farGrip=useRef<Object3D|null>(null)
  const hand=leftHand?-1:1
  useLayoutEffect(()=>{
    grip.current=near.current!.getObjectByName(leftHand?'aim-hand':'throw-hand')!
    farGrip.current=far.current!.getObjectByName('throw-hand')!
    const meshes:Mesh[]=[]
    near.current!.getObjectByName('near-athlete')!.traverse(node=>{
      if(node instanceof Mesh)meshes.push(node)
    })
    // Populate depth after the court has been drawn. Only the nearest ghost
    // surface should tint a pixel, so facial details cannot show through the hair.
    const depth=new MeshBasicMaterial({transparent:true,depthWrite:true,colorWrite:false,stencilWrite:true,
      stencilFunc:NotEqualStencilFunc,stencilRef:1,stencilWriteMask:0})
    const bats=new Set<Material>()
    nearBat.current!.traverse(node=>{
      if(node instanceof Mesh)for(const mat of Array.isArray(node.material)?node.material:[node.material])bats.add(mat)
    })
    for(const mat of bats){mat.stencilWrite=true;mat.stencilRef=1;mat.stencilFunc=AlwaysStencilFunc;mat.stencilZPass=ReplaceStencilOp}
    const masks:Mesh[]=[]
    const materials=new Set<Material>()
    for(const mesh of meshes){
      const mask=new Mesh(mesh.geometry,depth)
      mesh.add(mask)
      masks.push(mask)
      mask.renderOrder=1
      mesh.renderOrder=2
      for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material])materials.add(material)
    }
    for(const material of materials){
      material.transparent=true
      material.depthWrite=false
      material.stencilWrite=true
      material.stencilFunc=NotEqualStencilFunc
      material.stencilRef=1
      material.stencilWriteMask=0
      material.opacity=.24
      material.needsUpdate=true
    }
    return ()=>{
      for(const mat of bats)mat.stencilWrite=false
      for(const mask of masks)mask.removeFromParent()
      depth.dispose()
      for(const mesh of meshes)mesh.renderOrder=0
      for(const material of materials){
        material.transparent=false
        material.stencilWrite=false
        material.depthWrite=true
        material.opacity=1
        material.needsUpdate=true
      }
    }
  },[leftHand])
  useFrame(()=>{
    const s=state.current
    if(s.sport!=='table-tennis')return
    ball.current!.position.set(-s.ball.x,s.ball.y,-s.ball.z)
    spot.current!.position.set(-s.ball.x,.776,-s.ball.z)
    spot.current!.visible=Math.abs(s.ball.z)<1.36&&Math.abs(s.ball.x)<.76
    targetRing.current!.visible = !!s.target
    if (s.target) {
      targetRing.current!.position.set(-s.target.x, TABLE_HEIGHT + 0.027, -s.target.z)
      ringColor.current!.color.set(s.target.perfect ? '#fff5a1' : s.target.inTime ? '#89f0b2' : '#ffd491')
      targetRing.current!.scale.setScalar(s.target.perfect ? 1.14 : 1)
    }
    const trail=s.flightTrail
    const weak=trail?.quality==='slow'
    const slam=trail?.quality==='slam'
    outline.current!.visible=weak || slam
    if (outline.current!.visible) {
      outline.current!.position.copy(ball.current!.position)
      outline.current!.scale.setScalar(weak ? 1.22 : 1.28)
      outlinePaint.current!.color.set(weak ? '#237bfa' : '#ff7923')
    }
    for (const [index, node] of flightTrail.current!.children.entries()) {
      const segment = node as Mesh<BufferGeometry, MeshBasicMaterial>
      const count = weak ? 3 : 12
      const position = trail?.points[trail.points.length - 1 - index]
      segment.visible = !!position && index < count
      if (!segment.visible || !position || !trail) continue
      const freshness = 1 - index / count
      const radius = (weak ? .36 : slam ? 1.05 : .82) * freshness + .12
      segment.position.set(-position.x, position.y, -position.z)
      const next = trail.points[trail.points.length-index] ?? s.ball
      segment.lookAt(-next.x,next.y,-next.z)
      segment.scale.set(radius,radius,slam ? radius * 2.1 : radius)
      segment.material.opacity = (weak ? .26 : .8) * freshness
      segment.material.color.set(slam && index<3 ? '#ffde75' : shotColors[trail.quality])
    }
    const body=-s.bodyX
    near.current!.position.set(body-hand*.23,0,1.70)
    far.current!.position.set(-s.rival.x+.19,0,-1.70)
    const direction = s.stroke === 'backhand' ? -hand : hand
    const progress = 1 - s.swing
    const path = s.swing > 0 ? racketSweep(progress) * direction : 0
    const reach = s.swing > 0 ? Math.sin(Math.PI * progress) : 0
    const racket = nearBat.current!
    racket.position.set(-s.player.x + path, TABLE_HEIGHT + s.player.y + 0.16 * reach, 1.23 - 0.29 * reach)
    racket.rotation.set(-0.18 - 0.5 * reach, -2.3 * path, -0.22 * hand + 1.55 * path)
    farBat.current!.position.set(-s.rival.x,.76+s.rival.y,-1.24)
    // Character local frames face opposite ends. Attach the hand to the bat handle.
    grip.current!.position.set(near.current!.position.x - racket.position.x, racket.position.y - 0.09, 1.70 - racket.position.z)
    farGrip.current!.position.set(-s.rival.x-far.current!.position.x, .67+s.rival.y,.46)
  })
  return <><TableVenue/>
    <group ref={near} rotation={[0,Math.PI,0]}><Shadow/><group name="near-athlete"><Athlete variant={variant} equipment={false}/></group></group>
    <group ref={far}><Shadow/><Athlete variant={variant==='coral'?'violet':'coral'} equipment={false}/></group>
    <group ref={nearBat}><Bat color="#d76353"/></group><group ref={farBat} rotation={[0,Math.PI,0]}><Bat color="#447b8d"/></group>
    <group ref={spot}><Shadow size={.095}/></group>
    <mesh ref={targetRing} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={3}>
      <ringGeometry args={[0.097, 0.137, 36]}/>
      <meshBasicMaterial ref={ringColor} color="#ffc96d" transparent opacity={0.96} depthTest={false} depthWrite={false}
        stencilWrite stencilFunc={NotEqualStencilFunc} stencilRef={1} stencilWriteMask={0}/>
    </mesh>
    <group ref={flightTrail}>{Array.from({ length: 12 }, (_, index) => (
      <mesh key={index} visible={false}>
        <sphereGeometry args={[0.039, 9, 7]}/><meshBasicMaterial transparent depthWrite={false}/>
      </mesh>
    ))}</group>
    <mesh ref={outline} visible={false}><sphereGeometry args={[.049,20,14]}/>
      <meshBasicMaterial ref={outlinePaint} side={BackSide} toneMapped={false}/></mesh>
    <mesh ref={ball}><sphereGeometry args={[.049,16,12]}/><meshStandardMaterial color="#fffae2" emissive="#fff1c4" emissiveIntensity={.35}/></mesh>
  </>
}

function Lens({state,leftHand}:{state:State;leftHand:boolean}){
  useFrame(({camera,size})=>{
    const s=state.current, narrow=size.width<size.height
    if(s.sport==='table-tennis'){
      const x=-s.bodyX+(leftHand?.23:-.23)
      camera.position.set(x,narrow?2.48:2.18,narrow?4.1:3.34)
      camera.lookAt(x,.88,-.43)
    }else{
      const z=-(s.runners[0]?.distance??0)*.42
      camera.position.set(.4,narrow?3.3:2.4,z+(narrow?5.9:4.25))
      camera.lookAt(0,1.10,z-4.1)
    }
  })
  return null
}

function Sky(){
  const uniforms=useMemo(()=>({topColor:{value:new Color('#79c5e5')},bottomColor:{value:new Color('#f5ecd3')}}),[])
  return <mesh><sphereGeometry args={[280,24,16]}/>
    <shaderMaterial uniforms={uniforms} side={BackSide} depthWrite={false}
      vertexShader={'varying float elevation; void main(){elevation=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}'}
      fragmentShader={'uniform vec3 topColor;uniform vec3 bottomColor;varying float elevation;void main(){gl_FragColor=vec4(mix(bottomColor,topColor,smoothstep(-.04,.39,elevation)),1.);\n#include <colorspace_fragment>\n}'}/>
  </mesh>
}
export const ArcadeScene=memo(function ArcadeScene({state,variant,leftHand}:{state:State;variant:AvatarVariant;leftHand:boolean}){
  const sport=state.current.sport
  const rivals=(['mint','coral','violet'] as const).filter(color=>color!==variant)
  return <Canvas dpr={[1,1.5]} camera={{fov:sport==='table-tennis'?47:49,near:.035,far:460}}
    gl={{antialias:true,alpha:false,stencil:sport==='table-tennis'}} fallback={<p>Enable WebGL to see the venue.</p>}>
    <color attach="background" args={['#addae2']}/><fog attach="fog" args={['#c5dcce',sport==='table-tennis'?12:35,125]}/>
    <hemisphereLight args={['#fff7e5','#b8bea0',1.72]}/><directionalLight position={[-5,10,6]} intensity={1.62} color="#fff2d7"/>
    <Sky/>
    {sport==='sprint'?<><SprintVenue/><Runner state={state} variant={variant} actor="player"/>
      <Runner state={state} variant={rivals[0]} actor="rival"/><Runner state={state} variant={rivals[1]} actor="second-rival"/></>
    :<TableGame state={state} variant={variant} leftHand={leftHand}/>}
    <Lens state={state} leftHand={leftHand}/>
  </Canvas>
})
