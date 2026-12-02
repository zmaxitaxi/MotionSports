import { useEffect, useRef } from 'react'
import type { CameraFrame } from '../motion/camera'
import type { GripSample } from '../motion/hand'
import { JOINTS } from '../motion/types'
import type { Joint } from '../motion/types'

type Props = {
  video?: HTMLVideoElement
  readPose: () => CameraFrame | null
  readHand?: () => GripSample | null
  showLegs?: boolean
  blurBackdrop?: boolean
  className?: string
}

const upperBodyEdges: [Joint, Joint][] = [
  ['leftShoulder', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'], ['leftElbow', 'leftWrist'],
  ['rightShoulder', 'rightElbow'], ['rightElbow', 'rightWrist'],
  ['leftShoulder', 'leftHip'], ['rightShoulder', 'rightHip'], ['leftHip', 'rightHip'],
]
const fullBodyEdges: [Joint, Joint][] = [
  ...upperBodyEdges, ['leftHip', 'leftKnee'], ['leftKnee', 'leftAnkle'],
  ['rightHip', 'rightKnee'], ['rightKnee', 'rightAnkle'],
]
const upperBodyJoints = JOINTS.filter(joint => !joint.endsWith('Knee') && !joint.endsWith('Ankle'))
const fingers = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20]]

export default function CameraPreview({ video, readPose, readHand, showLegs = false, blurBackdrop = false, className = '' }: Props) {
  const preview = useRef<HTMLVideoElement>(null)
  const backdrop = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!video?.srcObject) return
    const nodes = [backdrop.current, preview.current].filter(node => node !== null)
    for (const node of nodes) node.srcObject = video.srcObject
    const resume = () => {
      if (document.hidden) return
      for (const node of nodes) {
        if (node.paused) void node.play().catch(() => {})
      }
    }
    resume()
    const timer = window.setInterval(resume, 900)
    return () => {
      window.clearInterval(timer)
      for (const node of nodes) {
        node.pause()
        node.srcObject = null
      }
    }
  }, [video, blurBackdrop])

  useEffect(() => {
    const node = canvas.current
    const context = node?.getContext('2d')
    if (!node || !context || !video) return
    let handle = 0
    function draw() {
      if (!node || !context) return
      const width = node.clientWidth
      const height = node.clientHeight
      if (node.width !== width || node.height !== height) {
        node.width = width
        node.height = height
      }
      context.clearRect(0, 0, width, height)
      const frame = readPose()
      if (frame && performance.now() - frame.sample.tMs < 180) {
        const drawWidth = Math.min(width, height * frame.aspect)
        const drawHeight = drawWidth / frame.aspect
        const xStart = (width - drawWidth) / 2
        const yStart = (height - drawHeight) / 2
        const position = (joint: Joint) => {
          const point = frame.sample.joints[joint]
          if (!point || point.confidence < 0.35) return null
          return [xStart + (0.5 + point.position.x / frame.aspect) * drawWidth, yStart + (0.5 - point.position.y) * drawHeight]
        }
        context.strokeStyle = '#b6fb91'
        context.fillStyle = '#f4ffe6'
        context.lineWidth = 2
        for (const [a, b] of showLegs ? fullBodyEdges : upperBodyEdges) {
          const left = position(a)
          const right = position(b)
          if (!left || !right) continue
          context.beginPath()
          context.moveTo(left[0], left[1])
          context.lineTo(right[0], right[1])
          context.stroke()
        }
        for (const joint of showLegs ? JOINTS : upperBodyJoints) {
          const p = position(joint)
          if (!p) continue
          context.beginPath()
          context.arc(p[0], p[1], 2.6, 0, Math.PI * 2)
          context.fill()
        }
        const hand = readHand?.()
        if (hand && hand.points.length === 21 && performance.now() - hand.tMs < 375) {
          context.strokeStyle = '#bcefff'
          context.fillStyle = '#e6fcff'
          context.lineWidth = 1.5
          for (const finger of fingers) {
            context.beginPath()
            finger.forEach((index, i) => {
              const point = hand.points[index]
              const x = xStart + point.x * drawWidth
              const y = yStart + point.y * drawHeight
              if (i) context.lineTo(x, y)
              else context.moveTo(x, y)
            })
            context.stroke()
          }
          for (const point of hand.points) {
            context.beginPath()
            context.arc(xStart + point.x * drawWidth, yStart + point.y * drawHeight, 1.8, 0, Math.PI * 2)
            context.fill()
          }
        }
      }
      handle = requestAnimationFrame(draw)
    }
    handle = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(handle)
  }, [readPose, readHand, showLegs, video])

  return <div className={('camera-preview ' + className).trim()} aria-label="Mirrored webcam preview">
    <div className="camera-feed">{video && <>
      {blurBackdrop && <video className="camera-backdrop" ref={backdrop} playsInline muted autoPlay aria-hidden="true" />}
      <video ref={preview} playsInline muted autoPlay aria-hidden="true" />
    </>}</div>
    {video && <canvas className="camera-skeleton" ref={canvas} aria-hidden="true" />}
  </div>
}
