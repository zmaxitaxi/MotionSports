import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Color, InstancedMesh, Object3D } from 'three'

export type Vec = [number,number,number]
export type Piece = { at: Vec; size: Vec; color: string; tilt?: Vec }
export const piece=(at: Vec,size: Vec,color: string,tilt?: Vec): Piece=>({at,size,color,tilt})

export function Batch({ pieces, children, smooth=false }: { pieces: Piece[]; children: ReactNode; smooth?: boolean }) {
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
