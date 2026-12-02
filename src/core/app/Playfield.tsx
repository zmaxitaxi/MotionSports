import { AthleteModel, athleteSkin } from '../visuals/AthleteModel'
import type { AvatarVariant } from '../visuals/Console'
import { ArcheryDecor, BowlingDecor } from '../visuals/SportDecor'
import { SportCamera } from '../visuals/SportCamera'
import { Canvas, useFrame } from '@react-three/fiber'
import { Component, useEffect, useMemo, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { CatmullRomCurve3, Shape, Vector2, Vector3 } from 'three'
import type { Group, Mesh } from 'three'
import { ARROW_ORIGIN, arrowFlight, TARGET } from '../sports/archery/physics'
import type { Flight } from '../sports/archery/physics'
import { BALL_RADIUS, BALL_START_Z as ballStart, bowlingPathX, bowlingVelocity, GUTTER_CENTER_X, LANE_HALF_WIDTH, RACK, RACK_Z } from '../sports/bowling/physics'
import { BOWLER_Z, bowlerX, drawFocus, sightRadius } from '../visuals/MotionPresentation'
import type { GestureUpdate } from '../motion/gestures'
import type { Launch, Side, Sport } from '../motion/types'
import type { Round, RoundSnapshot } from './round'
import { ScoreOverlay } from '../visuals/ScoreOverlay'

type Props = {
  sport: Sport
  round: Round
  avatar?: AvatarVariant
  snapshot?: RoundSnapshot
  display: RefObject<GestureUpdate>
  dominantHand: Side
}
const hookDots = 18
const rings = ['#efeee2', '#efeee2', '#25262f', '#25262f', '#0d82bb', '#1899ca', '#e54a43', '#ed544a', '#f4c42a', '#ffd655']
const pinProfile = [[0, -0.172], [0.055, -0.172], [0.066, -0.14], [0.07, -0.08], [0.057, -0.02],
  [0.04, 0.026], [0.032, 0.073], [0.037, 0.111], [0.04, 0.133], [0.026, 0.164], [0, 0.174]].map(([x, y]) => new Vector2(x, y))

// Stop the preview where the heading meets the gutter, or just before the rack.
function aimEndpoint(input: Extract<Launch, { sport: 'bowling' }>) {
  const velocity = bowlingVelocity(input)
  const slope = velocity.x / -velocity.z
  let distance = ballStart - (RACK_Z + .15)
  if (slope !== 0) {
    const edge = Math.sign(slope) * LANE_HALF_WIDTH
    distance = Math.min(distance, (edge - input.laneX) / slope)
  }
  return { x: input.laneX + slope * distance, z: ballStart - distance }
}

function hookPath(input: Extract<Launch, { sport: 'bowling' }>) {
  const points: Array<{ x: number; z: number }> = [{ x: input.laneX, z: ballStart }]
  const length = ballStart - (RACK_Z + .32)
  const edge = LANE_HALF_WIDTH - .025
  for (let i = 1; i < hookDots; i++) {
    const travel = length * i / (hookDots - 1)
    const x = bowlingPathX(input, travel)
    const z = ballStart - travel
    if (Math.abs(x) > edge) {
      const last = points[points.length - 1]
      const boundary = Math.sign(x) * edge
      points.push({ x: boundary, z: last.z + (z - last.z) * (boundary - last.x) / (x - last.x) })
      break
    }
    points.push({ x, z })
  }
  return points
}

const aimOutline = '#123b59'
const aimFill = '#40deff'

function aimShape(shaft: number, head: number, shoulder: number, tip: number) {
  const shape = new Shape()
  shape.moveTo(-shaft, 0)
  shape.lineTo(shaft, 0)
  shape.lineTo(shaft, shoulder)
  shape.lineTo(head, shoulder)
  shape.lineTo(0, tip)
  shape.lineTo(-head, shoulder)
  shape.lineTo(-shaft, shoulder)
  shape.closePath()
  return shape
}

const outerArrow = aimShape(.047, .13, .88, 1)
const innerArrow = aimShape(.028, .085, .90, .976)
const flatAimLayers = [
  { points: outerArrow.getPoints(), color: aimOutline },
  { points: innerArrow.getPoints(), color: aimFill },
]

function BowlingScene({ round, display, avatar='mint', dominantHand }: Props) {
  const ball = useRef<Group>(null)
  const guide = useRef<Group>(null)
  const curve = useRef<Group>(null)
  const shadow = useRef<Mesh>(null)
  const athlete = useRef<Group>(null)
  const bowlingArm = useRef<Group>(null)
  const heldBall = useRef<Group>(null)
  const sinceRelease = useRef(0)
  const pinMeshes = useRef<(Group | null)[]>([])
  const world = round.bowling!
  useFrame((_, dt) => {
    for (const mesh of pinMeshes.current) if (mesh) mesh.visible = false
    for (const pin of world.pins) {
      const mesh = pinMeshes.current[pin.index]
      if (!mesh) continue
      const p = pin.body.translation()
      const q = pin.body.rotation()
      mesh.visible = p.y > -0.9 && p.z > -13
      mesh.position.set(p.x, p.y, p.z)
      mesh.quaternion.set(q.x, q.y, q.z, q.w)
    }
    const phase = round.phase()
    const ready = phase === 'ready'
    const recapping = round.frameRecapElapsed() !== null
    const preview = display.current.preview
    if (athlete.current) {
      sinceRelease.current = ready ? 0 : sinceRelease.current + dt
      athlete.current.visible = ready || recapping || (phase === 'flight' && sinceRelease.current < .19)
      if (heldBall.current) heldBall.current.visible = ready
      if (bowlingArm.current) {
        const windup = display.current.armed ? preview?.power ?? 0 : 0
        const angle = display.current.presentation || recapping ? 0 : ready ? windup * 2.05 : -.67
        bowlingArm.current.rotation.x += (angle - bowlingArm.current.rotation.x) * (1-Math.exp(-dt*14))
      }
      const laneX = ready ? (preview?.sport === 'bowling' ? preview.laneX : 0) : round.bowlingLane()
      athlete.current.position.x = bowlerX(laneX, dominantHand)
    }
    if (ball.current) {
      const p = world.ball.translation()
      const q = world.ball.rotation()
      ball.current.visible = !ready && p.y > -1 && p.z > -12.25
      ball.current.position.set(ready && preview?.sport === 'bowling' ? preview.laneX : p.x, p.y, p.z)
      ball.current.quaternion.set(q.x, q.y, q.z, q.w)
      if (shadow.current) {
        const channel = Math.abs(p.x) > LANE_HALF_WIDTH
        shadow.current.visible = ball.current.visible && p.y > -.08 && p.z > -11.57
        shadow.current.scale.set(channel ? .077 : .129,.085,1)
        shadow.current.position.set(ball.current.position.x + (channel ? 0 : .02),channel ? -.082 : .008,p.z + .012)
      }
    }
    const bowlingPreview = ready && preview?.sport === 'bowling' ? preview : null
    const curving = !!bowlingPreview?.spin
    if (guide.current) {
      guide.current.visible = !!bowlingPreview && !curving
      if (bowlingPreview && !curving) {
        const preview = bowlingPreview
        const end = aimEndpoint(preview)
        const dx = end.x - preview.laneX
        const depth = ballStart - end.z
        guide.current.position.set(preview.laneX, .017, ballStart)
        guide.current.rotation.y = -Math.atan2(dx, depth)
        guide.current.scale.z = Math.hypot(dx, depth)
      }
    }
    if (curve.current) {
      curve.current.visible = curving
      if (bowlingPreview && curving) {
        const points = hookPath(bowlingPreview)
        curve.current.children.forEach((dot, i) => {
          const point = points[i]
          dot.visible = !!point
          if (point) dot.position.set(point.x, .018, point.z)
        })
      }
    }
  })
  return <>
    <color attach="background" args={['#dee4d9']} />
    <fog attach="fog" args={['#e5d6b7', 16, 42]} />
    <ambientLight intensity={.65} />
    <hemisphereLight args={['#fff5dc', '#aebfc3', 1.70]} />
    <directionalLight position={[-1.6, 4, -4.5]} color="#fff0d8" intensity={1.85} />
    <pointLight position={[0, 1.17, -8.2]} color="#daf6ff" intensity={5} distance={6} />
    <BowlingDecor />
    <group ref={athlete} position={[bowlerX(0, dominantHand),-.008,BOWLER_Z]} rotation={[0,Math.PI,0]} scale={[dominantHand==='left'?1:-1,1,1]}>
      {[-1,1].map(side=><mesh key={side} position={[side*.095,.016,side*.052+.04]} rotation={[-Math.PI/2,0,0]} scale={[.115,.158,1]}>
        <circleGeometry args={[1,24]}/><meshBasicMaterial color="#694f3c" transparent opacity={.28} depthWrite={false}/>
      </mesh>)}
      <AthleteModel variant={avatar} pose="bowling" phase={.61} bowlingArm={bowlingArm} heldBall={heldBall} tracking={{display,hand:dominantHand,sport:'bowling'}}/>
    </group>
    {RACK.map((point, index) => <group key={index} position={[point.x, point.y, point.z]} ref={mesh => { pinMeshes.current[index] = mesh }}>
      <mesh><latheGeometry args={[pinProfile, 12]} /><meshStandardMaterial color="#fff5e8" roughness={0.44} /></mesh>
      {[0.057, 0.083].map(y => <mesh key={y} position={[0, y, 0]}>
        <cylinderGeometry args={[0.034, 0.036, 0.013, 12]} />
        <meshStandardMaterial color="#ed446f" roughness={0.49} />
      </mesh>)}
    </group>)}
    <mesh ref={shadow} rotation={[-Math.PI/2,0,0]} scale={[.129,.085,1]}>
      <circleGeometry args={[1,24]}/><meshBasicMaterial color="#6c5039" transparent opacity={.33} depthWrite={false}/>
    </mesh>
    <group ref={ball} position={[0, BALL_RADIUS, ballStart]}>
      <mesh><sphereGeometry args={[BALL_RADIUS, 26, 18]} /><meshStandardMaterial color="#902de6" roughness={0.24} metalness={0.17} /></mesh>
      <mesh rotation={[0.9, 0.25, -0.6]}><torusGeometry args={[BALL_RADIUS * 0.98, 0.003, 5, 32]} /><meshBasicMaterial color="#c774ff" /></mesh>
      {[[-0.026, 0.101, 0.021], [0.027, 0.102, 0.018], [0, 0.093, -0.055]].map(([x, y, z], i) => <mesh key={i} position={[x, y, z]}>
        <sphereGeometry args={[0.014, 8, 6]} /><meshStandardMaterial color="#301249" />
      </mesh>)}
    </group>
    <group name="Bowling aim" ref={guide} visible={false}>
      <mesh rotation={[-Math.PI/2,0,0]}><shapeGeometry args={[outerArrow]}/><meshBasicMaterial color={aimOutline} toneMapped={false}/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,.003,0]}><shapeGeometry args={[innerArrow]}/><meshBasicMaterial color={aimFill} toneMapped={false}/></mesh>
    </group>
    <group name="Bowling hook preview" ref={curve} visible={false}>
      {Array.from({ length: hookDots }, (_, i) => <group key={i}>
        <mesh rotation={[-Math.PI/2,0,0]}><circleGeometry args={[.051,12]}/><meshBasicMaterial color={aimOutline} toneMapped={false}/></mesh>
        <mesh rotation={[-Math.PI/2,0,0]} position={[0,.003,0]}><circleGeometry args={[.035,12]}/><meshBasicMaterial color={aimFill} toneMapped={false}/></mesh>
      </group>)}
    </group>
  </>
}

function Target() {
  return <>
    {[-1.12, 1.12].map(x => <mesh key={x} position={[x, 0.7, -11.12]} rotation={[0.18, 0, x * -0.23]}>
      <boxGeometry args={[0.115, 1.71, 0.13]} /><meshStandardMaterial color="#69523c" />
    </mesh>)}
    <mesh position={[TARGET.x, TARGET.y, TARGET.z - 0.055]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[1.36, 1.36, 0.106, 64]} /><meshStandardMaterial color="#49392d" />
    </mesh>
    {rings.map((color, i) => {
      const radius = TARGET.radius * (1 - i / 10)
      return <group key={i} position={[TARGET.x, TARGET.y, TARGET.z + i * 0.001]}>
        <mesh><circleGeometry args={[radius, 72]}/><meshStandardMaterial color={color} roughness={.94}/></mesh>
        <mesh position={[0,0,.0005]}><ringGeometry args={[radius-.007,radius,72]}/><meshBasicMaterial color={i===2||i===3?'#9d9a8c':'#524b42'} transparent opacity={.63}/></mesh>
      </group>
    })}
  </>
}

function Arrow({ meshRef }: { meshRef: (node: Group | null) => void }) {
  return <group ref={meshRef} visible={false}>
    <mesh position={[0, -0.33, 0]}>
      <cylinderGeometry args={[0.012, 0.011, 0.63, 8]} /><meshStandardMaterial color="#523828" />
    </mesh>
    <mesh position={[0, -0.032, 0]}>
      <coneGeometry args={[0.029, 0.073, 5]} /><meshStandardMaterial color="#d8e2e4" roughness={0.31} />
    </mesh>
    {[0, 1, 2].map(i => <mesh key={i} position={[0, -0.565, 0]} rotation={[0, i * Math.PI * 2 / 3, 0]}>
      <boxGeometry args={[0.009, 0.11, 0.052]} /><meshStandardMaterial color="#ff7350" />
    </mesh>)}
  </group>
}

function Bow({ display, hand, avatar }: { display: Props['display']; hand: Side; avatar: AvatarVariant }) {
  const string = useRef<Group>(null)
  const nock = useRef<Group>(null)
  const limb = useMemo(() => new CatmullRomCurve3([
    new Vector3(0, -0.55, 0.11), new Vector3(0, -0.35, 0.025), new Vector3(0, 0, -0.034),
    new Vector3(0, 0.36, 0.021), new Vector3(0, 0.57, 0.11),
  ]), [])
  const anchor = useMemo(() => new Vector3(), [])
  const axis = useMemo(() => new Vector3(0, 1, 0), [])
  useFrame(() => {
    const power = display.current.preview?.power ?? 0
    const depth = 0.11 + power * 0.24
    if (nock.current) nock.current.position.z = depth
    string.current?.children.forEach((child, i) => {
      const end = i === 0 ? -0.55 : 0.57
      anchor.set(0, end, 0.11 - depth)
      child.position.set(0, end * 0.5, (0.11 + depth) * 0.5)
      child.scale.y = anchor.length()
      child.quaternion.setFromUnitVectors(axis, anchor.normalize())
    })
  })
  return <group position={[hand === 'right' ? -0.55 : 0.55, 1.37, 0.78]} rotation={[0, 0, hand === 'right' ? -0.14 : 0.14]}>
    <mesh><tubeGeometry args={[limb, 20, 0.036, 7, false]} /><meshStandardMaterial color="#a55b35" /></mesh>
    <mesh position={[0, 0, -0.02]}><cylinderGeometry args={[0.043, 0.045, 0.22, 7]} /><meshStandardMaterial color="#39324d" /></mesh>
    {[-2,-1,0,1,2].map(i=><mesh key={i} position={[0,i*.036,-.021]} rotation={[.06,0,-.08]}>
      <cylinderGeometry args={[.046,.046,.012,9]}/><meshStandardMaterial color="#7c6054"/>
    </mesh>)}
    {[-1,1].map(side=><mesh key={side} position={[0,side*.495,.076]} rotation={[side*.25,0,0]}>
      <cylinderGeometry args={[.039,.038,.07,9]}/><meshStandardMaterial color="#e8cca0"/>
    </mesh>)}
    <mesh position={[hand === 'right' ? -.041 : .041,-.005,.012]} scale={[.085,.087,.085]}>
      <sphereGeometry args={[1,18,14]}/><meshStandardMaterial color={athleteSkin(avatar)}/>
    </mesh>
    <group ref={nock}>
      <mesh position={[0,0,-.36]} rotation={[Math.PI/2,0,0]}>
        <cylinderGeometry args={[.009,.009,.72,8]}/><meshStandardMaterial color="#765639"/>
      </mesh>
      <mesh position={[0,0,-.69]} rotation={[-Math.PI/2,0,0]}>
        <coneGeometry args={[.024,.075,5]}/><meshStandardMaterial color="#d9e5dc"/>
      </mesh>
    </group>
    <group ref={string}>{[0, 1].map(i => <mesh key={i}><cylinderGeometry args={[0.006, 0.006, 1, 4]} /><meshBasicMaterial color="#f6e5a0" /></mesh>)}</group>
  </group>
}

function ArcheryScene({ round, display, dominantHand, avatar='mint' }: Props) {
  const reducedMotion = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), [])
  const archer = useRef<Group>(null)
  const nearBow = useRef<Group>(null)
  const reticle = useRef<Group>(null)
  const arrows = useRef<(Group | null)[]>([])
  const direction = useMemo(() => new Vector3(), [])
  const up = useMemo(() => new Vector3(0, 1, 0), [])

  useFrame(({size}) => {
    const current = round.flight()
    const ready = round.phase() === 'ready'
    const focus = drawFocus(display.current)
    const close = focus > .40 && !reducedMotion.matches
    if (archer.current) {
      archer.current.visible = ready && !close
      const preview = display.current.preview
      if (display.current.presentation?.stage !== 'armed') {
        const aim = preview?.sport === 'archery' ? preview.aim.x : 0
        archer.current.position.x = (dominantHand === 'right' ? -.56 : .56) + aim * .24
      }
    }
    if (nearBow.current) {
      nearBow.current.visible = ready && close
      const narrowOffset = Math.max(0, 1 - size.width / size.height) * .63
      const aim = display.current.preview
      nearBow.current.position.x = (dominantHand === 'right' ? narrowOffset : -narrowOffset) + (aim?.sport === 'archery' ? aim.aim.x * .08 : 0)
      nearBow.current.position.y = aim?.sport === 'archery' ? aim.aim.y * .08 : 0
    }
    const place = (mesh: Group, flight: Flight, elapsed: number) => {
      const p = flight.at(elapsed)
      const v = flight.velocity(elapsed)
      mesh.position.set(p.x, p.y, p.z + 0.009)
      mesh.quaternion.setFromUnitVectors(up, direction.set(v.x, v.y, v.z).normalize())
    }
    for (let i = 0; i < arrows.current.length; i++) {
      const mesh = arrows.current[i]
      if (!mesh) continue
      const landed = round.landed[i]
      mesh.visible = !!(landed?.score || (current && i === round.landed.length))
      if (landed) place(mesh, landed, landed.flightTime)
      else if (current && i === round.landed.length) place(mesh, current.path, current.elapsed)
    }
    const preview = display.current.preview
    if (reticle.current) {
      reticle.current.visible = round.phase() === 'ready' && preview?.sport === 'archery'
      if (preview?.sport === 'archery') {
        const { x, y } = arrowFlight(preview).hit
        reticle.current.position.set(x, y, TARGET.z + 0.026)
        reticle.current.scale.setScalar(sightRadius(focus))
      }
    }
  })
  return <>
    <color attach="background" args={['#a8dbed']} />
    <fog attach="fog" args={['#c0e0e2', 29, 122]} />
    <hemisphereLight args={['#fff7de', '#a2bd84', 1.80]} />
    <directionalLight position={[-4, 8, 5]} color="#fff0ce" intensity={1.65} />
    <ArcheryDecor />
    <Target />
    <group ref={archer} position={[dominantHand==='right'?-.56:.56,-.005,1.0]} rotation={[0,-Math.PI/2,0]} scale={[1,1,dominantHand==='right'?1:-1]}>
      <mesh position={[0,.016,.02]} rotation={[-Math.PI/2,0,0]} scale={[.27,.135,1]}>
        <circleGeometry args={[1,24]}/><meshBasicMaterial color="#587440" transparent opacity={.38} depthWrite={false}/>
      </mesh>
      <AthleteModel variant={avatar} pose="archery" phase={.76} tracking={{display,hand:dominantHand,sport:'archery'}}/>
    </group>
    <group ref={nearBow} visible={false}><Bow display={display} hand={dominantHand} avatar={avatar} /></group>
    {[0, 1, 2].map(i => <Arrow key={i} meshRef={mesh => { arrows.current[i] = mesh }} />)}
    <group ref={reticle} visible={false}>
      <mesh renderOrder={10}><ringGeometry args={[.72,1.08,80]}/><meshBasicMaterial color="#315263" transparent opacity={.74} depthTest={false} depthWrite={false}/></mesh>
      <mesh renderOrder={11}><ringGeometry args={[.79,1.0,80]}/><meshBasicMaterial color="#fff" transparent toneMapped={false} depthTest={false} depthWrite={false}/></mesh>
      <mesh renderOrder={12}><circleGeometry args={[.035,16]}/><meshBasicMaterial color="#fff" transparent toneMapped={false} depthTest={false} depthWrite={false}/></mesh>
    </group>
  </>
}

class FieldBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function FlatField({ sport, round, display }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const node = canvas.current
    const ctx = node?.getContext('2d')
    if (!node || !ctx) return
    let handle = 0
    function draw() {
      if (!node || !ctx) return
      const width = node.clientWidth
      const height = node.clientHeight
      if (node.width !== width || node.height !== height) { node.width = width; node.height = height }
      const cx = width / 2
      const cy = height * 0.49
      ctx.fillStyle = sport === 'bowling' ? '#24213d' : '#36594c'
      ctx.fillRect(0, 0, width, height)
      const preview = display.current.preview
      if (sport === 'bowling' && round.bowling) {
        const unit = Math.min(width * 0.47, height * 0.46)
        for (const side of [-1,1]) {
          const channel = cx + side * unit * GUTTER_CENTER_X
          const half = unit * .119
          const metal = ctx.createLinearGradient(channel-half,0,channel+half,0)
          metal.addColorStop(0,'#abc0be'); metal.addColorStop(.2,'#3c5961')
          metal.addColorStop(.7,'#617b81'); metal.addColorStop(1,'#a5b7b5')
          ctx.fillStyle = metal
          ctx.fillRect(channel-half,height*.12,half*2,height*.83)
        }
        ctx.fillStyle = '#c99a66'
        ctx.fillRect(cx - unit * LANE_HALF_WIDTH, height * 0.19, unit * LANE_HALF_WIDTH * 2, height * 0.76)
        const location = (x: number, z: number) => [cx + x * unit, height * (0.9 + (z - ballStart) / 16)]
        if (round.phase() === 'ready' && preview?.sport === 'bowling' && preview.spin) {
          for (const point of hookPath(preview)) {
            const [x, y] = location(point.x, point.z)
            ctx.fillStyle = aimFill
            ctx.beginPath(); ctx.arc(x, y, unit * .023, 0, Math.PI * 2); ctx.fill()
          }
        } else if (round.phase() === 'ready' && preview?.sport === 'bowling') {
          const end = aimEndpoint(preview)
          const [sx, sy] = location(preview.laneX, ballStart)
          const [ex, ey] = location(end.x, end.z)
          const length = Math.hypot(ex - sx, ey - sy)
          ctx.save()
          ctx.translate(sx, sy)
          ctx.rotate(Math.atan2(ey - sy, ex - sx))
          ctx.scale(length, unit)
          for (const { points, color } of flatAimLayers) {
            ctx.beginPath()
            points.forEach((p,i) => i === 0 ? ctx.moveTo(p.y,p.x) : ctx.lineTo(p.y,p.x))
            ctx.closePath()
            ctx.fillStyle = color
            ctx.fill()
          }
          ctx.restore()
        }
        for (const pin of round.bowling.pins) {
          const p = pin.body.translation()
          const [x, y] = location(p.x, p.z)
          ctx.fillStyle = pin.fallen ? '#b59083' : '#fff3dd'
          ctx.beginPath(); ctx.arc(x, y, unit * 0.042, 0, Math.PI * 2); ctx.fill()
        }
        const ball = round.bowling.ball.translation()
        const [x, y] = location(round.phase() === 'ready' && preview?.sport === 'bowling' ? preview.laneX : ball.x, ball.z)
        ctx.fillStyle = '#813ad5'
        ctx.beginPath(); ctx.arc(x, y, unit * 0.081, 0, Math.PI * 2); ctx.fill()
      } else {
        const focus = drawFocus(display.current)
        const unit = Math.min(width, height) * (.24 + focus * .11) / TARGET.radius
        rings.forEach((color, i) => {
          ctx.fillStyle = color
          ctx.beginPath(); ctx.arc(cx, cy, (1 - i / 10) * TARGET.radius * unit, 0, Math.PI * 2); ctx.fill()
        })
        const hit = preview?.sport === 'archery' ? arrowFlight(preview).hit : null
        if (hit && round.phase() === 'ready') {
          ctx.beginPath(); ctx.arc(cx + hit.x * unit, cy - (hit.y - TARGET.y) * unit, sightRadius(focus) * unit, 0, Math.PI * 2)
          ctx.strokeStyle = '#224251'; ctx.lineWidth = 4; ctx.stroke()
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke()
        }
        for (const flight of round.landed) {
          if (!flight.score) continue
          ctx.fillStyle = '#19241f'
          ctx.beginPath(); ctx.arc(cx + flight.hit.x * unit, cy - (flight.hit.y - TARGET.y) * unit, 4, 0, Math.PI * 2); ctx.fill()
        }
      }
      handle = requestAnimationFrame(draw)
    }
    handle = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(handle)
  }, [round, display, sport])
  return <canvas className="flat-field" ref={canvas} aria-label={sport === 'bowling' ? 'Bowling lane' : 'Archery target'} />
}

export default function Playfield(props: Props) {
  const fallback = <FlatField {...props} />
  return <div className="ms-playfield"><FieldBoundary fallback={fallback}>
    <Canvas
      fallback={fallback}
      gl={{ powerPreference: 'high-performance', antialias: true }}
      dpr={[1, 1.5]}
      camera={{ fov: props.sport === 'bowling' ? 35 : 32, near: 0.1, far: 180, position: [0, ARROW_ORIGIN.y, 2.65] }}
    >
      <SportCamera {...props} />
      {props.sport === 'bowling' ? <BowlingScene {...props} /> : <ArcheryScene {...props} />}
    </Canvas>
  </FieldBoundary><ScoreOverlay sport={props.sport} snapshot={props.snapshot ?? props.round.snapshot()} standingPins={props.round.bowling?.pins.filter(pin=>!pin.fallen).map(pin=>pin.index)}/></div>
}
