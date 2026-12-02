import { Peer, type DataConnection } from 'peerjs'
import type { HumanId } from './race'
import type { SprintSnapshot } from './race'
import type { Side } from '../../motion/types'

const PEER_PREFIX = 'msprint-'

export type OnlineRole = 'host' | 'guest'

export type OnlineMessage =
  | { type: 'hello'; role: OnlineRole }
  | { type: 'peer-ready' }
  | { type: 'start-countdown' }
  | { type: 'stride'; who: HumanId; side: Side; tMs: number }
  | { type: 'state'; snap: SprintSnapshot }
  | { type: 'chat'; text: string }

function makeRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return code
}

function peerIdForCode(code: string): string {
  return `${PEER_PREFIX}${code.toUpperCase()}`
}

export type SprintOnlineSession = {
  role: OnlineRole
  code: string
  destroy: () => void
  send: (message: OnlineMessage) => void
}

type CreateOptions = {
  role: OnlineRole
  /** Required when joining. */
  code?: string
  onMessage: (message: OnlineMessage) => void
  onStatus: (status: string) => void
  onConnected: () => void
  onDisconnected: () => void
}

/**
 * Lightweight PeerJS room. Host creates a 6-character code; guest joins it.
 * Pose stays local — only strides + race snapshots cross the wire.
 */
export async function createSprintOnlineSession(
  options: CreateOptions,
): Promise<SprintOnlineSession> {
  const code =
    options.role === 'host'
      ? makeRoomCode()
      : (options.code ?? '').trim().toUpperCase()

  if (options.role === 'guest' && code.length < 4) {
    throw new Error('Enter the host room code to join.')
  }

  const peer = new Peer(peerIdForCode(code), {
    debug: 0,
  })

  let conn: DataConnection | null = null
  let destroyed = false

  const send = (message: OnlineMessage) => {
    if (conn?.open) conn.send(message)
  }

  const wire = (connection: DataConnection) => {
    conn = connection
    connection.on('open', () => {
      options.onStatus('Linked')
      options.onConnected()
      send({ type: 'hello', role: options.role })
    })
    connection.on('data', (data) => {
      if (!data || typeof data !== 'object') return
      options.onMessage(data as OnlineMessage)
    })
    connection.on('close', () => {
      options.onStatus('Disconnected')
      options.onDisconnected()
    })
    connection.on('error', () => {
      options.onStatus('Connection error')
    })
  }

  await new Promise<void>((resolve, reject) => {
    const fail = (error: unknown) => {
      const message =
        error instanceof Error ? error.message : 'Could not open online room.'
      reject(new Error(message))
    }
    peer.on('error', fail)
    peer.on('open', () => {
      peer.off('error', fail)
      resolve()
    })
  })

  if (destroyed) {
    peer.destroy()
    throw new Error('Session cancelled.')
  }

  if (options.role === 'host') {
    options.onStatus(`Room ${code} — waiting for friend…`)
    peer.on('connection', (connection) => {
      wire(connection)
    })
  } else {
    options.onStatus(`Joining ${code}…`)
    wire(peer.connect(peerIdForCode(code), { reliable: true }))
  }

  return {
    role: options.role,
    code,
    send,
    destroy: () => {
      destroyed = true
      conn?.close()
      peer.destroy()
    },
  }
}
