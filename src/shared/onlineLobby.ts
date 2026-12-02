import { Peer, type DataConnection } from 'peerjs'

const PEER_PREFIX = 'msplaza-'

export type LobbyRole = 'host' | 'guest'

export type LobbyMessage =
  | { type: 'hello'; role: LobbyRole; name: string }
  | { type: 'ready'; ready: boolean }
  | { type: 'start'; sport: string; difficulty: string; mode: string }
  | { type: 'score'; sport: string; score: number; done?: boolean }
  | { type: 'chat'; text: string }

function makeRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)]!
  }
  return code
}

function peerIdForCode(code: string) {
  return `${PEER_PREFIX}${code.toUpperCase()}`
}

export type PlazaLobby = {
  role: LobbyRole
  code: string
  destroy: () => void
  send: (message: LobbyMessage) => void
}

type Options = {
  role: LobbyRole
  code?: string
  onMessage: (message: LobbyMessage) => void
  onStatus: (status: string) => void
  onConnected: () => void
  onDisconnected: () => void
}

/** PeerJS friend-code lobby for plaza sports / score races. */
export async function createPlazaLobby(options: Options): Promise<PlazaLobby> {
  const code =
    options.role === 'host'
      ? makeRoomCode()
      : (options.code ?? '').trim().toUpperCase()

  if (options.role === 'guest' && code.length < 4) {
    throw new Error('Enter the host room code to join.')
  }

  const peer = new Peer(peerIdForCode(code), { debug: 0 })
  let conn: DataConnection | null = null
  let destroyed = false

  const send = (message: LobbyMessage) => {
    if (conn?.open) conn.send(message)
  }

  const wire = (connection: DataConnection) => {
    conn = connection
    connection.on('open', () => {
      options.onStatus('Linked')
      options.onConnected()
    })
    connection.on('data', (data) => {
      options.onMessage(data as LobbyMessage)
    })
    connection.on('close', () => {
      options.onStatus('Friend left')
      options.onDisconnected()
    })
    connection.on('error', () => {
      options.onStatus('Connection error')
    })
  }

  await new Promise<void>((resolve, reject) => {
    peer.on('open', () => {
      options.onStatus(
        options.role === 'host' ? `Room ${code} — waiting…` : `Joining ${code}…`,
      )
      if (options.role === 'guest') {
        const connection = peer.connect(peerIdForCode(code), { reliable: true })
        wire(connection)
      }
      resolve()
    })
    peer.on('error', (err) => {
      reject(err instanceof Error ? err : new Error('Could not open lobby'))
    })
  })

  if (options.role === 'host') {
    peer.on('connection', (connection) => {
      wire(connection)
      options.onStatus('Friend joined!')
    })
  }

  return {
    role: options.role,
    code,
    send,
    destroy: () => {
      if (destroyed) return
      destroyed = true
      conn?.close()
      peer.destroy()
    },
  }
}
