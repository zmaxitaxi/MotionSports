import { DIFFICULTIES, type Difficulty } from '../shared/difficulty'
import './difficulty.css'

export function DifficultyPicker({value, onChange}: {value: Difficulty; onChange: (level: Difficulty) => void}) {
  return <fieldset className="sport-difficulty">
    <legend>Opponent difficulty</legend>
    <div>{DIFFICULTIES.map(level => <label key={level}>
      <input type="radio" name="opponent-difficulty" value={level} checked={value === level} onChange={() => onChange(level)} />
      <span>{level}</span>
    </label>)}</div>
  </fieldset>
}
