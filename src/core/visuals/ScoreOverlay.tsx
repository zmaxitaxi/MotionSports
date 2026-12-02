import { RACK } from '../sports/bowling/physics'
import { bowlingCard } from '../sports/bowling/scoring'
import type { Sport } from '../motion/types'
import type { RoundSnapshot } from '../app/round'
import { targetYards } from './rangeDistance'
import './score-overlay.css'

function RollBoxes({ marks, final = false }: { marks: readonly string[]; final?: boolean }) {
  const cells = !final && marks[0] === 'X' ? ['', 'X'] : marks
  return <span className="ms-roll-boxes" data-balls={final ? 3 : 2} aria-hidden="true">
    {Array.from({ length: final ? 3 : 2 }, (_, i) => <b key={i} data-mark={cells[i]}>{cells[i] ?? ''}</b>)}
  </span>
}

export function ScoreOverlay({ sport, snapshot, standingPins }: { sport: Sport; snapshot: RoundSnapshot; standingPins?: number[] }) {
  const { attempts, phase, feedback, score } = snapshot
  const bowling = sport === 'bowling'
  const card = bowling ? bowlingCard(attempts) : null
  const completedFrame = feedback?.completedFrame
  const finishedFrame = completedFrame !== undefined ? card?.frames[completedFrame - 1] : undefined
  const callout = finishedFrame?.marks[0] === 'X' ? 'Strike!' : finishedFrame?.marks[1] === '/' ? 'Spare!' : null
  const currentFrame = card ? completedFrame ?? (card.complete ? card.frames.length : card.frames.findIndex(frame => !frame.complete) + 1) : null
  const runningScore = card && attempts.length && !card.frames.some(frame => frame.score !== null) ? '–' : score
  const bonusPending = finishedFrame?.score === null
  const value = attempts.at(-1) ?? 0
  const isResult = !!feedback && (phase === 'feedback' || phase === 'finished')
  const special = !!feedback?.celebration
  const heading = bowling ? feedback?.title : special ? 'Bullseye!' : value === 0 ? 'Miss' : `+${value} ${value === 1 ? 'point' : 'points'}`
  const detail = bowling ? (special || feedback?.title === 'Gutter ball' ? `${value} ${value === 1 ? 'pin' : 'pins'} down` : '') : `Arrow ${attempts.length} of 3`
  let cumulative = 0
  return <div className="ms-scoring">
    {bowling && standingPins && <svg className="ms-pin-map" viewBox="0 0 100 76" role="img" aria-label={`Standing pins: ${standingPins.map(i=>i+1).join(', ') || 'none'}`}>
      {RACK.map((pin,i)=>{
        const x=50+pin.x*89, y=64+(pin.z-RACK[0].z)*81
        return <g key={i} opacity={standingPins.includes(i)?1:.25}><circle cx={x} cy={y} r="9.2"/><text x={x} y={y+3.4}>{i+1}</text></g>
      })}
    </svg>}
    <aside className="ms-scorecard" data-sport={sport} aria-label={bowling ? 'Bowling frame scores' : 'Archery arrow scores'}>
      <div className="ms-scorecard-heading">
        <span>{bowling ? 'Bowling' : 'Archery'}{card && <small>Frame {currentFrame}/{card.frames.length}</small>}</span>
        <span>Score <b>{runningScore}</b></span>
      </div>
      {card ? <ol className="ms-score-frames ms-bowling-frames">{card.frames.map((frame,index)=>{
        if(frame.score !== null) cumulative += frame.score
        const pending = frame.complete && frame.score === null
        return <li key={index} data-current={currentFrame === index + 1}
          aria-label={`Frame ${index+1}, ${frame.marks.join(' ') || 'unplayed'}${pending?', bonus pending':frame.score!==null?', cumulative score '+cumulative:''}`}>
          <small>{index+1}</small><RollBoxes marks={frame.marks} final={index === card.frames.length - 1} />
          <span>{pending?'…':frame.score!==null?cumulative:' '}</span>
        </li>
      })}</ol> : <ol className="ms-score-frames ms-arrow-scores">{[0,1,2].map(i=><li key={i}>
        <small>Arrow {i+1}</small><b>{attempts[i] ?? '–'}</b>
      </li>)}</ol>}
      {!bowling && <div className="ms-range-distance"><span>Target distance</span><b>{targetYards.toFixed(1)} yd</b></div>}
    </aside>
    <div className={`ms-score-announcer${completedFrame !== undefined ? ' ms-score-announcer-frame' : ''}`} aria-live="polite" aria-atomic="true">
      {isResult && (finishedFrame ? <div key={attempts.length} className="ms-frame-recap">
        <strong>Frame {completedFrame} complete</strong>
        {callout && <div className="ms-frame-callout">{callout}</div>}
        <div className="ms-frame-recap-score">
          <RollBoxes marks={finishedFrame.marks} final={completedFrame === card?.frames.length} />
          <span>Running score <b>{runningScore}</b></span>
        </div>
        {bonusPending && <small>Bonus pending</small>}
      </div> : <div key={attempts.length} className={`ms-score-pop${special?' ms-score-pop-special':''}`}>
        <strong>{heading}</strong>{detail && <span>{detail}{!bowling && (special || value===0) ? ` · ${value} points` : ''}</span>}
      </div>)}
    </div>
  </div>
}
