import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createPlazaLobby,
  ONLINE_PARTY_LIMIT,
  type LobbyMessage,
  type PlazaLobby,
  type RemotePlayer,
} from '../shared/onlineLobby'
import type { DifficultyId, SportPlayMode } from '../shared/difficulty'
import { playCue } from '../shared/audio'
import type { LobbyPlayer, MiiCharacter } from '../shared/characters'
import { PartyRoster } from '../shared/PartyRoster'
import { BasketballApp } from '../sports/basketball/BasketballApp'

type Props = {
  onBack: () => void
  character: MiiCharacter
  playerName: string
  difficulty: DifficultyId
  mode: SportPlayMode
}

/**
 * Friend-code lobby: host shares a 6-char code, one guest joins (2 max),
 * then both race basketball score attack and compare totals.
 */
export function OnlineLobby({
  onBack,
  character,
  playerName,
  difficulty,
}: Props) {
  const lobby = useRef<PlazaLobby | null>(null)
  const mePlayer = useMemo<RemotePlayer>(
    () => ({
      name: playerName.trim() || character.name,
      character,
      ready: false,
    }),
    [playerName, character],
  )
  const meRef = useRef(mePlayer)
  meRef.current = mePlayer

  const [status, setStatus] = useState('Pick host or join')
  const [code, setCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [linked, setLinked] = useState(false)
  const [readyMe, setReadyMe] = useState(false)
  const [friend, setFriend] = useState<RemotePlayer | null>(null)
  const [playing, setPlaying] = useState(false)
  const [myScore, setMyScore] = useState<number | null>(null)
  const [theirScore, setTheirScore] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const roster: LobbyPlayer[] = useMemo(() => {
    const you: LobbyPlayer = {
      id: 'you',
      name: mePlayer.name,
      character: mePlayer.character,
      ready: readyMe,
      you: true,
    }
    if (!friend) return code ? [you] : []
    return [
      you,
      {
        id: 'friend',
        name: friend.name,
        character: friend.character,
        ready: friend.ready,
      },
    ]
  }, [mePlayer, readyMe, friend, code])

  useEffect(() => {
    return () => {
      lobby.current?.destroy()
      lobby.current = null
    }
  }, [])

  const onMessage = (msg: LobbyMessage) => {
    if (msg.type === 'hello') {
      setFriend(msg.player)
      setLinked(true)
      setStatus('Friend connected')
      lobby.current?.send({ type: 'hello', player: meRef.current })
    }
    if (msg.type === 'ready') {
      setFriend((prev) =>
        prev
          ? { ...prev, ready: msg.ready, name: msg.name || prev.name }
          : prev,
      )
    }
    if (msg.type === 'start') {
      setPlaying(true)
      setMyScore(null)
      setTheirScore(null)
      playCue('go')
    }
    if (msg.type === 'score') {
      setTheirScore(msg.score)
    }
  }

  const host = async () => {
    setError(null)
    try {
      lobby.current?.destroy()
      const next = createPlazaLobby()
      lobby.current = next
      const room = await next.host(onMessage)
      setCode(room)
      setLinked(false)
      setFriend(null)
      setReadyMe(false)
      setStatus('Share this code — waiting for friend')
      playCue('beep')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not host')
    }
  }

  const join = async () => {
    setError(null)
    try {
      lobby.current?.destroy()
      const next = createPlazaLobby()
      lobby.current = next
      await next.join(joinCode.trim(), onMessage)
      setCode(joinCode.trim().toUpperCase())
      setLinked(true)
      setStatus('Joined — say hello')
      next.send({ type: 'hello', player: meRef.current })
      playCue('beep')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join')
    }
  }

  const toggleReady = () => {
    const ready = !readyMe
    setReadyMe(ready)
    lobby.current?.send({
      type: 'ready',
      ready,
      name: meRef.current.name,
    })
  }

  const startMatch = () => {
    lobby.current?.send({ type: 'start', sport: 'basketball' })
    setPlaying(true)
    setMyScore(null)
    setTheirScore(null)
    playCue('go')
  }

  const finished = (score: number) => {
    setMyScore(score)
    lobby.current?.send({ type: 'score', score })
  }

  if (playing) {
    const friendName = friend?.name ?? 'Friend'
    const versus =
      myScore != null && theirScore != null ? (
        <div className="arcade-versus">
          You {myScore} · {friendName} {theirScore} —{' '}
          {myScore === theirScore
            ? 'Tie!'
            : myScore > theirScore
              ? 'You win!'
              : `${friendName} wins!`}
          <div className="arcade-mode-row" style={{ justifyContent: 'center' }}>
            <button
              type="button"
              className="arcade-chip"
              onClick={() => {
                setPlaying(false)
                setReadyMe(false)
                setFriend((prev) => (prev ? { ...prev, ready: false } : prev))
              }}
            >
              Back to lobby
            </button>
          </div>
        </div>
      ) : myScore != null ? (
        <div className="arcade-versus">Waiting for {friendName}…</div>
      ) : null

    return (
      <>
        <PartyRoster players={roster} code={code} limit={ONLINE_PARTY_LIMIT} />
        {versus}
        {myScore == null && (
          <BasketballApp
            character={character}
            difficulty={difficulty}
            mode="challenge"
            onBack={onBack}
            onFinished={finished}
          />
        )}
      </>
    )
  }

  return (
    <div className="arcade-shell">
      <PartyRoster players={roster} code={code} limit={ONLINE_PARTY_LIMIT} />
      <div className="arcade-hero">
        <p className="wii-kicker">Online</p>
        <h1>Friend Code</h1>
        <p className="arcade-tag">
          2-player PeerJS rooms — host a code, friend joins, race basketball score
          attack. Set your name on the plaza first.
        </p>
      </div>

      <div className="arcade-online-card">
        <p className="arcade-online-status">{status}</p>
        <p className="arcade-hint">
          Playing as <strong>{mePlayer.name}</strong> · party limit{' '}
          {ONLINE_PARTY_LIMIT}
        </p>
        {code && (
          <p className="arcade-online-code">
            Code <strong>{code}</strong>
          </p>
        )}
        {!linked && (
          <div className="arcade-mode-row">
            <button
              type="button"
              className="arcade-chip arcade-chip-hot"
              onClick={() => void host()}
            >
              Host room
            </button>
            <input
              className="arcade-code-input"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="ROOM CODE"
              maxLength={6}
            />
            <button type="button" className="arcade-chip" onClick={() => void join()}>
              Join
            </button>
          </div>
        )}
        {linked && (
          <div className="arcade-mode-row">
            <button type="button" className="arcade-chip" onClick={toggleReady}>
              {readyMe ? 'Ready ✓' : 'Ready up'}
            </button>
            <span className="arcade-online-status">
              {friend
                ? `${friend.name} ${friend.ready ? 'ready' : 'not ready'}`
                : 'Waiting for friend…'}
            </span>
            {lobby.current?.role === 'host' && (
              <button
                type="button"
                className="arcade-chip arcade-chip-hot"
                disabled={!readyMe || !friend?.ready}
                onClick={startMatch}
              >
                Start basketball race
              </button>
            )}
          </div>
        )}
        {error && <p className="wii-error">{error}</p>}
      </div>

      <button type="button" className="arcade-chip" onClick={onBack}>
        ← Plaza
      </button>
    </div>
  )
}
