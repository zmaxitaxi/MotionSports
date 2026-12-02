import { useEffect, useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { Batch, piece, type Piece } from './VenueBatch'
import { VenueSign } from './VenueSign'
import { FENCE_Y, FENCE_Z, MOUND_Z } from '../sports/baseball/match'

function fieldTexture() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=2048
  const c=canvas.getContext('2d')!
  c.scale(2048/80,2048/80)
  c.translate(40,19)
  for(let i=0;i<21;i++){
    c.fillStyle=i%2?'#79ab69':'#83b574'
    c.fillRect(-40,-19+i*4,80,4.02)
  }
  const disk=(x:number,z:number,r:number,color:string)=>{
    c.beginPath();c.arc(x,z,r,0,2*Math.PI);c.fillStyle=color;c.fill()
  }
  const diamond=(x:number,z:number,size:number,color:string)=>{
    c.save();c.translate(x,z);c.rotate(Math.PI/4);c.fillStyle=color;c.fillRect(-size/2,-size/2,size,size);c.restore()
  }
  c.lineJoin='round'
  c.strokeStyle='#ce986c';c.lineWidth=1.72
  c.beginPath();c.moveTo(0,0);c.lineTo(12,12);c.lineTo(0,24);c.lineTo(-12,12);c.closePath();c.stroke()
  disk(0,0,3.3,'#d5a47d')
  disk(0,MOUND_Z,1.6,'#c89972')
  for(const x of [-1,1]){
    c.strokeStyle='#f7f0dc';c.lineWidth=.095;c.beginPath();c.moveTo(0,-.22);c.lineTo(34*x,34);c.stroke()
    c.lineWidth=.07;c.strokeRect(x*.96-.37,-.75,.74,1.6)
    diamond(12*x,12,.55,'#fff3d9')
  }
  diamond(0,24,.55,'#fff3d9')
  c.fillStyle='#fff4df';c.fillRect(-.32,MOUND_Z-.13,.64,.19)
  c.beginPath();c.moveTo(0,-.26);c.lineTo(-.25,-.05);c.lineTo(-.25,.22);c.lineTo(.25,.22);c.lineTo(.25,-.05);c.closePath();c.fill()
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=8
  return map
}

export function BaseballPark() {
  const grass=useMemo(fieldTexture,[])
  useEffect(()=>()=>grass.dispose(),[grass])
  const {boxes,crowd,trees,clouds}=useMemo(()=>{
    const boxes:Piece[]=[],crowd:Piece[]=[],trees:Piece[]=[],clouds:Piece[]=[]
    const seats=['#e8af77','#599ba3','#e1cba7','#ce826d','#6899ac','#a7b77e']
    for(let bay=-4;bay<=4;bay++){
      const x=bay*7.3,z=FENCE_Z+.22
      boxes.push(piece([x,FENCE_Y/2,z],[7.31,FENCE_Y,.42],'#387e73'),piece([x,FENCE_Y,z],[7.34,.14,.56],'#e8c46c'))
      for(let row=0;row<5;row++){
        const y=4.48+row*.44,back=z+1+row*.87
        boxes.push(piece([x,y-.24,back],[7.28,.52,.99],row%2?'#567f81':'#70999a'))
        for(let i=0;i<12;i++){
          const seed=Math.abs(bay*53+i*19+row*7)
          if(seed%8===0)continue
          const px=x+(i-5.5)*.57
          crowd.push(piece([px,y+.22,back],[.22,.25,.17],seats[seed%6]),
            piece([px,y+.52,back],[.13,.16,.13],['#b68668','#e1b498','#bd9879','#8e6655'][seed%4]))
        }
      }
      if(Math.abs(bay)>1){
        boxes.push(piece([x,8.4,38],[7.45,.25,5.5],'#e9d1a3',[.04,0,0]),piece([x,8.31,35.24],[7.45,.43,.16],'#368c90'))
        for(const dx of [-3,3])boxes.push(piece([x+dx,6.35,39.6],[.13,4,.13],'#6f8580'))
      }
      for(let j=0;j<4;j++){
        const h=3+((bay+8)*13+j*11)%5
        const px=x+j*1.7-3,pz=45+(j%3)*4
        trees.push(piece([px,3+h*.43,pz],[2.4,h,2.1],j%2?'#599485':'#739d73'))
      }
    }
    for(const side of [-1,1]) {
      for(let i=0;i<3;i++){
        const x=side*(20+i),z=22+i*9
        boxes.push(piece([x,5,z],[.22,10,.22],'#738b8c'),piece([x,10,z],[3.45,.81,.30],'#738889'))
        for(let k=-2;k<=2;k++)boxes.push(piece([x+k*.62,10,z-.21],[.49,.47,.13],'#fff1bf'))
      }
      boxes.push(piece([side*29,4.5,30],[.13,9,.13],'#eac660'))
    }
    for(let i=0;i<21;i++){
      const x=(i%7-3)*16+(i%3)*1.4,z=64+(i%5)*4,y=9+(i*17%6)
      clouds.push(piece([x,y,z],[3.5+i%3,1+i%2,2.2],'#fff6df'))
    }
    return {boxes,crowd,trees,clouds}
  },[])
  return <>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-.012,21]}><planeGeometry args={[80,80]}/><meshStandardMaterial map={grass}/></mesh>
    <Batch pieces={boxes}><boxGeometry/></Batch><Batch pieces={crowd}><sphereGeometry args={[1,9,6]}/></Batch>
    <Batch pieces={trees}><icosahedronGeometry args={[1,1]}/></Batch><Batch pieces={clouds} smooth><sphereGeometry args={[1,15,8]}/></Batch>
    <group position={[14,0,44]}>
      <mesh position={[0,5.4,0]}><cylinderGeometry args={[.66,1.25,10.8,12]}/><meshStandardMaterial color="#f5e7cd"/></mesh>
      <mesh position={[0,8.45,0]}><cylinderGeometry args={[.72,.84,1.85,12]}/><meshStandardMaterial color="#d9785c"/></mesh>
      <mesh position={[0,11.33,0]}><cylinderGeometry args={[.65,.65,1.35,10]}/><meshStandardMaterial color="#c4e0db"/></mesh>
      {[10.68,12].map(y=><mesh key={y} position={[0,y,0]}><cylinderGeometry args={[.96,.96,.18,12]}/><meshStandardMaterial color="#355b63"/></mesh>)}
      <mesh position={[0,12.42,0]}><coneGeometry args={[1.04,.8,12]}/><meshStandardMaterial color="#bc684c"/></mesh>
    </group>
    <group position={[0,6.75,37.2]} rotation={[0,Math.PI,0]}><VenueSign title="Harbor Park" caption="MOTION SPORTS  •  BASEBALL CLUB" width={10.9} height={2.55}/></group>
    {[-18,0,18].map(x=><group key={x} position={[x,2.2,FENCE_Z-.02]} rotation={[0,Math.PI,0]}>
      <VenueSign title={x===0?'CENTER FIELD':'HARBOR ATHLETICS'} caption={x===0?'★   ★   ★':'HOME CLUB'} width={6.1} height={1.15} dark="#33776c" accent="#9ab99a"/>
    </group>)}
  </>
}
