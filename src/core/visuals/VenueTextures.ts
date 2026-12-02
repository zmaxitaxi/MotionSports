import { CanvasTexture, SRGBColorSpace } from 'three'

function painted(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function mapleFinish() {
  return painted(320,1536,ctx=>{
    let seed=419
    const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
    const woods=['#d7a667','#e3b87e','#deb17a','#eac28d','#dcb27d']
    for(let board=0;board<20;board++){
      let top=-Math.floor(random()*230)
      while(top<1536){
        const height=180+Math.floor(random()*310)
        ctx.fillStyle=woods[Math.floor(random()*woods.length)]
        ctx.fillRect(board*16,top,16,height)
        ctx.fillStyle='#9e734a38';ctx.fillRect(board*16,top,16,1)
        for(let j=0;j<8;j++){
          const x=board*16+random()*16
          ctx.strokeStyle=j%2?'#ffdfa522':'#926e4323';ctx.lineWidth=.45
          ctx.beginPath();ctx.moveTo(x,top);ctx.bezierCurveTo(x+2,top+height*.3,x-2,top+height*.7,x,top+height);ctx.stroke()
        }
        top+=height
      }
    }
  })
}

export function bowlingMural() {
  return painted(2048,320,ctx=>{
    const fill=(color:string,points:number[][])=>{
      ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()
    }
    ctx.fillStyle='#42a6ae';ctx.fillRect(0,0,2048,320)
    ctx.fillStyle='#78c7bf';ctx.fillRect(0,0,2048,132)
    ctx.fillStyle='#ffe193';ctx.beginPath();ctx.arc(1510,98,71,0,Math.PI*2);ctx.fill()
    for(const [x,y,r] of [[80,45,27],[200,59,15],[615,56,22],[1260,34,18],[1820,55,25]]){
      ctx.fillStyle='#d5e9d5';ctx.beginPath();ctx.ellipse(x,y,r*2.5,r*.35,0,0,Math.PI*2);ctx.fill()
    }
    fill('#438c94',[[0,170],[0,110],[153,63],[305,130],[447,99],[617,156],[798,135],[882,180]])
    fill('#388b91',[[1190,178],[1322,141],[1449,122],[1577,145],[1750,81],[1883,126],[2048,91],[2048,178]])
    for(let i=0;i<3;i++){
      ctx.fillStyle=['#f8d5a4','#eea377','#d67a65'][i];ctx.beginPath()
      ctx.moveTo(0,155+i*27);ctx.bezierCurveTo(225,73+i*27,390,317+i*27,682,210+i*27)
      ctx.bezierCurveTo(975,101+i*27,1090,207+i*27,1340,215+i*27)
      ctx.bezierCurveTo(1605,226+i*27,1785,45+i*27,2048,149+i*27)
      ctx.lineTo(2048,320);ctx.lineTo(0,320);ctx.fill()
    }
    ctx.save();ctx.translate(1010,115);ctx.rotate(-.04)
    ctx.font='italic bold 104px Trebuchet MS, sans-serif';ctx.textAlign='center'
    ctx.fillStyle='#306879';ctx.fillText('Cove Lanes',4,6)
    ctx.fillStyle='#fff5d8';ctx.fillText('Cove Lanes',0,0);ctx.restore()
    for(const x of [314,528,1544,1765]){
      const y=x%3?52:78
      fill('#fff1c4',[[x,y-13],[x+3,y-3],[x+13,y],[x+3,y+3],[x,y+13],[x-3,y+3],[x-13,y],[x-3,y-3]])
    }
  })
}

export function laneNumbers(count: number) {
  return painted(count*200,64,ctx=>{
    ctx.fillStyle='#285e67';ctx.fillRect(0,0,count*200,64)
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 39px Trebuchet MS, sans-serif'
    for(let i=0;i<count;i++){
      const x=100+i*200
      ctx.fillStyle='#c7e4df';ctx.fillText(String(i+1).padStart(2,'0'),x,34)
      ctx.fillStyle='#75aaac';ctx.fillRect(x-75,31,34,3);ctx.fillRect(x+41,31,34,3)
    }
  })
}

export function laneDisplay(number: string) {
  return painted(360,156,ctx=>{
    ctx.fillStyle='#243e4d';ctx.fillRect(0,0,360,156)
    ctx.fillStyle='#76cbc4';ctx.fillRect(0,0,360,8)
    ctx.textAlign='left';ctx.fillStyle='#b6d8d6';ctx.font='bold 21px Trebuchet MS, sans-serif';ctx.fillText('LANE',24,42)
    ctx.fillStyle='#eff4da';ctx.font='bold 88px Trebuchet MS, sans-serif';ctx.fillText(number,19,128)
    for(let row=0;row<4;row++)for(let pin=0;pin<=row;pin++){
      ctx.beginPath();ctx.arc(246+(pin-row/2)*20,107-row*21,7,0,Math.PI*2);ctx.fillStyle='#bce8dd';ctx.fill()
    }
  })
}

export function teamJersey(base: string, trim: string, team: string) {
  return painted(512,256,ctx=>{
    ctx.fillStyle=base;ctx.fillRect(0,0,512,256)
    // Draw continuously across the front UV seam.
    ctx.fillStyle=trim;ctx.fillRect(0,0,512,8)
    for(const x of [0,512]){
      ctx.save();ctx.translate(x,0)
      ctx.strokeStyle=trim;ctx.lineWidth=9;ctx.beginPath()
      if(team==='violet'){ctx.moveTo(-111,71);ctx.lineTo(0,116);ctx.lineTo(111,71)}
      else if(team==='coral'){ctx.moveTo(-107,78);ctx.bezierCurveTo(-64,58,27,100,110,84)}
      else {ctx.moveTo(-108,122);ctx.lineTo(109,64)}
      ctx.stroke();ctx.translate(0,11);ctx.lineWidth=3;ctx.stroke();ctx.restore()
    }
    ctx.strokeStyle=trim;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(167,66)
    ctx.quadraticCurveTo(256,93,345,66);ctx.stroke()
    // Team crest set above the chest panel.
    ctx.fillStyle=trim;ctx.beginPath();ctx.arc(477,43,10,0,Math.PI*2);ctx.fill()
    ctx.strokeStyle=base;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(473,47);ctx.lineTo(479,39);ctx.stroke()
    ctx.fillStyle=trim;ctx.fillRect(0,239,512,3)
  })
}

export function yardageFace(yards: number) {
  return painted(384,160,ctx=>{
    ctx.fillStyle='#254962'; ctx.fillRect(0,0,384,160)
    ctx.fillStyle='#74c3cb'; ctx.fillRect(0,0,384,10)
    ctx.fillStyle='#fffbed'; ctx.textBaseline='alphabetic'
    ctx.textAlign='right'; ctx.font='bold 130px Trebuchet MS, sans-serif'
    ctx.fillText(String(yards),238,131)
    ctx.textAlign='left'; ctx.font='bold 58px Trebuchet MS, sans-serif'
    ctx.fillText('yd',247,125)
  })
}
