import { useEffect, useRef } from 'react'

type WebcamPreviewProps = {
  video: HTMLVideoElement | null
  tracking: 'off' | 'acquiring' | 'ready' | 'lost'
}

export function WebcamPreview({ video, tracking }: WebcamPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !video) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let frame = 0
    let alive = true
    const draw = () => {
      if (!alive) return
      const width = video.videoWidth || 640
      const height = video.videoHeight || 480
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      ctx.save()
      ctx.clearRect(0, 0, width, height)
      ctx.translate(width, 0)
      ctx.scale(-1, 1)
      if (video.readyState >= 2) ctx.drawImage(video, 0, 0, width, height)
      ctx.restore()
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [video])

  const label =
    tracking === 'ready'
      ? 'Tracking'
      : tracking === 'lost'
        ? 'Lost'
        : tracking === 'acquiring'
          ? 'Finding you…'
          : 'Camera off'

  return (
    <div className={`wii-cam wii-cam--${tracking}`}>
      <canvas ref={canvasRef} />
      <span className="wii-cam-label">{label}</span>
    </div>
  )
}
