import type { MiiCharacter } from './characters'
import { CHARACTERS } from './characters'

type Props = {
  selected: MiiCharacter
  onSelect: (character: MiiCharacter) => void
  playerName: string
  onPlayerName: (name: string) => void
}

/** Wii-style Mii picker strip for the Sports Plaza. */
export function CharacterSelect({
  selected,
  onSelect,
  playerName,
  onPlayerName,
}: Props) {
  return (
    <section className="mii-picker" aria-label="Choose your Mii">
      <div className="mii-picker-head">
        <p className="wii-kicker">Your athlete</p>
        <h2>Pick your Mii</h2>
      </div>
      <label className="mii-name-field">
        <span>Your name</span>
        <input
          value={playerName}
          maxLength={16}
          placeholder="Type a name"
          onChange={(event) => onPlayerName(event.target.value)}
        />
      </label>
      <div className="mii-picker-row">
        {CHARACTERS.map((character) => {
          const on = character.id === selected.id
          return (
            <button
              key={character.id}
              type="button"
              className={on ? 'mii-chip mii-chip-on' : 'mii-chip'}
              onClick={() => onSelect(character)}
              aria-pressed={on}
            >
              <span
                className="mii-chip-face"
                style={{ background: character.skin }}
              >
                <span
                  className="mii-chip-hair"
                  style={{ background: character.hair }}
                />
                <span className="mii-chip-eye" />
                <span className="mii-chip-eye mii-chip-eye-r" />
              </span>
              <span
                className="mii-chip-body"
                style={{ background: character.jersey }}
              />
              <span className="mii-chip-name">{character.name}</span>
            </button>
          )
        })}
      </div>
      <p className="mii-picker-note">
        Playing as <strong>{playerName || selected.name}</strong> — name + Mii
        show in online rooms.
      </p>
    </section>
  )
}
