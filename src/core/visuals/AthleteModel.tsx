import type {} from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { CatmullRomCurve3, Color, Quaternion, type Group, Vector2, Vector3 } from 'three'
import { AthleteTrackingRig, type AthleteTracking } from './AthleteTracking'
import { teamJersey } from './VenueTextures'
import type { AvatarVariant } from './Console'

export type AthletePose = 'idle' | 'bowling' | 'archery' | 'celebrate'
type Vec = [number, number, number]

const kits = {
  mint: { shirt: '#299f9a', trim: '#c7f1df', skin: '#bb835e', hair: '#352d2a', lip: '#804c3b', jaw: 1.01 },
  coral: { shirt: '#e36f66', trim: '#ffe8cc', skin: '#e7b58f', hair: '#87472f', lip: '#a15c50', jaw: .93 },
  violet: { shirt: '#8872bc', trim: '#e6dcef', skin: '#905d48', hair: '#2e252a', lip: '#613e38', jaw: 1.07 },
}

export const athleteSkin = (variant: AvatarVariant) => kits[variant].skin

function Oval({ at, size, color, tilt }: { at: Vec; size: Vec; color: string; tilt?: Vec }) {
  return <mesh position={at} scale={size} rotation={tilt}>
    <sphereGeometry args={[1, 20, 14]} /><meshStandardMaterial color={color} roughness={.93}/>
  </mesh>
}

function Rod({ start, end, radius, color }: { start: Vec; end: Vec; radius: number; color: string }) {
  const from = new Vector3(...start)
  const to = new Vector3(...end)
  const axis = to.clone().sub(from)
  const length = axis.length()
  const orientation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize())
  return <mesh position={from.lerp(to,.5)} quaternion={orientation}>
    <cylinderGeometry args={[radius,radius,length,10]}/><meshStandardMaterial color={color}/>
  </mesh>
}

// Each pair specifies a cross-section radius and height, from chin to crown.
const headProfile = [
  [0,-.304],[.087,-.293],[.161,-.254],[.218,-.198],[.256,-.127],[.276,-.045],
  [.284,.055],[.276,.136],[.249,.206],[.202,.259],[.142,.292],[.066,.307],[0,.31],
]
function skullRadius(y: number, jaw: number) {
  for (let i=1;i<headProfile.length;i++) {
    const [r0,h0]=headProfile[i-1], [r1,h1]=headProfile[i]
    if (y>=h0 && y<=h1) {
      const t=(y-h0)/(h1-h0)
      return (h0<0?r0*jaw:r0)*(1-t)+(h1<0?r1*jaw:r1)*t
    }
  }
  return 0
}

function faceDepth(x: number, y: number, jaw: number) {
  const radius=skullRadius(y,jaw)
  return .82*Math.sqrt(Math.max(0,radius*radius-x*x))
}
const shirt = [[0,.44],[.185,.44],[.204,.456],[.217,.53],[.230,.71],[.222,.78],[.183,.817],[.094,.844],[0,.844]].map(([r,y])=>new Vector2(r,y))
const trousers = [[0,.205],[.081,.205],[.092,.24],[.096,.35],[.116,.441],[.104,.48],[0,.48]].map(([r,y])=>new Vector2(r,y))

// Fit a single cap to the skull. Its edge describes the fringe, temples and nape.
function Hair({ variant }: { variant: AvatarVariant }) {
  const { positions, indices, strands } = useMemo(()=>{
    const points: number[] = [], triangles: number[] = [], shading: number[] = []
    const tint = new Color(kits[variant].hair)
    const slices = 56, rows = 13
    for (let row=0;row<=rows;row++) {
      const t = row/rows
      for (let i=0;i<=slices;i++) {
        const a = i/slices*Math.PI*2
        const front = Math.max(0,Math.cos(a))
        const frontAngle = variant === 'mint' ? 1.16+.27*Math.sin(2*a+.35) : variant === 'coral' ? 1.10+.17*Math.sin(3*a-.7) : 1.03+.045*Math.cos(9*a)
        const backAngle = variant === 'coral' ? 2.23 : 1.91
        const angle = .012+t*(backAngle-(backAngle-frontAngle)*front**1.4)
        const y = .357*Math.cos(angle)
        const jaw = kits[variant].jaw
        const volume = Math.max(skullRadius(y,jaw),skullRadius((y-.016)/1.10,jaw))
        const ripple = variant==='violet' ? .004*Math.cos(10*a) : 0
        const radius = volume+(.015+ripple)*Math.sin(angle)
        const sweep = variant==='mint' ? 1.8*t : variant==='coral' ? -.65*t : .19*Math.sin(t*7)
        const ridge = Math.cos(12*a+sweep*7)
        const light = .89+.13*ridge+.09*Math.sin(angle)
        const lifted = radius + .0025*ridge*Math.sin(angle)
        points.push(lifted*Math.sin(a), y, lifted*.84*Math.cos(a))
        shading.push(tint.r*light,tint.g*light,tint.b*light)
      }
    }
    for (let row=0;row<rows;row++) for(let i=0;i<slices;i++) {
      const a=row*(slices+1)+i, b=a+slices+1
      triangles.push(a,b,b+1,a,b+1,a+1)
    }
    return { positions: new Float32Array(points), indices: new Uint16Array(triangles), strands: new Float32Array(shading) }
  },[variant])
  return <mesh><bufferGeometry onUpdate={geometry=>geometry.computeVertexNormals()}>
    <bufferAttribute attach="attributes-color" args={[strands,3]}/><bufferAttribute attach="attributes-position" args={[positions,3]}/><bufferAttribute attach="index" args={[indices,1]}/>
  </bufferGeometry><meshStandardMaterial vertexColors roughness={.86}/></mesh>
}

function Head({ variant, celebrating }: { variant: AvatarVariant; celebrating: boolean }) {
  const kit = kits[variant]
  const profile = useMemo(()=>headProfile.map(([r,y])=>new Vector2(y<0?r*kit.jaw:r,y)),[kit.jaw])
  const eyeWidth = variant === 'coral' ? .039 : .032
  const smile = useMemo(()=>{
    const points = [-1,-.5,0,.5,1].map(t=>{
      const x = t*(celebrating?.071:.059)
      const y = -.141+(celebrating?.028:.017)*t*t
      return new Vector3(x,y,faceDepth(x,y,kit.jaw)+.006)
    })
    return new CatmullRomCurve3(points)
  },[kit.jaw,celebrating])
  return <group>
    <mesh scale={[1,1,.82]}><latheGeometry args={[profile,40]}/><meshStandardMaterial color={kit.skin} roughness={1}/></mesh>
    {[-1,1].map(side=><group key={side}>
      <Oval at={[side*.271,-.036,-.005]} size={[.037,.057,.039]} color={kit.skin}/>
      <Oval at={[side*.289,-.037,.016]} size={[.016,.028,.018]} color={kit.lip}/>
      <group position={[side*.103,-.006,faceDepth(.103,-.006,kit.jaw)+.006]} rotation={[0,side*.30,0]}>
        <Oval at={[0,0,0]} size={[eyeWidth,variant==='mint'?.041:.034,.007]} color="#302c2a" tilt={[0,0,side*(variant==='coral'?.13:.025)]}/>
        <Oval at={[-.007,.011,.007]} size={[.007,.009,.003]} color="#f8efdd"/>
        <Oval at={[0,.077,faceDepth(.103,.071,kit.jaw)-faceDepth(.103,-.006,kit.jaw)+.005]} size={[variant==='mint'?.063:.052,variant==='mint'?.014:.011,.008]} color={kit.hair} tilt={[0,0,side*(celebrating?.16:.095)]}/>
      </group>
    </group>)}
    <Oval at={[0,-.066,.222]} size={[.032,.030,.034]} color={kit.skin}/>
    <mesh><tubeGeometry args={[smile,14,.008,6,false]}/><meshStandardMaterial color={kit.lip}/></mesh>
    <Hair variant={variant}/>
    {variant==='coral' && <group position={[0,.125,-.205]} rotation={[-.26,0,.08]}>
      <Oval at={[0,-.013,-.02]} size={[.081,.069,.077]} color={kit.trim}/>
      <Oval at={[0,-.111,-.058]} size={[.099,.137,.080]} color={kit.hair}/>
    </group>}
    {variant==='violet' && <>
      {[-1,1].map(side=><mesh key={side} position={[side*.104,-.002,faceDepth(.104,-.002,kit.jaw)+.026]} rotation={[0,side*.25,0]} scale={[1,.84,1]}>
        <torusGeometry args={[.075,.009,7,30]}/><meshStandardMaterial color="#463444"/>
      </mesh>)}
      <Rod start={[-.034,.004,.247]} end={[.034,.004,.247]} radius={.008} color="#463444"/>
    </>}
  </group>
}

/** Forward is +Z. All four poses share one silhouette and ground plane. */
export function AthleteModel({ variant, pose='idle', phase=0, equipment=true, bowlingArm, heldBall, tracking }: { variant: AvatarVariant; pose?: AthletePose; phase?: number; equipment?: boolean; bowlingArm?: RefObject<Group | null>; heldBall?: RefObject<Group | null>; tracking?: AthleteTracking }) {
  const kit = kits[variant]
  const uniform = useMemo(()=>teamJersey(kit.shirt,kit.trim,variant),[kit,variant])
  useEffect(()=>()=>uniform.dispose(),[uniform])
  const t = Math.min(1,Math.max(0,phase))
  const dip = Math.sin(Math.PI*Math.min(1,t/.45))
  const sweep = Math.sin(Math.PI*Math.min(1,Math.max(0,(t-.24)/.76)))
  const draw = Math.min(1,t/.58)
  const drop = Math.min(1,Math.max(0,(t-.70)/.16))
  let left: Vec = [-.294,.566,.046], right: Vec = [.294,.566,.046]
  if(pose==='archery') {
    left=[-.59,.816,.115]; right=[-.33+draw*.45,.83-drop*.13,.185]
  } else if(pose==='bowling') {
    left=[-.335,.634,.055]; right=[.303-.08*sweep,.608-.17*dip+.35*sweep,.065-.22*dip+.31*sweep]
  } else if(pose==='celebrate') {
    left=[-.412,1.17,.06]; right=[.412,1.17,.06]
  }
  const root = useRef<Group>(null)
  return <><group ref={root} name={`${variant} athlete`}>
    {[-1,1].map(side=><group name={side < 0 ? "left-leg" : "right-leg"} key={side} position={[side*.095,0,pose==='bowling'?side*.052:0]}>
      <Oval at={[0,.086,.039]} size={[.102,.076,.155]} color="#f1eee4"/>
      <Oval at={[0,.045,.041]} size={[.102,.031,.157]} color="#486174"/>
      <Oval at={[0,.192,0]} size={[.061,.105,.064]} color="#f7f1dd"/>
      <Oval at={[0,.21,0]} size={[.065,.012,.068]} color={kit.trim}/>
      <Oval at={[side*.093,.328,.019]} size={[.009,.103,.012]} color={kit.trim}/>
      <Oval at={[side*.065,.098,.136]} size={[.044,.016,.030]} color={kit.shirt} tilt={[0,.20,side*.18]}/>
      {[0,1].map(i=><Rod key={i} start={[-.043,.15-i*.011,.084+i*.026]} end={[.043,.15-i*.011,.084+i*.026]} radius={.005} color="#aab7bc"/>)}
      <mesh scale={[1,1,.98]}><latheGeometry args={[trousers,20]}/><meshStandardMaterial color="#344b60"/></mesh>
    </group>)}
    <mesh scale={[1,1,.71]}><latheGeometry args={[shirt,28]}/><meshStandardMaterial map={uniform} roughness={.92}/></mesh>
    <Oval at={[0,.826,0]} size={[.109,.029,.094]} color={kit.trim}/>
    <Oval at={[0,.866,0]} size={[.064,.077,.064]} color={kit.skin}/>
    <group position={[0,1.174,0]} rotation={[pose==='bowling'?.085*dip:0,pose==='archery'?-.49:0,pose==='celebrate'?-.055:0]}>
      <Head variant={variant} celebrating={pose==='celebrate'}/>
    </group>
    <group name="aim-hand" position={left} userData={{rest:left}}>
      <Oval at={[0,0,0]} size={[.073,.08,.074]} color={kit.skin} tilt={[.1,0,-.22]}/>
      {equipment && pose==='archery' && <group name="held-equipment">
        {[-1,1].map(sign=><Rod key={sign} start={[.09,sign*.34,0]} end={[0,0,0]} radius={.018} color="#83603c"/>)}
      </group>}
    </group>
    <group ref={bowlingArm} position={[.21,.75,0]}>
      <group position={[-.21,-.75,0]}>
        <group name="throw-hand" position={right} userData={{rest:right}}>
          <Oval at={[0,0,0]} size={[.073,.08,.074]} color={kit.skin} tilt={[.1,0,.22]}/>
          {equipment && pose==='bowling' && <group ref={heldBall} name="held-equipment">
            <Oval at={[.017,-.075,.047]} size={[.109,.109,.109]} color="#7152a1"/>
          </group>}
        </group>
      </group>
    </group>
    {equipment && pose==='archery' && (tracking ? <group name="bow-strings">
      {[0,1].map(i=><mesh key={i}><cylinderGeometry args={[.005,.005,1,6]}/><meshBasicMaterial color="#f5eccd"/></mesh>)}
    </group> : <>
      <Rod start={[-.50,1.16,.115]} end={right} radius={.005} color="#e9d6a9"/>
      <Rod start={[-.50,.48,.115]} end={right} radius={.005} color="#e9d6a9"/>
    </>)}
  </group>{tracking && <AthleteTrackingRig {...tracking} root={root}/>}</>
}
