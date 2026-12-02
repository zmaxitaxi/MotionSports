import type { PoseCard } from '../sports/human-tetris/poses'
import './human-tetris.css'

export function PosePicture({ card }: { card: PoseCard }) {
  return <div className="ht-picture">
    <img src={`${import.meta.env.BASE_URL}art/human-tetris-poses.png`} alt={card.cue} draggable={false}
      style={{ left: `${-(card.tile % 2) * 100}%`, top: `${-Math.floor(card.tile / 2) * 100}%` }} />
  </div>
}
