import { useEffect, useRef, type RefObject } from 'react'
import type { Round } from '../app/round'
import type { GestureUpdate } from '../motion/gestures'
import { clamp, type Side } from '../motion/types'
import './motion-guide.css'

interface Props {
  round: Round
  dominantHand: Side
  display: RefObject<GestureUpdate>
}

// The cursor shows the tracked wrist relative to the hand outline.
const palm = 'M-5 8 C-9 5 -10 2 -11 -1 Q-12 -5 -9 -4 L-5 0 L-6 -9 Q-6 -12 -4 -11 L-2 -4 L-2 -13 Q-1 -16 1 -13 L2 -5 L3 -12 Q5 -15 6 -11 L6 -4 L8 -9 Q11 -11 10 -7 L9 3 Q9 11 3 13 L-2 13 Z'
const positionScale = 118

export function MotionGuide({ round, display, dominantHand }: Props) {
  const box = useRef<HTMLElement>(null)
  const cursor = useRef<SVGGElement>(null)
  const area = useRef<SVGCircleElement>(null)
  const progress = useRef<SVGCircleElement>(null)
  const timer = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let handle = 0
    function draw() {
      const model = display.current.presentation
      const root = box.current
      if (root) {
        root.hidden = !model || model.stage === 'armed' || round.phase() !== 'ready'
        if (!root.hidden && model) {
          if (root.dataset.stage !== model.stage) root.dataset.stage = model.stage
          if (model.stage === 'adjust' && timer.current) {
            const seconds = String(Math.ceil(model.adjustmentSeconds))
            if (timer.current.textContent !== seconds) timer.current.textContent = seconds
          }
          const radius = String(model.matchRadius * positionScale)
          area.current?.setAttribute('r', radius)
          progress.current?.setAttribute('r', radius)
          progress.current?.setAttribute('stroke-dasharray', (100 * clamp(model.alignment))+' 100')
          if (cursor.current) {
            cursor.current.style.visibility = model.hand ? 'visible' : 'hidden'
            if (model.hand) {
              const x = clamp((model.hand.x - model.target.x) * positionScale, -64, 64)
              const y = clamp((model.target.y - model.hand.y) * positionScale, -56, 56)
              cursor.current.setAttribute('transform', 'translate(' + x + ' ' + y + ')')
            }
          }
        }
      }
      handle = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(handle)
  }, [display, round])
  return <aside className="ms-motion-guide" ref={box} aria-label="Shot setup" hidden>
    <p className="ms-adjust" role="timer" aria-label="Bowling aim time remaining">
      Adjust your aim <span ref={timer} />s
    </p>
    <p className="ms-motion-prompt" role="status">Hold your hand inside the ring</p>
    <svg viewBox="-72 -64 144 128" aria-label="Move the wrist dot into the ring around the outlined hand" role="img">
      <path d={palm} transform={dominantHand === 'left' ? 'scale(-2.12 2.12)' : 'scale(2.12)'}
        fill="none" stroke="#f3feff" strokeWidth="2" strokeLinejoin="round"/>
      <circle ref={area} r="29" fill="none" stroke="#f0feff" strokeWidth="1.3" strokeDasharray="2 3" opacity=".82"/>
      <circle ref={progress} r="29" pathLength="100" strokeDasharray="0 100" fill="none" stroke="#a9f5c8" strokeWidth="3.5" transform="rotate(-90)"/>
      <g ref={cursor}><circle r="6" fill="#39dfdf" stroke="#102c3a" strokeWidth="2"/><circle r="2" fill="#fff"/></g>
    </svg>
  </aside>
}
