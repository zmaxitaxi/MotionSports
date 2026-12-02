import { DifficultyPicker } from './DifficultyPicker'
import type { Difficulty } from '../shared/difficulty'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Camera, Keyboard, Pause, Play, RotateCcw } from 'lucide-react'
import type { Player } from '../championship/match'
import type { Calibration } from '../motion/types'
import type { CameraFrame } from '../motion/camera'
import { playCue, startSprintSound, unlockAudio } from '../shared/audio'
import { createArcadeEngine } from '../sports/arcade/engine'
import { PLAYER_MAX_SPEED_MPS } from '../sports/sprint/pace'
import { SPRINT_FINISH_METRES } from '../sports/sprint/race'
import CameraPreview from '../app/CameraPreview'
import { arcadeSports, type PortedSport } from './arcadeSports'
import { ArcadeScene } from './ArcadeScene'
import './arcade-game.css'
import './score-overlay.css'

type Phase = 'intro' | 'playing' | 'paused' | 'results'
type Props = {
  sport: PortedSport; player: Player; mode: 'keyboard' | 'camera'; readPose: () => CameraFrame | null
  calibration?: Calibration; video?: HTMLVideoElement; cameraError: string; onRetryCamera: () => void; onKeyboard: () => void; onExit: () => void
}
const buttons: Record<PortedSport, {code:string; label:string}[]> = {
  sprint: [{code:'KeyA',label:'Left stride'},{code:'KeyD',label:'Right stride'}],
  'table-tennis': [{code:'Space',label:'Swing'}],
}

export default function ArcadeGame({sport,player,mode,readPose,calibration,video,cameraError,onRetryCamera,onKeyboard,onExit}:Props){
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium')
  const [engine]=useState(()=>createArcadeEngine(sport,player.dominantHand,player.name,calibration))
  const [view,setView]=useState(()=>engine.snapshot())
  const state=useRef(view)
  const [phase,setPhase]=useState<Phase>('intro')
  const [showCamera,setShowCamera]=useState(true)
  const [announcement,setAnnouncement]=useState('')
  const playfield=useRef<HTMLDivElement>(null)
  const info=arcadeSports[sport]
  const instruction=info[mode]

  function begin(){
    unlockAudio()
    engine.start(difficulty)
    state.current=engine.snapshot()
    setView(state.current)
    setAnnouncement('')
    playCue('go')
    setPhase('playing')
  }

  useEffect(()=>{
    if(phase!=='playing')return
    playfield.current?.focus({preventScroll:true})
    const trackSound = sport === 'sprint' ? startSprintSound() : undefined
    let id=0, previous=performance.now(), lastHud=0, clearAt=0
    let lastPoint=state.current.headline
    let nextBoostAt = 0
    const held=new Set<string>()
    const allowed=buttons[sport].map(button=>button.code)
    function releaseKeys(){
      for(const code of held)engine.key(code,false)
      held.clear()
    }
    function pause(){
      releaseKeys()
      setPhase('paused')
    }
    function visibility(){if(document.hidden)pause()}
    function key(event:KeyboardEvent){
      if(event.altKey||event.metaKey||event.ctrlKey)return
      if(event.code==='Escape'&&event.type==='keydown'){event.preventDefault();pause();return}
      if(mode!=='keyboard'||!allowed.includes(event.code))return
      if(event.target instanceof HTMLButtonElement && event.code==='Space')return
      event.preventDefault()
      if(event.repeat)return
      const down=event.type==='keydown'
      if(down)held.add(event.code)
      else held.delete(event.code)
      engine.key(event.code,down)
    }
    function tick(now:number){
      engine.update(Math.min(.1,(now-previous)/1000),mode==='camera'?readPose():null,mode)
      previous=now
      const next=engine.snapshot()
      const last=state.current
      state.current=next
      if (next.sport==='sprint' && last.sport==='sprint') {
        const speed=next.runners[0].speed
        if (next.strides > last.strides) {
          const side = next.strides % 2 ? 'left' : 'right'
          const strength = .82 + .24 * Math.min(1, speed / PLAYER_MAX_SPEED_MPS)
          if (!trackSound?.footstep(side, strength)) playCue('stride', strength)
        }
        if (speed-last.runners[0].speed>1 && now>=nextBoostAt) {
          playCue('accelerate')
          nextBoostAt=now+1300
        }
        if (last.runners[0].distance<150 && next.runners[0].distance>=150) playCue('cheer',.55)
        if (next.finished) playCue('cheer')
      }
      if(next.sport==='table-tennis' && last.sport==='table-tennis'){
        if(next.bounces!==last.bounces)playCue('bounce')
        if(next.strikes!==last.strikes){
          const shot=next.flightTrail?.quality
          playCue(shot==='slam'?'slam':shot==='slow'?'weak':'paddle')
        }
      }
      if(next.sport==='table-tennis' && next.headline!==lastPoint){
        setAnnouncement(next.headline)
        clearAt=now+1050
        lastPoint=next.headline
        playCue('hit')
      }else if(clearAt && now>=clearAt){setAnnouncement('');clearAt=0}
      if(next.finished){
        setView(next); setPhase('results'); playCue('win'); return
      }
      if(now-lastHud>100){setView(next);lastHud=now}
      id=requestAnimationFrame(tick)
    }
    id=requestAnimationFrame(tick)
    window.addEventListener('keydown',key)
    window.addEventListener('keyup',key)
    window.addEventListener('blur',pause)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      trackSound?.stop()
      releaseKeys()
      allowed.forEach(code=>engine.key(code,false))
      cancelAnimationFrame(id)
      window.removeEventListener('keydown',key)
      window.removeEventListener('keyup',key)
      window.removeEventListener('blur',pause)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[engine,mode,phase,readPose,sport])

  return <main className="game-view arcade-game" data-sport={sport} aria-label={info.name}>
    <div className="game-playfield" ref={playfield} tabIndex={-1}>
      <div className="game-canvas"><ArcadeScene state={state} variant={player.avatar} leftHand={player.dominantHand==='left'}/></div>
      {phase==='playing' && <div className="game-hud">
        <div className="game-top"><span className="score-strip">{player.name}</span></div>
        <aside className="ms-scorecard arcade-scorecard" aria-label={info.name+' score'}>
          <div className="ms-scorecard-heading"><span>{info.name}</span><b>{view.headline}</b></div>
          <ol className="ms-score-frames" style={{gridTemplateColumns: `repeat(${Math.min(3,view.stats.length)},minmax(0,1fr))`}}>{view.stats.slice(0,3).map(item=><li key={item.label}><small>{item.label}</small><b>{item.value}</b></li>)}</ol>
          {view.sport==='sprint' && <div className="arcade-distance"><progress aria-label="Race distance" max={SPRINT_FINISH_METRES} value={view.runners[0].distance}/>
            <span>{Math.floor(view.runners[0].distance)} / {SPRINT_FINISH_METRES} m</span></div>}
        </aside>
        {announcement && <div className="ms-score-announcer" role="status"><div className="ms-score-pop"><strong>{announcement}</strong></div></div>}
        {mode==='camera' && showCamera && video && <CameraPreview className="arcade-feed" video={video} readPose={readPose} showLegs/>}
        <div className="game-bottom"><div className="arcade-input-cluster">
          <span className="arcade-cue">{mode==='camera' ? cameraError || view.tracking || instruction : view.tracking || instruction}</span>
          {mode==='keyboard' && <div className="arcade-pad">{buttons[sport].map(({code,label})=>
            <button key={code} type="button" className="button button-secondary" onPointerDown={e=>{
              e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);engine.key(code,true)
            }} onLostPointerCapture={()=>engine.key(code,false)} onClick={e=>{
              if(e.detail===0){engine.key(code,true);engine.key(code,false)}
              playfield.current?.focus({preventScroll:true})
            }}>{label}</button>)}</div>}
        </div><div className="arcade-tools">
          {mode==='camera' && <button type="button" className="button icon-button" aria-label={showCamera?'Hide camera preview':'Show camera preview'} aria-pressed={showCamera} onClick={()=>setShowCamera(!showCamera)}><Camera size={19}/></button>}
          <button type="button" className="button icon-button" aria-label="Pause game" onClick={()=>setPhase('paused')}><Pause size={20}/></button>
        </div></div>
      </div>}
      {phase==='intro' && mode==='camera' && video && <CameraPreview className="arcade-feed" video={video} readPose={readPose} showLegs/>}
      {phase!=='playing' && <div className={'arcade-dialog-wrap arcade-'+phase}>
        <section className="screen-panel arcade-dialog" aria-labelledby="arcade-event-heading">
          <p className="eyebrow">{info.venue} · {phase==='intro'?info.format:info.name}</p>
          <h1 id="arcade-event-heading" className="screen-heading">{phase==='intro'?info.name:phase==='paused'?'Paused':'Round complete'}</h1>
          {phase==='results'?<><strong className="arcade-result">{view.headline}</strong>
            <dl className="arcade-results-list">{view.stats.map(item=><div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl></>
          :<p>{instruction}</p>}
          {mode==='camera' && phase!=='results' && <p className="arcade-tracking-setup">{cameraError || info.framing}</p>}
          {phase !== 'paused' && <DifficultyPicker value={difficulty} onChange={setDifficulty} />}
          <div className="actions">
            <button type="button" className="button button-primary" onClick={phase==='paused'?()=>setPhase('playing'):begin}>
              {phase==='results'?<RotateCcw size={17}/>:phase==='paused'?<Play size={17}/>:<ArrowRight size={17}/>}
              {phase==='results'?'Play again':phase==='paused'?'Resume':'Ready'}</button>
            <button type="button" className="button button-text" onClick={onExit}>Back to arcade</button>
          </div>
          {mode==='camera' && phase!=='results' && <div className="actions arcade-fallback">
            {cameraError && <button type="button" className="button button-secondary" onClick={onRetryCamera}>Retry camera</button>}
            <button type="button" className="button button-text" onClick={onKeyboard}><Keyboard size={16}/>Use keyboard</button>
          </div>}
        </section>
      </div>}
    </div>
  </main>
}
