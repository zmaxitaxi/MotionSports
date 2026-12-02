const assets = {
  steps: 'track-steps.wav',
  crowd: 'track-crowd.mp3',
} as const

type Track = keyof typeof assets
const decoded = new WeakMap<AudioContext, Map<Track, Promise<AudioBuffer>>>()

function loadTrack(ctx: AudioContext, track: Track) {
  let cache = decoded.get(ctx)
  if (!cache) {
    cache = new Map()
    decoded.set(ctx, cache)
  }
  const loading = cache.get(track)
  if (loading) return loading
  const request = fetch(import.meta.env.BASE_URL + 'art/audio/' + assets[track])
    .then(response => {
      if (!response.ok) throw new Error('Sprint audio unavailable')
      return response.arrayBuffer()
    })
    .then(data => ctx.decodeAudioData(data))
    .catch((error: unknown) => {
      cache.delete(track)
      throw error
    })
  cache.set(track, request)
  return request
}

export function createSprintSound(ctx: AudioContext, output: AudioNode) {
  const bus = ctx.createGain()
  bus.connect(output)
  let active = true
  let loop: AudioBufferSourceNode | undefined
  let steps: AudioBuffer | undefined
  const variation = { left: 0, right: 0 }

  function syncVisibility() {
    bus.gain.value = document.hidden ? 0 : 1
  }
  syncVisibility()
  document.addEventListener('visibilitychange', syncVisibility)
  void loadTrack(ctx, 'steps').then(buffer => { steps = buffer }).catch(() => {})
  void loadTrack(ctx, 'crowd').then(buffer => {
    if (!active) return
    loop = ctx.createBufferSource()
    loop.buffer = buffer
    loop.loop = true
    const ambience = ctx.createGain()
    ambience.gain.setValueAtTime(0, ctx.currentTime)
    ambience.gain.linearRampToValueAtTime(.23, ctx.currentTime + .25)
    loop.connect(ambience).connect(bus)
    loop.start()
  }).catch(() => {})

  return {
    footstep(side: 'left' | 'right', strength = 1) {
      if (!active || !steps || ctx.state !== 'running') return false
      const shoe = ctx.createBufferSource()
      const gain = ctx.createGain()
      const pan = ctx.createStereoPanner()
      // The recording contains four quarter-second slices in L/R/L/R order.
      const slot = (side === 'left' ? 0 : 1) + 2 * variation[side]
      variation[side] = 1 - variation[side]
      shoe.buffer = steps
      shoe.playbackRate.value = .96 + .08 * Math.random()
      gain.gain.value = .85 * strength
      pan.pan.value = side === 'left' ? -.18 : .18
      shoe.connect(gain).connect(pan).connect(bus)
      shoe.start(ctx.currentTime, slot * .25, .25)
      return true
    },
    stop() {
      if (!active) return
      active = false
      document.removeEventListener('visibilitychange', syncVisibility)
      loop?.stop()
      bus.disconnect()
    },
  }
}
