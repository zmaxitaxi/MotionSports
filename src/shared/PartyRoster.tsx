import type { LobbyPlayer } from './characters'

type Props = {
  players: LobbyPlayer[]
  code?: string
  limit?: number
}

/** Top-right live party strip — Miis + names for everyone in the room. */
export function PartyRoster({ players, code, limit = 2 }: Props) {
  if (players.length === 0) return null
  return (
    <aside className="party-roster" aria-label="Players in this room">
      <div className="party-roster-head">
        <span>In room</span>
        <strong>
          {players.length}/{limit}
          {code ? ` · ${code}` : ''}
        </strong>
      </div>
      <ul className="party-roster-list">
        {players.map((player) => (
          <li key={player.id} className={player.you ? 'party-you' : undefined}>
            <span
              className="party-face"
              style={{ background: player.character.skin }}
              aria-hidden
            >
              <span
                className="party-hair"
                style={{ background: player.character.hair }}
              />
              <span className="party-eye" />
              <span className="party-eye party-eye-r" />
              <span
                className="party-jersey"
                style={{ background: player.character.jersey }}
              />
            </span>
            <span className="party-meta">
              <strong>
                {player.name}
                {player.you ? ' (you)' : ''}
              </strong>
              <em>{player.ready ? 'Ready' : 'Waiting'}</em>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  )
}
