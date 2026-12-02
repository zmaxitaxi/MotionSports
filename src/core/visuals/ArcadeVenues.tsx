import { memo, useEffect, useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { Batch, piece, type Piece, type Vec } from './VenueBatch'
import { mapleFinish } from './VenueTextures'

const sea = '#71c3cc', pine = '#3e8278', cream = '#ffebc8', coral = '#da785a'

function Sign({ name, at, width, height, color = '#245c65', reverse = false }: {
  name: string; at: Vec; width: number; height: number; color?: string; reverse?: boolean
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = Math.max(96, Math.round(1024 * height / width))
    const pen = canvas.getContext('2d')!
    pen.fillStyle = color
    pen.fillRect(0, 0, canvas.width, canvas.height)
    pen.fillStyle = '#fff5d9'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.font = 'italic bold ' + Math.round(canvas.height * 0.59) + 'px Trebuchet MS, sans-serif'
    pen.fillText(name, 512, canvas.height * .53, 930)
    pen.fillStyle = '#e7af70'
    pen.fillRect(0, canvas.height * .90, 1024, canvas.height * .045)
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    return map
  }, [name, color, height, width])
  useEffect(() => () => texture.dispose(), [texture])
  return <mesh position={at} rotation={[0, reverse ? Math.PI : 0, 0]}>
    <planeGeometry args={[width, height]} /><meshBasicMaterial map={texture} />
  </mesh>
}

const horizon: Piece[] = []
for (let i = 0; i < 20; i++) {
  const x = -108 + i * 11.3
  horizon.push(piece([x,-4,-57 - i % 4 * 2.6], [15,8 + 5*Math.cos(i*1.7),10], ['#779e91','#8dae9c','#769d95'][i%3]))
}

const clouds: Piece[] = [], ripples: Piece[] = []
for (let cluster=0;cluster<6;cluster++) {
  const x=(cluster-2.6)*19, z=-51-(cluster%3)*9, y=7+(cluster%3)*3.6
  for(let j=0;j<4;j++) clouds.push(piece([x+j*1.8,y+.65*Math.sin(j),z],[3.35,1.15+Math.sin(j)*.63,1.6],'#fff9e6'))
}
for(let i=0;i<90;i++) {
  const x=Math.sin(i*83.3)*46, z=-4-(i*3.17)%55
  ripples.push(piece([x,-.608,z],[1.2+i%4*.62,.016,.07+i%3*.06],i%4===0?'#d0e6d9':'#9dd1cc'))
}
function Coast({ at = [0,0,0], scale = 1 }: {at?: Vec; scale?: number}) {
  return <group position={at} scale={scale}>
    <Batch pieces={clouds}><icosahedronGeometry args={[1,1]}/></Batch>
    <Batch pieces={ripples}><boxGeometry/></Batch>
    <Batch pieces={horizon}><icosahedronGeometry args={[1,0]} /></Batch>
    <mesh position={[0,-.62,-19]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[260,130]}/><meshStandardMaterial color={sea}/></mesh>
    <group position={[14,-1,-30]}>
      <mesh position={[0,.3,0]} scale={[5,2,3.4]}><icosahedronGeometry args={[1,0]}/><meshStandardMaterial color="#829c81" flatShading/></mesh>
      <mesh position={[0,3.45,0]}><cylinderGeometry args={[.55,.92,4.8,14]}/><meshStandardMaterial color={cream}/></mesh>
      <mesh position={[0,4.15,0]}><cylinderGeometry args={[.66,.74,.82,14]}/><meshStandardMaterial color={coral}/></mesh>
      <mesh position={[0,5.87,0]}><cylinderGeometry args={[.82,.77,.19,14]}/><meshStandardMaterial color={pine}/></mesh>
      <mesh position={[0,6.24,0]}><cylinderGeometry args={[.46,.49,.66,8]}/><meshStandardMaterial color="#91cacf"/></mesh>
      <mesh position={[0,6.78,0]}><coneGeometry args={[.86,.59,8]}/><meshStandardMaterial color={coral}/></mesh>
    </group>
  </group>
}

const track: Piece[] = [
  piece([0,-.18,-42],[23,.3,99],'#a3bb86'),
  piece([0,-.068,-42],[7.4,.13,98],'#ce8264'),
  piece([0,.006,0],[7.3,.012,.16],cream),
  piece([0,.006,-84],[7.3,.012,.16],cream),
]
const spectators:Piece[] = []
const pennants:Piece[] = []
const seatColors = ['#69999c','#d88c6d','#e4c077','#eff0d9']
for (const x of [-3.45,-1.15,1.15,3.45]) track.push(piece([x,.006,-42],[.06,.012,98],cream))
for (let z=3; z>=-89; z-=4) {
  track.push(piece([4.8,.52,z],[.095,1.04,.095],'#487d7e'))
  if (z > -89) track.push(piece([4.8,.88,z-2],[.07,.07,4],cream))
}
for (const z of [-5,-25,-45,-65,-84]) {
  for (let row=0;row<4;row++) {
    track.push(piece([-5.6-row*.69,.21+row*.31,z],[.78,.42+row*.6,14],'#adafa1'))
    for (let i=0;i<15;i++) track.push(piece([-5.6-row*.69,.49+row*.61,z-6+i*.86],[.55,.18,.67],seatColors[(row+Math.floor(i/3))%4]))
  }
  for(let row=0;row<3;row++){
    for(let seat=0;seat<11;seat++){
      if((seat+row)%4===0)continue
      const x=-5.65-row*.69, y=.67+row*.61, chairZ=z-5.8+seat*1.04
      spectators.push(piece([x,y,chairZ],[.19,.24,.19],seatColors[(seat+row)%4]),
        piece([x+.02,y+.31,chairZ],[.15,.16,.14],['#cb9d77','#dfb78b','#ad806c'][(seat*2+row)%3]))
    }
  }
  track.push(piece([4.82,1.59,z],[.075,3.18,.075],cream))
  pennants.push(piece([5.15,2.89,z],[.68,.4,.035],z%3===0?coral:'#dfac56',[0,.2,-.18]))
  track.push(piece([-7.25,3.7,z],[4.8,.19,15.4],cream,[0,0,-.08]))
  for (const side of [-1,1]) track.push(piece([-8.75,1.85,z+side*6.5],[.18,3.7,.18],pine))
}
for(const x of [-3.9,3.9]) track.push(piece([x,2,-84],[.22,4,.22],cream))
track.push(piece([0,4.0,-84],[8.1,.7,.22],pine))

export const SprintVenue = memo(function SprintVenue(){
  return <><Coast at={[0,0,-40]} scale={1.8}/><Batch pieces={track}><boxGeometry/></Batch>
    <Batch pieces={spectators}><icosahedronGeometry args={[1,0]}/></Batch>
    <Batch pieces={pennants}><boxGeometry/></Batch>
    <Sign name="Harbor Track" at={[0,4,-83.88]} width={8.05} height={.71}/>
    {[20,40,60,80,100,120,140,160,180,200].map(m=><Sign key={m} name={m+' m'} at={[4.8,.66,-m*.42]} width={1.08} height={.56}/>)}
  </>
})

const clubhouse: Piece[] = []
// Open windows face the bay. A dark lower wall keeps a white ball readable.
clubhouse.push(piece([0,.53,-4.6],[11,1.06,.16],pine),piece([0,1.1,-4.6],[11,.09,.25],cream))
for(const x of [-5.4,-3.6,-1.8,0,1.8,3.6,5.4]){
  clubhouse.push(piece([x,2.13,-4.59],[.12,2.16,.12],'#c5a276'))
}
for(const side of [-1,1]) {
  clubhouse.push(piece([side*5.4,1.65,0],[.15,3.3,10], '#85a9a0'))
  for(const z of [-3.6,-1.6,.4,2.4]){
    clubhouse.push(piece([side*3.6,.34,z],[.44,.15,1.6],'#ce9569'),
      piece([side*3.84,.60,z],[.09,.49,1.6],'#dfa778'),
      piece([side*3.67,.14,z],[.22,.28,1.2],pine))
  }
}
for(const z of [-4.5,-2.3,0,2.3,4.5]) {
  clubhouse.push(piece([0,3.47,z],[10.9,.19,.16],'#bd986d'))
}
clubhouse.push(piece([0,3.7,0],[11,.22,10],cream))
const table: Piece[] = [
  piece([0,.738,0],[1.52,.044,2.74],'#2a7279'),piece([0,.766,0],[1.52,.012,2.74],'#478d98'),
  piece([0,.774,0],[.014,.004,2.72],'#eff7e7'),
  piece([0,.929,0],[1.65,.014,.012],'#fff6dc'),
]
for(const side of [-1,1]){
  table.push(piece([side*.748,.775,0],[.017,.004,2.74],cream),piece([0,.775,side*1.36],[1.51,.004,.017],cream),
    piece([side*.822,.838,0],[.022,.19,.024],pine),piece([side*.50,.24,0],[.04,.04,2.1],'#38656a'))
  for(const end of [-1,1]) table.push(piece([side*.52,.36,end*1.02],[.06,.72,.07], '#53787a'))
}
for(let i=-32;i<=32;i++)table.push(piece([i*.025,.848,0],[.004,.148,.004],'#36565a'))
for(let i=0;i<7;i++)table.push(piece([0,.781+i*.022,0],[1.61,.003,.003],'#36565a'))
export const TableVenue = memo(function TableVenue(){
  const wood=useMemo(()=>mapleFinish(),[])
  useEffect(()=>()=>wood.dispose(),[wood])
  return <><Coast at={[-2,-.18,1]} scale={.67}/>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.006,0]}><planeGeometry args={[11,11]}/><meshStandardMaterial map={wood}/></mesh>
    <Batch pieces={clubhouse}><boxGeometry/></Batch><Batch pieces={table}><boxGeometry/></Batch>
    <Sign name="Cove Table Club" at={[-2.36,.66,-4.51]} width={3.14} height={.48}/>
    <Sign name="Court 01" at={[2.47,.66,-4.51]} width={1.84} height={.48}/>
  </>
})
