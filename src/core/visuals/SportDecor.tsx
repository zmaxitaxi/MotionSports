import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import type {} from '@react-three/fiber'
import { BackSide, Color, InstancedMesh, Object3D, RepeatWrapping, Vector2 } from 'three'
import { ARROW_ORIGIN } from '../sports/archery/physics'
import { metersPerYard, targetYards } from './rangeDistance'
import { GUTTER_CENTER_X, RACK } from '../sports/bowling/physics'
import { AthleteModel } from './AthleteModel'
import { bowlingMural, laneDisplay, laneNumbers, mapleFinish, yardageFace } from './VenueTextures'

type Vec = [number,number,number]
type Piece = { at: Vec; size: Vec; color: string; tilt?: Vec }
const piece=(at: Vec,size: Vec,color: string,tilt?: Vec): Piece=>({at,size,color,tilt})

function Batch({ pieces, children, smooth=false }: { pieces: Piece[]; children: ReactNode; smooth?: boolean }) {
  const ref=useRef<InstancedMesh>(null)
  useLayoutEffect(()=>{
    const mesh=ref.current
    if(!mesh)return
    const object=new Object3D(), tint=new Color()
    pieces.forEach(({at,size,color,tilt=[0,0,0]},i)=>{
      object.position.set(...at);object.scale.set(...size);object.rotation.set(...tilt);object.updateMatrix()
      mesh.setMatrixAt(i,object.matrix);mesh.setColorAt(i,tint.set(color))
    })
    mesh.instanceMatrix.needsUpdate=true
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    mesh.computeBoundingSphere()
  },[pieces])
  return <instancedMesh ref={ref} args={[undefined,undefined,pieces.length]}>
    {children}<meshStandardMaterial roughness={.85} flatShading={!smooth}/>
  </instancedMesh>
}

const pitch=1.72
const laneCount = 15
const hallWidth = pitch * laneCount
const lanes = Array.from({length: laneCount}, (_, i) => (i - (laneCount - 1) / 2) * pitch)
const hall: Piece[]=[
  piece([0,-.26,-5],[hallWidth+1,.25,29],'#537d80'),
  piece([0,2.15,-11.86],[hallWidth+1,4.6,.18],'#e8ddbc'),
  piece([0,.46,-10.91],[hallWidth,.20,.8],'#b99572'),
  piece([0,2.38,-11.46],[hallWidth,.075,.12],'#f4e8d3'),
  piece([0,.81,-11.46],[hallWidth,.07,.12],'#b18a63'),
  piece([0,3.31,-4.9],[hallWidth+1,.15,29],'#f4e3c4'),
]
const pins: Piece[]=[], neckBands: Piece[]=[]
const guideMarks: Piece[]=[]
const gutterCenters: Piece[]=[]
const gutterPositions: number[] = [], gutterNormals: number[] = [], gutterIndices: number[] = []
for (let i = 0; i <= 16; i++) {
  const angle = -Math.PI / 2 + Math.PI * i / 16
  for (const z of [1.54, -11.58]) {
    gutterPositions.push(.117 * Math.sin(angle), -.003 - .089 * Math.cos(angle), z)
    gutterNormals.push(-Math.sin(angle), Math.cos(angle) * .117 / .089, 0)
  }
  if (i < 16) {
    const v = i * 2
    gutterIndices.push(v, v+2, v+1, v+1, v+2, v+3)
  }
}
const gutterVertices = new Float32Array(gutterPositions)
const gutterLighting = new Float32Array(gutterNormals)
const gutterFaces = new Uint16Array(gutterIndices)
for(const x of lanes){
  hall.push(piece([x,-.069,-5.02],[1.24,.128,13.12],'#b4885a'),
    piece([x,.001,0.477],[1.24,.007,.023],'#965f43'),
    piece([x,.28,-10.74],[1.28,.42,.23],'#293f43'))
  for(const side of [-1,1]){
    gutterCenters.push(piece([x+side*GUTTER_CENTER_X,0,0],[1,1,1],'#60848a'))
    hall.push(piece([x+side*.858,-.018,-5.02],[.008,.047,13.12],'#b8c9c1'))
  }
  for(let i=-3;i<=3;i++)guideMarks.push(piece([x+i*.136,.008,-2.03-(3-Math.abs(i))*.108],[.040,.064,1],'#785c41',[-Math.PI/2,0,0]))
  if(x!==0)for(const pin of RACK){
    pins.push(piece([x+pin.x,pin.y,pin.z],[1,1,1],'#fff9ea'))
    for(const dy of [.057,.082])neckBands.push(piece([x+pin.x,pin.y+dy,pin.z],[.035,.015,.035],'#dc5651'))
  }
}
for(const side of [-1,1]){
  hall.push(piece([side*(hallWidth/2+.23),1.5,-4.5],[.13,3.5,17.7],'#e5d5b5'),
    piece([side*(hallWidth/2+.14),.69,-4.5],[.15,1.36,17.7],'#6b9c9b'),
    piece([side*(hallWidth/2+.02),.79,-4.5],[.12,.09,17.7],'#d7aa78'))
  for(let i=0;i<3;i++){
    const z=-1-i*3.3
    hall.push(piece([side*(hallWidth/2+.11),1.91,z],[.14,1.08,2.72],'#b6dce0'),
      piece([side*(hallWidth/2+.02),1.91,z],[.055,1.08,.055],'#fbefd5'))
  }
}
for(let i=0;i<5;i++){
  const z=1.3-i*2.78
  hall.push(piece([0,3.17,z],[hallWidth,.17,.19],'#bc976d'))
  for(const x of [-10.2,-6.8,-3.4,0,3.4,6.8,10.2])hall.push(piece([x,3.174,z-.96],[2.50,.032,.38],'#fff9e7'))
}
for(const x of [-2.65,2.65]) {
  hall.push(piece([x,2.30,-7.80],[1.22,.58,.17],'#4e6468'),piece([x,2.88,-7.83],[.085,.68,.085],'#858577'))
}
// Seating sits behind the approach.
for (const x of [-10.32, -6.88, -3.44, 3.44, 6.88, 10.32]) {
  hall.push(piece([x,.22,4.17],[1.23,.16,.41],'#cb8668'),
    piece([x,.43,4.4],[1.25,.41,.095],'#5d9598'),
    piece([x,.08,4.17],[.73,.16,.27],'#536b68'))
}
for (const side of [-1, 1]) {
  for (let i=0; i<6; i++) {
    hall.push(piece([side*(6.4+i*1.05),1.58,-11.55],[1.1,1.52,.055],
      ['#6ea7a2','#7ab6ac','#acd0b7','#eabd91','#d99572','#d27d67'][i]))
  }
}
const pinShape=[[0,-.172],[.053,-.172],[.068,-.115],[.07,-.07],[.042,.024],[.032,.072],[.04,.123],[.03,.158],[0,.174]].map(([x,y])=>new Vector2(x,y))

export function BowlingDecor(){
  const textures=useMemo(()=>{
    const wood = mapleFinish()
    const approach = wood.clone()
    approach.wrapS = RepeatWrapping
    approach.repeat.set(hallWidth / 1.35, .46)
    return { wood, approach, mural:bowlingMural(), numbers:laneNumbers(laneCount), left:laneDisplay("06"), right:laneDisplay("10") }
  },[])
  useEffect(()=>()=>Object.values(textures).forEach(texture=>texture.dispose()),[textures])
  return <group name="Cove Lanes">
    <Batch pieces={hall}><boxGeometry/></Batch>
    <Batch pieces={gutterCenters} smooth><bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[gutterVertices,3]}/>
      <bufferAttribute attach="attributes-normal" args={[gutterLighting,3]}/>
      <bufferAttribute attach="index" args={[gutterFaces,1]}/>
    </bufferGeometry></Batch>
    {lanes.map(x=><mesh key={x} position={[x,-.002,-5.02]} rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[1.24,13.12]}/><meshStandardMaterial map={textures.wood} roughness={.48}/>
    </mesh>)}
    {[-2.65,2.65].map((x,i)=><mesh key={x} position={[x,2.3,-7.709]}>
      <planeGeometry args={[1.12,.47]}/><meshBasicMaterial map={i?textures.right:textures.left}/>
    </mesh>)}
    <mesh position={[0,.006,3.06]} rotation={[-Math.PI/2,0,0]}>
      <planeGeometry args={[hallWidth,5.12]}/><meshStandardMaterial map={textures.approach} roughness={.72}/>
    </mesh>
    <Batch pieces={guideMarks}><circleGeometry args={[.5,3]}/></Batch>
    <Batch pieces={pins} smooth><latheGeometry args={[pinShape,10]}/></Batch>
    <Batch pieces={neckBands}><cylinderGeometry args={[1,1,1,10]}/></Batch>
    <mesh position={[0,1.58,-11.49]}><planeGeometry args={[12.23,1.56]}/><meshBasicMaterial map={textures.mural}/></mesh>
    <mesh position={[0,.614,-10.49]}><planeGeometry args={[hallWidth,.25]}/><meshBasicMaterial map={textures.numbers}/></mesh>
  </group>
}

const meadow: Piece[]=[]
const posts: Piece[]=[], foliage: Piece[]=[], hills: Piece[]=[], clouds: Piece[]=[], shade: Piece[]=[], flowers: Piece[]=[]
const flags: Piece[]=[]
const edging: Piece[]=[]
const flagColors=['#df7961','#e6bd55','#6aaeb1']
for(let i=0;i<12;i++){
  const z=1.28-i*1.19
  meadow.push(piece([0,.002,z],[3.8,.004,1.19],i%2?'#8ab75e':'#94bf68'))
}
meadow.push(piece([0,.007,.44],[3.8,.006,.06],'#e9e7c5'))
for(const side of [-1,1]){
  for(let i=0;i<7;i++){
    const x=side*2.39,z=1-i*2.15
    posts.push(piece([x,.27,z],[.048,.54,.048],'#e6ddbb'))
    posts.push(piece([x,.52,z],[.058,.07,.058],'#72a6a6'))
    if(i<6){
      for(const offset of [0,1]){
        edging.push(piece([x,.395,z-.535-offset*1.075],[.022,.027,1.08],'#e9e6ca',[offset?-.078:.078,0,0]))
      }
      if(i%2===1)flags.push(piece([x,.305,z-.75],[.22,.27,1],flagColors[(i+(side===1?1:0))%3],[0,side*.65,0]))
    }
  }
}
const treePositions: Vec[]=[
  [-4.25,2.65,-5.8],[-6.7,3.6,-9.5],[-3.95,2.28,-11.95],[-7.3,3.15,-13.7],
  [4.9,3.3,-7.1],[3.65,2.24,-11.8],[7.2,3.35,-13.6],
  [-9.4,3.25,-23],[9.7,3.4,-23.5],[-12.8,4,-27],[15,3.6,-26],
]
treePositions.forEach(([x,h,z],i)=>{
  posts.push(piece([x,h*.28,z],[h*.057,h*.56,h*.057],'#8b704e'))
  foliage.push(piece([x,h*.72,z],[h*.35,h*.31,h*.31],i%2?'#6da14f':'#6fa858',[0,i*.71,0]),
    piece([x-h*.22,h*.65,z+.09],[h*.24,h*.205,h*.22],'#77ae5a',[0,i,0]),
    piece([x+h*.18,h*.85,z-.12],[h*.22,h*.21,h*.22],'#90b96a',[0,i*.4,0]))
  shade.push(piece([x+.18,.007,z+.1],[h*.37,h*.22,1],'#759d55',[-Math.PI/2,0,0]))
})
shade.push(piece([0,.009,-11.28],[1.39,.42,1],'#709551',[-Math.PI/2,0,0]))
for(let i=0;i<14;i++){
  const x=-32+i*5.3
  hills.push(piece([x,-1.36,-35-(i%4)*2.8],[4.8+(i%3)*1.3,2.7+Math.sin(i*2.3)*1.1,3.5+i%2],i%2?'#78af87':'#669c81',[0,i*.43,0]))
}
hills.push(piece([6.6,-1.33,-20.6],[4.4,2.24,3.6],'#84ab65'),
  piece([-8.6,-1.4,-22.9],[5,2.12,3.4],'#8bb77b'))
for(const [x,y,z,scale] of [[-11,4,-25,1.25],[-2.5,5.2,-28,.9],[12,5.4,-34,1.15],[-2.2,3.9,-39,1.3]]){
  clouds.push(piece([x,y,z],[2.4*scale,.36*scale,.63*scale],'#fffcee'),piece([x-.75*scale,y+.29*scale,z],[.99*scale,.52*scale,.62*scale],'#fffdf3'),
    piece([x+.34*scale,y+.18*scale,z],[1.18*scale,.42*scale,.60*scale],'#fffdf5'))
}
for(let i=0;i<18;i++){
  const side=i%2?1:-1
  const x=side*(2.8+Math.abs(Math.sin(i*241.18))*1.6),z=-2.5-(i*7%21)*.52
  for(let j=0;j<5;j++){
    const dx=Math.sin(i*13.15+j*2.46)*.21, dz=Math.cos(i*1.19+j*3.67)*.2
    flowers.push(piece([x+dx,.042,z+dz],[.035,.027,.035],['#f3d775','#f5e7c5','#df9a80'][(i+j)%3]))
  }
}

const cottage: Piece[]=[
  piece([-4.9,.68,-13.45],[2.16,1.34,1.40],'#f3dcaa'),
  piece([-4.90,.11,-12.47],[2.58,.21,.85],'#b49b75'),
  piece([-4.9,1.39,-12.48],[2.70,.095,.95],'#f3e8c7'),
  piece([-4.44,.58,-12.73],[.36,1.07,.035],'#458a8b'),
]
for(const x of [-5.8,-4.0])cottage.push(piece([x,.79,-12.09],[.085,1.21,.085],'#f6efd7'))
for(const x of [-5.43,-4.14])cottage.push(piece([x,.83,-12.735],[.40,.38,.04],'#669aab'),
  piece([x,.83,-12.70],[.025,.40,.022],'#fff0d0'))
// Solidity and colour breaks at the grassy lip keep the island readable at the waterline.
const islandProfile=[[0,-.025],[.85,-.025],[.96,-.12],[1,-.30],[1.04,-.77]]
const islandShape=islandProfile.map(([r,y])=>new Vector2(r,y)).reverse()
const islandBanks: Piece[]=[
  piece([0,-.55,-4.8],[8.65,.37,13.7],'#d6c38e'),
]
const roofPoints=new Float32Array([-1.27,0,.88,1.27,0,.88,0,.66,.88,-1.27,0,-.88,1.27,0,-.88,0,.66,-.88])
const roofIndices=new Uint16Array([0,1,2,5,4,3,0,2,5,0,5,3,2,1,4,2,4,5])
const pennantPoints=new Float32Array([-.5,.5,0,-.30,-.5,0,.5,.5,0])
const sailPoints=new Float32Array([0,0,0,0,1,0,.8,0,0])
const sailPositions: Vec[]=[[-3.2,-.65,-23],[2.3,-.65,-26],[-13,-.65,-32],[16,-.65,-34]]
const waterLines: Piece[]=Array.from({length:28},(_,i)=>piece([((i*43)%127-64)*.35,-.655,-18-((i*13)%23)],[.4+(i%4)*.27,.01,.04],'#a3d9d4'))

// The shoreline is built in three layers so the view has parallax as the camera travels.
const waterfront: Piece[] = []
for (let i=0;i<13;i++) {
  const x=-82+i*14
  hills.push(piece([x,-3.15,-77-(i%3)*8],[12+i%4,7+(i%4)*2.1,8+i%5],
    i%2?'#789f9d':'#81a4a1',[0,i*.43,0]))
}
for (const side of [-1,1]) {
  hills.push(piece([side*17,-1.45,-31],[7.8,3.95,4.8],'#84a975'),
    piece([side*18,-.89,-26.9],[6.85,1.64,3.1],'#c1b890'))
  for (let i=0;i<5;i++) {
    const x=side*(13+i*1.46), z=-27.0-i*.45, y=1.28+Math.sin(i*.72)*.86
    waterfront.push(piece([x,y,z],[.98,.68,.75],'#e8d9b6'),
      piece([x,y+.38,z],[1.1,.19,.89],i%2?'#a76b59':'#5e8382'),
      piece([x,y,z+.39],[.27,.34,.02],'#63868d'))
  }
}
// A low causeway crosses the eastern inlet, away from the shooting line.
waterfront.push(piece([8.9,.57,-29],[7.5,.19,.74],'#b1a68a'),
  piece([8.9,.85,-28.69],[7.5,.07,.07],'#f1eed6'))
for (let i=0;i<=8;i++) {
  waterfront.push(piece([5.23+i*.92,.70,-28.69],[.06,.31,.06],'#eee7cd'))
  if(i%2===0)waterfront.push(piece([5.23+i*.92,-.02,-29],[.28,1.3,.62],'#a59880'))
}
function YardageBoard({ yards, x }: { yards: number; x: number }) {
  const face = useMemo(() => yardageFace(yards), [yards])
  useEffect(() => () => face.dispose(), [face])
  return <group name={yards+' yard marker'} position={[x,0,ARROW_ORIGIN.z-yards*metersPerYard]}>
    {[-.35,.35].map(offset=><mesh key={offset} position={[offset,.20,0]}>
      <boxGeometry args={[.065,.40,.07]}/><meshStandardMaterial color="#41677a"/>
    </mesh>)}
    <mesh position={[0,.57,0]} rotation={[-.12,0,0]}>
      <boxGeometry args={[1.0,.40,.13]}/><meshStandardMaterial color="#30566b"/>
    </mesh>
    <mesh position={[0,.58,.069]} rotation={[-.12,0,0]}>
      <planeGeometry args={[.97,.37]}/><meshBasicMaterial map={face} toneMapped={false}/>
    </mesh>
    <mesh position={[0,.028,.02]}>
      <boxGeometry args={[1.05,.053,.25]}/><meshStandardMaterial color="#284852"/>
    </mesh>
  </group>
}
export function ArcheryDecor(){
  return <group name="Harbor Range">
    {[5,10].filter(yards=>yards<targetYards).map(yards=><YardageBoard key={yards} yards={yards} x={yards===5?1.54:-1.67}/>)}
    <mesh><sphereGeometry args={[145,32,18]}/><shaderMaterial side={BackSide} depthWrite={false}
      uniforms={{horizon:{value:new Color('#ecf7ea')},zenith:{value:new Color('#77c5e7')}}}
      vertexShader={'varying float elevation;void main(){elevation=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'}
      fragmentShader={'uniform vec3 horizon;uniform vec3 zenith;varying float elevation;void main(){gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.03,.32,elevation)),1.);\n#include <colorspace_fragment>\n}'}
    /></mesh>
    <mesh position={[0,-.69,-15]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[240,210]}/><meshStandardMaterial color="#5eafbc" roughness={.44}/></mesh>
    <mesh position={[0,0,-4.8]} scale={[8.4,1,13.4]}><latheGeometry args={[islandShape,64]}/><meshStandardMaterial color="#9cbd76"/></mesh>
    <Batch pieces={islandBanks} smooth><sphereGeometry args={[1,32,12]}/></Batch>
    <Batch pieces={meadow}><boxGeometry/></Batch>
    <Batch pieces={posts}><cylinderGeometry args={[.95,1,1,9]}/></Batch>
    <Batch pieces={edging}><boxGeometry/></Batch>
    <Batch pieces={flags}><bufferGeometry><bufferAttribute attach="attributes-position" args={[pennantPoints,3]}/><bufferAttribute attach="attributes-normal" args={[new Float32Array([0,0,1,0,0,1,0,0,1]),3]}/></bufferGeometry></Batch>
    <Batch pieces={hills} smooth><sphereGeometry args={[1,14,9]}/></Batch>
    <Batch pieces={foliage} smooth><icosahedronGeometry args={[1,1]}/></Batch>
    <Batch pieces={clouds} smooth><sphereGeometry args={[1,14,9]}/></Batch>
    <Batch pieces={flowers}><icosahedronGeometry args={[1,0]}/></Batch>
    <Batch pieces={shade}><circleGeometry args={[1,28]}/></Batch>
    <Batch pieces={waterfront}><boxGeometry/></Batch>
    <Batch pieces={waterLines}><boxGeometry/></Batch>
    <Batch pieces={cottage}><boxGeometry/></Batch>
    <mesh position={[-4.90,1.33,-13.44]}><bufferGeometry onUpdate={g=>g.computeVertexNormals()}>
      <bufferAttribute attach="attributes-position" args={[roofPoints,3]}/><bufferAttribute attach="index" args={[roofIndices,1]}/>
    </bufferGeometry><meshStandardMaterial color="#bd775c"/></mesh>
    <group position={[3.40,.50,-18.9]}>
      <mesh position={[0,.93,0]}><cylinderGeometry args={[.26,.40,1.86,14]}/><meshStandardMaterial color="#f0e6c9"/></mesh>
      <mesh position={[0,1.27,0]}><cylinderGeometry args={[.298,.322,.33,14]}/><meshStandardMaterial color="#cb7059"/></mesh>
      <mesh position={[0,1.89,0]}><cylinderGeometry args={[.38,.32,.14,16]}/><meshStandardMaterial color="#596e71"/></mesh>
      <mesh position={[0,2.10,0]}><cylinderGeometry args={[.242,.242,.34,12]}/><meshStandardMaterial color="#b4d7cb"/></mesh>
      <mesh position={[0,2.38,0]}><coneGeometry args={[.35,.28,14]}/><meshStandardMaterial color="#be6555"/></mesh>
    </group>
    {sailPositions.map(([x,y,z],i)=><group key={i} position={[x,y,z]} rotation={[0,i*.35,0]}>
      <mesh scale={[.60,.105,.19]}><sphereGeometry args={[1,12,7]}/><meshStandardMaterial color="#f4e9d3"/></mesh>
      <mesh position={[0,.51,0]}><cylinderGeometry args={[.013,.013,1,7]}/><meshStandardMaterial color="#7c6d5a"/></mesh>
      <mesh position={[.025,.14,0]} scale={[.72,.78,1]}><bufferGeometry onUpdate={g=>g.computeVertexNormals()}><bufferAttribute attach="attributes-position" args={[sailPoints,3]}/></bufferGeometry><meshBasicMaterial color={i?'#e59c83':'#fff1cf'} side={2}/></mesh>
    </group>)}
    <group position={[-3.27,-.03,-13.12]} scale={.79} rotation={[0,.65,0]}><AthleteModel variant="mint"/></group>
  </group>
}
