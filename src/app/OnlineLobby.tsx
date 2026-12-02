import { useEffect, useRef, useState } from 'react'
import {
  createPlazaLobby,
  type LobbyMessage,
  type PlazaLobby,
} from '../shared/onlineLobby'
import type { DifficultyId, SportPlayMode } from '../shared/difficulty'
import { playCue } from '../shared/audio'
import type { MiiCharacter } from '../shared/characters'
import { BaseballApp } from '../sports/baseball/BaseballApp'
import { BasketballApp } from '../sports/basketball/BasketballApp'

type Props = {
  onBack: () => void
  character: MiiCharacter
  difficulty: DifficultyId
  mode: SportPlayMode
}

type SportPick = 'baseball' | 'basketball'

/**
 * Friend-code lobby: host shares a 6-char code, guest joins,
 * then both race the same score-attack sport and compare totals.
 */
export function OnlineLobby({ onBack, character, difficulty }: Props) {
  const lobby = useRef<PlazaLobby | null>(null)
  const [status, setStatus] = useState('Pick host or join')
  const [code, setCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [linked, setLinked] = useState(false)
  const [readyMe, setReadyMe] = useState(false)
  const [readyThem, setReadyThem] = useState(false)
  const [friendName, setFriendName] = useState('Friend')
  const [sport, setSport] = useState<SportPick>('baseball')
  const [playing, setPlaying] = useState(false)
  const [myScore, setMyScore] = useState<number | null>(null)
  const [theirScore, setTheirScore] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return () => lobby.current?.destroy()
  }, [])

  const handleMessage = (message: LobbyMessage) => {
    if (message.type === 'hello') {
      setFriendName(message.name || 'Friend')
      setStatus(`${message.name || 'Friend'} joined`)
    }
    if (message.type === 'ready') setReadyThem(message.ready)
    if (message.type === 'start') {
      setSport(message.sport as SportPick)
      setPlaying(true)
      setMyScore(null)
      setTheirScore(null)
      playCue('go')
    }
    if (message.type === 'score') {
      setTheirScore(message.score)
      if (message.done) playCue('beep')
    }
  }

  const host = async () => {
    setError(null)
    try {
      lobby.current?.destroy()
      const session = await createPlazaLobby({
        role: 'host',
        onMessage: handleMessage,
        onStatus: setStatus,
        onConnected: () => {
          setLinked(true)
          playCue('click')
        },
        onDisconnected: () => {
          setLinked(false)
          setReadyThem(false)
        },
      })
      lobby.current = session
      setCode(session.code)
      setStatus(`Room ${session.code} — share this code`)
      session.send({ type: 'hello', role: 'host', name: character.name })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Host failed')
    }
  }

  const join = async () => {
    setError(null)
    try {
      lobby.current?.destroy()
      const session = await createPlazaLobby({
        role: 'guest',
        code: joinCode,
        onMessage: handleMessage,
        onStatus: setStatus,
        onConnected: () => {
          setLinked(true)
          playCue('click')
          session.send({ type: 'hello', role: 'guest', name: character.name })
        },
        onDisconnected: () => {
          setLinked(false)
          setReadyThem(false)
        },
      })
      lobby.current = session
      setCode(session.code)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Join failed')
    }
  }

  const toggleReady = () => {
    const next = !readyMe
    setReadyMe(next)
    lobby.current?.send({ type: 'ready', ready: next })
    playCue('click')
  }

  const startMatch = () => {
    if (!lobby.current || lobby.current.role !== 'host') return
    if (!readyMe || !readyThem) return
    lobby.current.send({
      type: 'start',
      sport,
      difficulty,
      mode: 'challenge',
    })
    setPlaying(true)
    setMyScore(null)
    setTheirScore(null)
    playCue('go')
  }

  const finished = (score: number) => {
    setMyScore(score)
    lobby.current?.send({ type: 'score', sport, score, done: true })
    playCue('finish')
  }

  if (playing) {
    const versus =
      myScore != null && theirScore != null ? (
        <div className="arcade-versus">
          You {myScore} · {friendName} {theirScore} ·{' '}
          {myScore === theirScore
            ? 'Tie!'
            : myScore > theirScore
              ? 'You win!'
              : `${friendName} wins!`}
          <div className="arcade-mode-row" style={{ marginTop: '0.8rem' }}>
            <button
              type="button"
              className="arcade-chip"
              onClick={() => {
                setPlaying(false)
                setReadyMe(false)
                setReadyThem(false)
              }}
            >
              Back to lobby
            </button>
          </div>
        </div>
      ) : myScore != null ? (
        <div className="arcade-versus">Waiting for {friendName}…</div>
      ) : null

    if (sport === 'basketball') {
      return (
        <>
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
      <>
        {versus}
        {myScore == null && (
          <BaseballApp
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
      <div className="arcade-hero">
        <p className="wii-kicker">Online</p>
        <h1>Friend Code</h1>
        <p className="arcade-tag">
          Host a room, share the code, race a score attack together.
        </p>
      </div>

      <div className="arcade-online-card">
        <p className="arcade-online-status">{status}</p>
        {code && (
          <p className="arcade-online-code">
            Code <strong>{code}</strong>
          </p>
        )}
        {!linked && (
          <div className="arcade-mode-row">
            <button type="button" className="arcade-chip arcade-chip-hot" onClick={() => void host()}>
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
          <>
            <div className="arcade-mode-row">
              <button
                type="button"
                className={`arcade-chip ${sport === 'baseball' ? 'arcade-chip-hot' : ''}`}
                onClick={() => setSport('baseball')}
              >
                Baseball race
              </button>
              <button
                type="button"
                className={`arcade-chip ${sport === 'basketball' ? 'arcade-chip-hot' : ''}`}
                onClick={() => setSport('basketball')}
              >
                Basketball race
              </button>
            </div>
            <div className="arcade-mode-row">
              <button type="button" className="arcade-chip" onClick={toggleReady}>
                {readyMe ? 'Ready ✓' : 'Ready up'}
              </button>
              <span className="arcade-online-status">
                You {readyMe ? 'ready' : '…'} · {friendName}{' '}
                {readyThem ? 'ready' : '…'}
              </span>
              {lobby.current?.role === 'host' && (
                <button
                  type="button"
                  className="arcade-chip arcade-chip-hot"
                  disabled={!readyMe || !readyThem}
                  onClick={startMatch}
                >
                  Start race
                </button>
              )}
            </div>
          </>
        )}
        {error && <p className="wii-error">{error}</p>}
      </div>

      <button type="button" className="arcade-chip" onClick={onBack}>
        ← Plaza
      </button>
    </div>
  )
}
