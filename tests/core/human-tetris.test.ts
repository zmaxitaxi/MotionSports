import { describe, expect, it } from 'vitest'
import type { CameraFrame } from '../../src/core/motion/camera'
import { fitPoseGuide } from '../../src/core/sports/human-tetris/guide'
import { BODY_POINTS, POSE_CARDS, POSE_TILE_SIZE, type BodyPoint, type BodyPose } from '../../src/core/sports/human-tetris/poses'
import { createPoseGame, matchPose } from '../../src/core/sports/human-tetris/round'

type Missing = BodyPoint | readonly BodyPoint[]

function cameraFrame(tMs: number, target: BodyPose = POSE_CARDS[0].target, missing?: Missing, coverage = 0.7): CameraFrame {
  const points = Object.values(target)
  const minX = Math.min(...points.map(p => p.x)), maxX = Math.max(...points.map(p => p.x))
  const minY = Math.min(...points.map(p => p.y)), maxY = Math.max(...points.map(p => p.y))
  const scale = coverage / Math.max(maxX - minX, maxY - minY)
  const joints: CameraFrame['sample']['joints'] = {}
  for (const key of BODY_POINTS) {
    if (key === missing || (Array.isArray(missing) && missing.includes(key))) continue
    const point = target[key]
    joints[key] = {
      position: { x: (point.x - (minX + maxX) / 2) * scale, y: (point.y - (minY + maxY) / 2) * scale },
      confidence: 0.99,
    }
  }
  return { aspect: 4 / 3, inferenceMs: 0, sample: { tMs, joints } }
}

function runFrames(game: ReturnType<typeof createPoseGame>, from: number, to: number, missing?: Missing, target?: BodyPose) {
  for (let tMs = from; tMs <= to; tMs += 50) game.update(tMs, cameraFrame(tMs, target, missing))
}

describe('Human Tetris camera outline', () => {
  it.each(POSE_CARDS)('lines up $name with the matching camera landmarks', card => {
    const game = createPoseGame()
    const frame = cameraFrame(0, card.target)
    game.update(0, frame)
    const fit = fitPoseGuide(card, game.snapshot().guideBody!, frame.aspect)
    const xOffset = card.tile % 2 * POSE_TILE_SIZE
    const yOffset = Math.floor(card.tile / 2) * POSE_TILE_SIZE
    for (const key of BODY_POINTS) {
      const target = card.target[key]
      const joint = frame.sample.joints[key]!.position
      expect(fit.left + (target.x - xOffset) * fit.width / POSE_TILE_SIZE).toBeCloseTo(50 + 100 * joint.x / frame.aspect)
      expect(fit.top + (-target.y - yOffset) * fit.width * frame.aspect / POSE_TILE_SIZE).toBeCloseTo(50 - 100 * joint.y)
    }
  })

  it('grows the outline as the player gets closer even while an ankle is out of frame', () => {
    const game = createPoseGame()
    const card = POSE_CARDS[0]
    const far = cameraFrame(0, card.target, 'rightAnkle', 0.45)
    game.update(0, far)
    const before = fitPoseGuide(card, game.snapshot().guideBody!, far.aspect)

    for (let tMs = 50; tMs <= 1000; tMs += 50) game.update(tMs, cameraFrame(tMs, card.target, 'rightAnkle', 0.73))
    expect(game.snapshot().visible).toBe(false)
    const after = fitPoseGuide(card, game.snapshot().guideBody!, far.aspect)
    expect(after.width / before.width).toBeCloseTo(0.73 / 0.45, 2)
  })

  it('keeps an oversized guide inside a portrait camera frame', () => {
    const card = POSE_CARDS[2]
    const aspect = 0.75
    const fit = fitPoseGuide(card, { hips: { x: 0.31, y: 0.15 }, torso: 0.55, ankleY: -0.48 }, aspect)
    const [left, top, right, bottom] = card.bounds
    expect(fit.left + left * fit.width / POSE_TILE_SIZE).toBeGreaterThan(0)
    expect(fit.left + right * fit.width / POSE_TILE_SIZE).toBeLessThan(100)
    expect(fit.top + top * fit.width * aspect / POSE_TILE_SIZE).toBeGreaterThan(0)
    expect(fit.top + bottom * fit.width * aspect / POSE_TILE_SIZE).toBeLessThan(100)
  })
})

describe('Human Tetris full-body scoring', () => {
  it.each(POSE_CARDS)('scores $name independent of the camera scale and position', ({ target }) => {
    const pose = Object.fromEntries(Object.entries(target).map(([key, point]) => [key, {
      x: point.x * 0.001 + 0.37, y: point.y * 0.001 - 0.18,
    }])) as BodyPose
    expect(matchPose(pose, target)).toEqual({ arms: 100, legs: 100, body: 100 })
  })

  it('penalizes the wrong leg pose even with perfectly matching arms', () => {
    const target = POSE_CARDS[0].target
    const pose = {
      ...target,
      leftKnee: { x: target.leftHip.x, y: target.leftHip.y - 105 },
      rightKnee: { x: target.rightHip.x, y: target.rightHip.y - 105 },
      leftAnkle: { x: target.leftHip.x, y: target.leftHip.y - 209 },
      rightAnkle: { x: target.rightHip.x, y: target.rightHip.y - 209 },
    }
    const score = matchPose(pose, target)
    expect(score.arms).toBe(100)
    expect(score.legs).toBeLessThan(75)
    const game = createPoseGame()
    game.start(0)
    runFrames(game, 0, 6400, undefined, pose)
    expect(game.snapshot().results[0].total).toBeLessThan(90)
  })

  it('makes the side of a raised arm and knee part of the score', () => {
    const target = POSE_CARDS[1].target
    const mirrored = Object.fromEntries(BODY_POINTS.map(key => {
      const other = key.replace(/^left|^right/, side => side === 'left' ? 'right' : 'left') as BodyPoint
      return [key, { x: -target[other].x, y: target[other].y }]
    })) as BodyPose
    const score = matchPose(mirrored, target)
    expect(score.arms).toBeLessThan(85)
    expect(score.legs).toBeLessThan(85)
  })

  it('gives full credit for a close match with a small tilt', () => {
    const target = POSE_CARDS[0].target
    const angle = Math.PI / 12
    const pose = Object.fromEntries(Object.entries(target).map(([key, { x, y }]) => [key, {
      x: x * Math.cos(angle) - y * Math.sin(angle), y: y * Math.cos(angle) + x * Math.sin(angle),
    }])) as BodyPose
    expect(matchPose(pose, target)).toEqual({ arms: 100, legs: 100, body: 100 })
  })
})

describe('Human Tetris scan', () => {
  it.each(['nose', 'leftWrist', 'rightHip', 'leftKnee', 'rightAnkle'] as const)('scores a reliable pose when %s is missing', missing => {
    const game = createPoseGame()
    game.start(0)
    runFrames(game, 0, 5500, missing)
    expect(game.snapshot()).toMatchObject({ phase: 'scanning', visible: false, results: [] })
    runFrames(game, 5550, 5900, missing)
    expect(game.snapshot()).toMatchObject({ phase: 'feedback', results: [{ total: 100 }] })
  })

  it('can score a cropped upper body with a lower ceiling', () => {
    const game = createPoseGame()
    game.start(0)
    runFrames(game, 0, 5900, ['leftKnee', 'rightKnee', 'leftAnkle', 'rightAnkle'])
    expect(game.snapshot()).toMatchObject({
      phase: 'feedback', visible: false, results: [{ total: 78, scores: { arms: 100, legs: null, body: 100 } }],
    })
  })

  it('can use on-edge landmarks with moderate confidence', () => {
    const game = createPoseGame()
    game.start(0)
    for (let t = 5000; t <= 5900; t += 50) {
      const frame = cameraFrame(t)
      for (const joint of Object.values(frame.sample.joints)) {
        joint.confidence = 0.4
        joint.position.y -= 0.15
      }
      game.update(t, frame)
    }
    expect(game.snapshot()).toMatchObject({ phase: 'feedback', results: [{ total: 100 }] })
  })

  it('cannot use repeated or older frames to finish', () => {
    const game = createPoseGame()
    game.start(0)
    const clipped = cameraFrame(5000)
    clipped.sample.joints.rightAnkle!.position.y = -0.52
    game.update(5000, clipped)
    expect(game.snapshot()).toMatchObject({ phase: 'scanning', visible: false, results: [] })

    for (let tMs = 5050; tMs <= 6800; tMs += 50) game.update(tMs, clipped)
    game.update(6850, cameraFrame(4999))
    expect(game.snapshot()).toMatchObject({ phase: 'scanning', visible: false, results: [] })
    game.update(7200, clipped)
    expect(game.snapshot()).toMatchObject({ phase: 'feedback', results: [{ total: 0, scores: null }] })
  })

  it('allows five seconds for each pose and advances automatically after a scan', () => {
    const game = createPoseGame()
    game.start(0)
    expect(game.snapshot()).toMatchObject({ phase: 'countdown', index: 0, secondsLeft: 5 })
    runFrames(game, 0, 4950)
    game.update(4999, cameraFrame(4999))
    expect(game.snapshot()).toMatchObject({ phase: 'countdown', secondsLeft: 1, results: [] })
    game.update(5000, cameraFrame(5000, undefined, ['leftHip', 'rightHip']))
    expect(game.snapshot()).toMatchObject({ phase: 'framing', secondsLeft: 0, results: [] })
    runFrames(game, 5050, 5150)
    expect(game.snapshot().phase).toBe('scanning')
    runFrames(game, 5200, 5650, ['leftHip', 'rightHip'])
    expect(game.snapshot()).toMatchObject({ phase: 'scanning', visible: false, results: [] })
    runFrames(game, 5700, 5950)
    expect(game.snapshot()).toMatchObject({
      phase: 'feedback', average: 100, results: [{ total: 100, scores: { arms: 100, legs: 100, body: 100 } }],
    })
    game.update(7549, null)
    expect(game.snapshot().phase).toBe('feedback')
    game.update(7550, null)
    expect(game.snapshot()).toMatchObject({ phase: 'countdown', index: 1, card: POSE_CARDS[1], secondsLeft: 5 })
    runFrames(game, 7600, 12500, undefined, POSE_CARDS[1].target)
    expect(game.snapshot()).toMatchObject({ phase: 'countdown', secondsLeft: 1, results: [{ total: 100 }] })
    runFrames(game, 12550, 13450, undefined, POSE_CARDS[1].target)
    expect(game.snapshot()).toMatchObject({ phase: 'feedback', results: [{ total: 100 }, { total: 100 }] })
  })

  it('averages every pose score including a miss and resets the results on replay', () => {
    const game = createPoseGame()
    game.start(0)
    // Match the first card again during the second round so its score differs.
    runFrames(game, 0, 13400)
    const secondScore = game.snapshot().results[1].total
    expect(secondScore).toBeGreaterThan(0)
    expect(secondScore).toBeLessThan(100)
    expect(game.snapshot().average).toBe(Math.round((100 + secondScore) / 2))

    runFrames(game, 13450, 22200, ['leftHip', 'rightHip'], POSE_CARDS[2].target)
    expect(game.snapshot()).toMatchObject({ phase: 'feedback', index: 2 })
    expect(game.snapshot().results[2]).toMatchObject({ total: 0, scores: null })
    runFrames(game, 22250, 29700, undefined, POSE_CARDS[3].target)
    expect(game.snapshot()).toMatchObject({ phase: 'finished', average: Math.round((200 + secondScore) / 4) })
    expect(game.snapshot().results.map(result => result.card)).toEqual(POSE_CARDS)

    game.update(45000, null)
    expect(game.snapshot().phase).toBe('finished')
    game.start(46000)
    expect(game.snapshot()).toMatchObject({ phase: 'countdown', index: 0, secondsLeft: 5, average: null, results: [] })
  })
})
