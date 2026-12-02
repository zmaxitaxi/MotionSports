import { useEffect, useRef } from 'react'
import type { OverlayJoint } from '../../motion/poseTracker'

type WebcamPreviewProps = {
  video: HTMLVideoElement | null
  tracking: 'off' | 'acquiring' | 'ready' | 'lost'
  joints?: OverlayJoint[]
  lastStride?: 'left' | 'right' | null
}

const BONES: Array<[OverlayJoint['name'], OverlayJoint['name']]> = [
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightWrist'],
]

export function WebcamPreview({
  video,
  tracking,
  joints = [],
  lastStride = null,
}: WebcamPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const jointsRef = useRef(joints)
  const strideRef = useRef(lastStride)
  jointsRef.current = joints
  strideRef.current = lastStride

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

      ctx.clearRect(0, 0, width, height)
      ctx.save()
      ctx.translate(width, 0)
      ctx.scale(-1, 1)
      if (video.readyState >= 2) ctx.drawImage(video, 0, 0, width, height)
      ctx.restore()

      // Guide silhouette while acquiring.
      if (tracking === 'acquiring' || tracking === 'ready') {
        ctx.save()
        ctx.strokeStyle =
          tracking === 'ready'
            ? 'rgba(126, 217, 87, 0.55)'
            : 'rgba(255, 216, 77, 0.55)'
        ctx.lineWidth = 4
        ctx.setLineDash([10, 8])
        ctx.beginPath()
        ctx.ellipse(width * 0.5, height * 0.52, width * 0.18, height * 0.34, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
        ctx.restore()
      }

      const byName = new Map(
        jointsRef.current.map((joint) => [joint.name, joint]),
      )

      ctx.lineWidth = 5
      ctx.lineCap = 'round'
      for (const [a, b] of BONES) {
        const from = byName.get(a)
        const to = byName.get(b)
        if (!from || !to || from.confidence < 0.25 || to.confidence < 0.25) {
          continue
        }
        ctx.strokeStyle = 'rgba(78, 161, 255, 0.9)'
        ctx.beginPath()
        ctx.moveTo(from.x * width, from.y * height)
        ctx.lineTo(to.x * width, to.y * height)
        ctx.stroke()
      }

      for (const joint of jointsRef.current) {
        if (joint.confidence < 0.25) continue
        const isWrist =
          joint.name === 'leftWrist' || joint.name === 'rightWrist'
        const active =
          (joint.name === 'leftWrist' && strideRef.current === 'left') ||
          (joint.name === 'rightWrist' && strideRef.current === 'right')
        ctx.fillStyle = active
          ? '#ff8a3d'
          : isWrist
            ? '#7ed957'
            : '#ffffff'
        ctx.beginPath()
        ctx.arc(
          joint.x * width,
          joint.y * height,
          isWrist ? 10 : 6,
          0,
          Math.PI * 2,
        )
        ctx.fill()
        if (isWrist) {
          ctx.fillStyle = '#1d3557'
          ctx.font = 'bold 18px Nunito, sans-serif'
          ctx.fillText(
            joint.name === 'leftWrist' ? 'L' : 'R',
            joint.x * width + 12,
            joint.y * height - 8,
          )
        }
      }

      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [video, tracking])

  const label =
    tracking === 'ready'
      ? 'Ready — pump arms'
      : tracking === 'lost'
        ? 'Step into frame'
        : tracking === 'acquiring'
          ? 'Center yourself'
          : 'Camera off'

  return (
    <div className={`wii-cam wii-cam--${tracking}`}>
      <canvas ref={canvasRef} />
      <span className="wii-cam-label">{label}</span>
      {tracking !== 'off' && (
        <span className="wii-cam-tip">Alternate arm pumps</span>
      )}
    </div>
  )
}
