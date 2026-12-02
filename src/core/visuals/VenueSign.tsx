import { useEffect, useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'

/** Painted lettering on venue architecture, viewed in the scene's local +Z direction. */
export function VenueSign({title, caption, dark='#144550', accent='#80d6cf', width=6, height=1.4}:
  {title:string; caption:string; dark?:string; accent?:string; width?:number; height?:number}) {
  const map=useMemo(()=>{
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=256
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle=dark
    ctx.fillRect(0,0,1024,256)
    ctx.strokeStyle=accent
    ctx.lineWidth=4
    ctx.strokeRect(12,12,1000,232)
    ctx.fillStyle=accent
    ctx.textAlign='center'
    ctx.font='bold 26px system-ui'
    ctx.fillText(caption,512,66)
    ctx.fillStyle='#fff5da'
    ctx.font='italic 900 96px system-ui'
    ctx.fillText(title,512,176,930)
    for(const x of [38,986]) for(const y of [36,220]){
      ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill()
    }
    const texture=new CanvasTexture(canvas)
    texture.colorSpace=SRGBColorSpace
    return texture
  },[title,caption,dark,accent])
  useEffect(()=>()=>map.dispose(),[map])
  return <mesh><planeGeometry args={[width,height]}/><meshBasicMaterial map={map}/></mesh>
}
