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
import { BaseballApp } from '../sports/baseball/BaseballApp'
import { BasketballApp } from '../sports/basketball/BasketballApp'

type Props = {
  onBack: () => void
  character: MiiCharacter
  playerName: string
  difficulty: DifficultyId
  mode: SportPlayMode
}

type SportPick = 'baseball' | 'basketball'

/**
 * Friend-code lobby: host shares a 6-char code, one guest joins (2 max),
 * then both race the same score-attack sport and compare totals.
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
  const [sport, setSport] = useState<SportPick>('baseball')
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
    return () => lobby.current?.destroy()
  }, [])

  const pushHello = () => {
    lobby.current?.send({
      type: 'hello',
      role: lobby.current.role,
      player: { ...meRef.current, ready: readyMe },
    })
  }

  const handleMessage = (message: LobbyMessage) => {
    if (message.type === 'hello') {
      setFriend({ ...message.player })
      setLinked(true)
      setStatus(`${message.player.name} is here`)
    }
    if (message.type === 'ready') {
      setFriend((prev) => (prev ? { ...prev, ready: message.ready } : prev))
    }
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
    if (message.type === 'chat') {
      setError(message.text)
      setStatus(message.text)
    }
  }

  const host = async () => {
    setError(null)
    setFriend(null)
    setReadyMe(false)
    try {
      lobby.current?.destroy()
      const session = await createPlazaLobby({
        role: 'host',
        onMessage: handleMessage,
        onStatus: setStatus,
        onConnected: () => {
          setLinked(true)
          playCue('click')
          // Send profile once the guest link is open.
          session.send({
            type: 'hello',
            role: 'host',
            player: { ...meRef.current, ready: false },
          })
        },
        onDisconnected: () => {
          setLinked(false)
          setFriend(null)
          setReadyMe(false)
        },
      })
      lobby.current = session
      setCode(session.code)
      setStatus(`Room ${session.code} — share this code (2 players max)`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Host failed')
    }
  }

  const join = async () => {
    setError(null)
    setFriend(null)
    setReadyMe(false)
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
          session.send({
            type: 'hello',
            role: 'guest',
            player: { ...meRef.current, ready: false },
          })
        },
        onDisconnected: () => {
          setLinked(false)
          setFriend(null)
          setReadyMe(false)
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
    // Keep friend roster fresh with our latest ready + name/Mii.
    pushHello()
    playCue('click')
  }

  const startMatch = () => {
    if (!lobby.current || lobby.current.role !== 'host') return
    if (!readyMe || !friend?.ready) return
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

  const friendName = friend?.name ?? 'Friend'

  if (playing) {
    const versus =
      myScore != null && theirScore != null ? (
        <div className="arcade-versus">
          {mePlayer.name} {myScore} · {friendName} {theirScore} ·{' '}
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
        {myScore == null &&
          (sport === 'basketball' ? (
            <BasketballApp
              character={character}
              difficulty={difficulty}
              mode="challenge"
              onBack={onBack}
              onFinished={finished}
            />
          ) : (
            <BaseballApp
              character={character}
              difficulty={difficulty}
              mode="challenge"
              onBack={onBack}
              onFinished={finished}
            />
          ))}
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
          2-player PeerJS rooms — host a code, friend joins, race a score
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
            <button
              type="button"
              className="arcade-chip"
              onClick={() => void join()}
            >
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
