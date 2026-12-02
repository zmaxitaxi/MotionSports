import { useEffect, useRef } from 'react'
import type { OverlayJoint } from '../motion/poseTracker'

type WebcamPreviewProps = {
  video: HTMLVideoElement | null
  tracking: 'off' | 'acquiring' | 'ready' | 'lost'
  joints?: OverlayJoint[]
  lastStride?: 'left' | 'right' | null
  tip?: string
  /** Draw two side-by-side guides for same-webcam 2P. */
  dual?: boolean
  poseCount?: number
}

const BONES: Array<[OverlayJoint['name'], OverlayJoint['name']]> = [
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightWrist'],
  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'],
  ['leftKnee', 'leftAnkle'],
  ['rightHip', 'rightKnee'],
  ['rightKnee', 'rightAnkle'],
]

const PLAYER_COLOR = ['rgba(78, 161, 255, 0.95)', 'rgba(255, 138, 61, 0.95)']

export function WebcamPreview({
  video,
  tracking,
  joints = [],
  lastStride = null,
  tip = 'Move in frame',
  dual = false,
  poseCount = 0,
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

      if (tracking === 'acquiring' || tracking === 'ready') {
        ctx.save()
        ctx.lineWidth = 4
        ctx.setLineDash([10, 8])
        if (dual) {
          ctx.strokeStyle = 'rgba(78, 161, 255, 0.55)'
          ctx.beginPath()
          ctx.ellipse(
            width * 0.28,
            height * 0.52,
            width * 0.14,
            height * 0.32,
            0,
            0,
            Math.PI * 2,
          )
          ctx.stroke()
          ctx.strokeStyle = 'rgba(255, 138, 61, 0.55)'
          ctx.beginPath()
          ctx.ellipse(
            width * 0.72,
            height * 0.52,
            width * 0.14,
            height * 0.32,
            0,
            0,
            Math.PI * 2,
          )
          ctx.stroke()
          ctx.setLineDash([])
          ctx.font = 'bold 18px Fredoka, sans-serif'
          ctx.fillStyle = '#4ea1ff'
          ctx.fillText('P1', width * 0.28 - 12, height * 0.18)
          ctx.fillStyle = '#ff8a3d'
          ctx.fillText('P2', width * 0.72 - 12, height * 0.18)
        } else {
          ctx.strokeStyle =
            tracking === 'ready'
              ? 'rgba(126, 217, 87, 0.55)'
              : 'rgba(255, 216, 77, 0.55)'
          ctx.beginPath()
          ctx.ellipse(
            width * 0.5,
            height * 0.52,
            width * 0.18,
            height * 0.34,
            0,
            0,
            Math.PI * 2,
          )
          ctx.stroke()
        }
        ctx.setLineDash([])
        ctx.restore()
      }

      const groups = new Map<number, OverlayJoint[]>()
      for (const joint of jointsRef.current) {
        const player = joint.player ?? 0
        const list = groups.get(player) ?? []
        list.push(joint)
        groups.set(player, list)
      }

      ctx.lineWidth = 5
      ctx.lineCap = 'round'
      for (const [player, list] of groups) {
        const byName = new Map(list.map((joint) => [joint.name, joint]))
        const color = PLAYER_COLOR[player] ?? PLAYER_COLOR[0]!
        for (const [a, b] of BONES) {
          const from = byName.get(a)
          const to = byName.get(b)
          if (!from || !to || from.confidence < 0.25 || to.confidence < 0.25) {
            continue
          }
          ctx.strokeStyle = color
          ctx.beginPath()
          ctx.moveTo(from.x * width, from.y * height)
          ctx.lineTo(to.x * width, to.y * height)
          ctx.stroke()
        }
        for (const joint of list) {
          if (joint.confidence < 0.25) continue
          const isDriveJoint =
            joint.name === 'leftWrist' ||
            joint.name === 'rightWrist' ||
            joint.name === 'leftAnkle' ||
            joint.name === 'rightAnkle' ||
            joint.name === 'leftKnee' ||
            joint.name === 'rightKnee'
          const active =
            player === 0 &&
            (((joint.name === 'leftWrist' ||
              joint.name === 'leftAnkle' ||
              joint.name === 'leftKnee') &&
              strideRef.current === 'left') ||
              ((joint.name === 'rightWrist' ||
                joint.name === 'rightAnkle' ||
                joint.name === 'rightKnee') &&
                strideRef.current === 'right'))
          ctx.fillStyle = active
            ? '#ffd84d'
            : isDriveJoint
              ? '#7ed957'
              : '#ffffff'
          ctx.beginPath()
          ctx.arc(
            joint.x * width,
            joint.y * height,
            isDriveJoint ? 9 : 6,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        }
      }

      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      alive = false
      cancelAnimationFrame(frame)
    }
  }, [video, tracking, dual])

  const label =
    tracking === 'ready'
      ? dual
        ? `Tracking · ${poseCount}/2`
        : 'Tracking'
      : tracking === 'lost'
        ? 'Step into frame'
        : tracking === 'acquiring'
          ? dual
            ? 'Both stand in guides'
            : 'Center yourself'
          : 'Camera off'

  return (
    <div className={`wii-cam wii-cam--${tracking}`}>
      <canvas ref={canvasRef} />
      <span className="wii-cam-label">{label}</span>
      {tracking !== 'off' && <span className="wii-cam-tip">{tip}</span>}
    </div>
  )
}
