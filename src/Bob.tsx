import { Line } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ComponentRef, type RefObject } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { FACE_CAMERA, IsoBox, Label, LINE, PALETTE, type Tone } from './iso'
import { heartShape } from './Decor'
import type { Emote } from './emotes'
import { calm, feedBus, type Mood } from './mood'
import * as sound from './sound'

const W = 1.8, H = 1.6, D = 1.7, R = 0.36
const FOOT = 0.22
const CY = FOOT + H / 2 - 0.04 // body centre above the platform
const FRONT = D / 2 + 0.006
const INK = '#1E1E1E'
export const MOUTH: [number, number, number] = [0, CY - 0.24, FRONT]

type P3 = [number, number, number]
const ellipse = (rx: number, ry: number, from = 0, to = Math.PI * 2, n = 32): P3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n
    return [Math.cos(a) * rx, Math.sin(a) * ry, 0]
  })

// ---- per-mood pose. Every number is damped toward its target, so states blend. ----
const BASE = { droop: 0.08, eye: 1, smile: 1, sweat: 0, wobble: 0, shake: 0, hop: 0, look: 0, rub: 0, breathe: 1 }
const POSE: Record<Mood, typeof BASE> = {
  happy: { ...BASE, hop: 1 },
  hungry: { ...BASE, droop: 0.75, smile: -0.25, look: 1, rub: 1, breathe: 0.7 },
  worried: { ...BASE, droop: 0.95, eye: 1.3, smile: -0.8, sweat: 1, wobble: 1, breathe: 1.8 },
  dying: { ...BASE, droop: 1.35, eye: 1.18, smile: -1, sweat: 1, shake: 1, breathe: 2.6 },
  dead: { ...BASE, droop: 1.7, smile: -0.5, breathe: 0 },
}
const SKIN: Record<Mood, Tone> = {
  happy: PALETTE.purple,
  hungry: PALETTE.purple,
  worried: PALETTE.yellow,
  dying: PALETTE.orange,
  dead: PALETTE.grey,
}
const HEALTH: Record<Mood, string> = { happy: '#6CCB78', hungry: '#F2C53D', worried: '#F05A28', dying: '#E5352B', dead: '#8A8A93' }

// One colour per level (see levels.ts). Level 4 cycles through the rainbow instead.
const LEVEL_SKIN: Tone[] = [PALETTE.purple, PALETTE.blue, PALETTE.green, { line: '#C98A00', top: '#FFE9A3', right: '#FFDC70', left: '#F7C948' }]
const mythic = { line: '', top: '', right: '', left: '' }
function mythicTone(t: number): Tone {
  const h = calm ? 0.83 : (t * 0.08) % 1
  const c = new THREE.Color()
  const hex = (s: number, l: number) => `#${c.setHSL(h, s, l).getHexString()}`
  return Object.assign(mythic, { line: hex(0.8, 0.5), top: hex(0.95, 0.82), right: hex(0.9, 0.73), left: hex(0.85, 0.64) })
}

const crownShape = new THREE.Shape().moveTo(-0.3, 0).lineTo(-0.34, 0.34).lineTo(-0.14, 0.18).lineTo(0, 0.42).lineTo(0.14, 0.18).lineTo(0.34, 0.34).lineTo(0.3, 0).lineTo(-0.3, 0)
function Crown() {
  return (
    <group position={[-0.45, H / 2 + 0.12, 0.45]} quaternion={FACE_CAMERA}>
      <mesh>
        <shapeGeometry args={[crownShape]} />
        <meshBasicMaterial color="#FFDC70" />
      </mesh>
      <Line points={crownShape.getPoints(1).map((v) => [v.x, v.y, 0.002] as P3)} color="#C98A00" lineWidth={LINE} />
    </group>
  )
}

export function Bob({ mood, emote, level, gulpAt, mouthSoon }: { level: number; mood: Mood; emote: Emote; gulpAt: RefObject<number>; mouthSoon: RefObject<boolean> }) {
  const zoom = useThree((s) => s.camera.zoom)
  const t0 = (LINE + 0.4) / zoom // outline thickness in world units

  // Body: rounded box with one material per face. Outline: the same shape, slightly bigger, drawn inside-out.
  const [body, hull] = useMemo(
    () => [new RoundedBoxGeometry(W, H, D, 6, R), new RoundedBoxGeometry(W + t0 * 2, H + t0 * 2, D + t0 * 2, 6, R + t0)],
    [t0],
  )
  useEffect(() => () => { body.dispose(); hull.dispose() }, [body, hull])

  const mats = useMemo(() => {
    const m = (c: string) => new THREE.MeshBasicMaterial({ color: c })
    const top = m(PALETTE.purple.top), right = m(PALETTE.purple.right), left = m(PALETTE.purple.left)
    const line = new THREE.MeshBasicMaterial({ color: PALETTE.purple.line, side: THREE.BackSide })
    const health = m(HEALTH.happy)
    const ink = m(PALETTE.purple.line) // same colour as `line`, but for flat shapes
    return { top, right, left, line, ink, health, faces: [right, right, top, left, left, left] }
  }, [])

  // The three visible ridges, sitting on the middle of each rounded edge.
  const ridges = useMemo(() => {
    const x = W / 2 - R, y = H / 2 - R, z = D / 2 - R
    const k = R * 1.015 * Math.SQRT1_2, j = (R * 1.015) / Math.sqrt(3)
    const near: P3 = [x + j, y + j, z + j]
    return [
      [[-x - 0.12, y + k, z + k], [x, y + k, z + k], near],
      [[x + k, y + k, -z - 0.12], [x + k, y + k, z], near],
      [[x + k, -y - 0.12, z + k], [x + k, y, z + k], near],
    ] as P3[][]
  }, [])
  const root = useRef<THREE.Group>(null!)
  const squash = useRef<THREE.Group>(null!)
  const alive = useRef<THREE.Group>(null!)
  const grave = useRef<THREE.Group>(null!)
  const eyes = useRef<(THREE.Group | null)[]>([])
  const open = useRef<(THREE.Group | null)[]>([])
  const shut = useRef<(THREE.Group | null)[]>([])
  const dead = useRef<(THREE.Group | null)[]>([])
  const love = useRef<(THREE.Group | null)[]>([])
  const brows = useRef<(THREE.Group | null)[]>([])
  const tears = useRef<(THREE.Group | null)[]>([])
  const tongue = useRef<THREE.Group>(null!)
  const smile = useRef<ComponentRef<typeof Line>>(null!)
  const gape = useRef<THREE.Group>(null!)
  const antenna = useRef<ComponentRef<typeof Line>>(null!)
  const bulb = useRef<THREE.Group>(null!)
  const hand = useRef<THREE.Group>(null!)
  const drops = useRef<(THREE.Group | null)[]>([])

  const s = useRef({
    pose: { ...BASE }, pointer: null as null | { x: number; y: number }, look: new THREE.Vector2(),
    tip: new THREE.Vector2(0, 0.9), vel: new THREE.Vector2(), blink: 2, giggle: -9, died: -1, lastLift: 0,
    // jelly: how squashed or stretched and leaning he is, and the finger holding him
    sq: 0, sqv: 0, lean: 0, leanv: 0, grab: null as null | { x: number; y: number; dx: number; dy: number },
  })

  useEffect(() => {
    const move = (e: PointerEvent) => { s.current.pointer = { x: e.clientX, y: e.clientY } }
    addEventListener('pointermove', move)
    addEventListener('pointerdown', move)
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerdown', move) }
  }, [])

  const tmp = useMemo(() => ({ v: new THREE.Vector3(), c: new THREE.Color() }), [])

  useFrame(({ clock, camera, gl }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    const st = s.current
    const p = st.pose
    const target = POSE[mood]
    for (const k in p) {
      const key = k as keyof typeof BASE
      p[key] = THREE.MathUtils.damp(p[key], target[key], 5, dt)
    }
    const motion = calm ? 0.15 : 1

    // colours
    const well = mood === 'happy' || mood === 'hungry'
    const tone = !well ? SKIN[mood] : level >= LEVEL_SKIN.length ? mythicTone(t) : LEVEL_SKIN[level]
    const a = 1 - Math.exp(-4 * dt)
    mats.top.color.lerp(tmp.c.set(tone.top), a)
    mats.right.color.lerp(tmp.c.set(tone.right), a)
    mats.left.color.lerp(tmp.c.set(tone.left), a)
    mats.line.color.lerp(tmp.c.set(tone.line), a)
    mats.ink.color.copy(mats.line.color)
    mats.health.color.lerp(tmp.c.set(HEALTH[mood]), a)

    // death: tip over, then turn into a gravestone
    if (mood === 'dead') { if (st.died < 0) st.died = t } else st.died = -1
    const deadFor = st.died < 0 ? 0 : t - st.died
    const tip = Math.min(1, (deadFor / 0.9) ** 3)
    const poof = THREE.MathUtils.clamp((deadFor - 1.7) / 0.5, 0, 1)
    alive.current.visible = poof < 0.5
    alive.current.rotation.z = -tip * (Math.PI / 2)
    alive.current.scale.setScalar(1 - THREE.MathUtils.clamp(poof * 2, 0, 1))
    grave.current.visible = poof > 0.3
    const rise = THREE.MathUtils.clamp((poof - 0.3) / 0.7, 0, 1)
    grave.current.scale.set(1, rise === 1 ? 1 : rise * (1 + Math.sin(rise * Math.PI) * 0.35), 1)

    // fed: gulp, squash and stretch, big hop. giggle: quick jiggle
    const ate = performance.now() / 1000 - gulpAt.current
    const fed = ate < 1.3 && mood !== 'dead'
    const gig = t - st.giggle < 0.9 && mood !== 'dead'
    const giggle = gig ? Math.sin((t - st.giggle) * 34) * (0.9 - (t - st.giggle)) : 0

    // hop: two little jumps, then a rest
    const phase = t % 3.4
    let lift = phase < 0.8 ? Math.abs(Math.sin((phase / 0.4) * Math.PI)) * 0.2 * p.hop * motion : 0
    if (fed && ate > 0.35) lift = Math.sin(Math.min(1, (ate - 0.35) / 0.55) * Math.PI) * 0.55 * motion
    const landing = phase > 0.8 && phase < 1.05 ? Math.sin(((phase - 0.8) / 0.25) * Math.PI) * -0.07 * p.hop : 0
    const chew = fed && ate < 0.35 ? -Math.sin((ate / 0.35) * Math.PI) * 0.22 : fed && ate > 0.9 ? Math.sin((ate - 0.9) * 22) * (1.3 - ate) * 0.3 : 0
    const breathe = Math.sin(t * 2.4 * p.breathe) * 0.022 * Math.min(1, p.breathe)
    // a loose spring pulls him after the finger, and wobbles him back when let go
    const pull = st.grab
    const toSq = pull ? THREE.MathUtils.clamp(-0.18 - pull.dy / 260, -0.38, 0.5) : 0
    const toLean = pull ? THREE.MathUtils.clamp(pull.dx / 220, -0.8, 0.8) : 0
    st.sqv += ((toSq - st.sq) * 240 - st.sqv * 8) * dt
    st.leanv += ((toLean - st.lean) * 200 - st.leanv * 7) * dt
    st.sq += st.sqv * dt
    st.lean += st.leanv * dt
    const sy = THREE.MathUtils.clamp(1 + (breathe + landing + chew + giggle * 0.09) * motion + st.sq, 0.55, 1.6)
    squash.current.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy))

    root.current.position.set(Math.sin(t * 47) * 0.035 * p.shake * motion + st.lean * 0.25, lift, -st.lean * 0.25)
    root.current.rotation.z = (Math.sin(t * 5.5) * 0.07 * p.wobble + Math.sin(t * 31) * 0.02 * p.shake + giggle * 0.05) * motion - st.lean * 0.22

    // eyes follow the pointer
    let lx = 0, ly = 0
    if (st.pointer) {
      const rect = gl.domElement.getBoundingClientRect()
      tmp.v.set(0, CY, FRONT).project(camera)
      const sx = (st.pointer.x - rect.left - ((tmp.v.x + 1) / 2) * rect.width) / 260
      const sdown = (st.pointer.y - rect.top - ((1 - tmp.v.y) / 2) * rect.height) / 260
      // screen offset -> the skewed plane of the front face
      lx = sx / 0.707
      ly = (lx * 0.408 - sdown) / 0.816
      const len = Math.hypot(lx, ly)
      if (len > 1) { lx /= len; ly /= len }
    }
    lx += (Math.sin(t * 1.3) > 0 ? 1 : -1) * p.look - lx * p.look
    st.look.x = THREE.MathUtils.damp(st.look.x, lx, 9, dt)
    st.look.y = THREE.MathUtils.damp(st.look.y, ly * (1 - p.look), 9, dt)

    st.blink -= dt
    if (st.blink < -0.13) st.blink = 1.5 + Math.random() * 3.5
    const lid = st.blink < 0 ? 0.08 : 1
    const isDead = mood === 'dead'
    const happyShut = gig || !!pull || (fed && ate > 0.35)
    eyes.current.forEach((eye, i) => {
      if (!eye) return
      eye.position.set((i ? 0.34 : -0.34) + st.look.x * 0.085, CY + 0.14 + st.look.y * 0.065, FRONT)
      const hearts = !isDead && emote === 'love'
      const closed = !isDead && !hearts && (happyShut || emote === 'joy' || emote === 'sleepy' || (emote === 'wink' && i === 1))
      const wide = emote === 'wow' ? 1.25 : 1
      open.current[i]!.visible = !isDead && !closed && !hearts
      open.current[i]!.scale.set(p.eye * wide, p.eye * wide * lid, 1)
      shut.current[i]!.visible = closed
      shut.current[i]!.scale.y = emote === 'sleepy' && !happyShut ? -0.6 : 1
      love.current[i]!.visible = hearts
      love.current[i]!.scale.setScalar(0.17 * (1 + Math.sin(t * 7) * 0.08 * motion))
      dead.current[i]!.visible = isDead

      // worried brows, tilted up in the middle, and tears when it is really bad
      const brow = brows.current[i]!
      brow.visible = mood === 'worried' || mood === 'dying' || emote === 'hungry'
      brow.position.set(eye.position.x, eye.position.y + 0.3, FRONT + 0.01)
      brow.rotation.z = i ? -0.35 : 0.35
      const tear = tears.current[i]!
      const fall = (t * 0.9 + i * 0.5) % 1
      tear.visible = mood === 'dying' && !fed
      tear.position.set(eye.position.x + (i ? 0.1 : -0.1), eye.position.y - 0.18 - fall * 0.35, FRONT + 0.02)
      tear.scale.setScalar(0.75 * Math.sin(fall * Math.PI) ** 0.4)
    })

    // mouth: a curve that bends from frown to smile, or a round "aaah"
    const gapeSize = isDead ? 0 : mouthSoon.current || (fed && ate < 0.2) ? 1 : pull || gig || emote === 'joy' ? 0.6 : emote === 'wow' ? 0.4 : mood === 'dying' ? 0.3 : 0
    const g = THREE.MathUtils.damp(gape.current.scale.x, gapeSize, 18, dt)
    gape.current.scale.setScalar(g)
    gape.current.visible = g > 0.05
    smile.current.visible = g <= 0.05
    // a cat "w" mouth when he is being cute, otherwise the plain curve
    const cat = emote === 'smile' || emote === 'wink' || emote === 'love'
    setPoints(smile.current, 12, (u) => {
      const x = (u - 0.5) * (cat ? 0.34 : 0.3)
      if (cat && !fed) return [x, -Math.abs(Math.sin(u * Math.PI * 2)) * 0.07 * Math.max(0, p.smile), 0]
      return [x, (x * x * 4 - 0.045) * p.smile * 0.9 + (fed ? Math.sin(x * 40 + t * 30) * 0.012 : 0), 0]
    })
    tongue.current.visible = emote === 'silly' && g <= 0.05 && !fed

    // bendy antenna: a springy tip, pulled toward the droop angle
    const sway = Math.sin(t * 2.1) * 0.08 * (1 - tip)
    const goalX = Math.sin(p.droop + sway) * 0.92
    const goalY = Math.cos(p.droop + sway) * 0.92
    const bump = (lift - st.lastLift) / dt
    st.lastLift = lift
    st.vel.x += ((goalX - st.tip.x) * 120 - st.vel.x * 7 + bump * 2 * motion) * dt
    st.vel.y += ((goalY - st.tip.y) * 120 - st.vel.y * 7 - bump * 3 * motion) * dt
    st.tip.addScaledVector(st.vel, dt)
    const { x: tx, y: ty } = st.tip
    setPoints(antenna.current, 16, (u) => [
      2 * u * (1 - u) * tx * 0.1 + u * u * tx,
      2 * u * (1 - u) * 0.8 + u * u * ty,
      -(u * u * tx) * 0.5, // droops toward screen-right, not into the page
    ])
    bulb.current.position.set(tx, H / 2 + ty, -tx * 0.5)
    bulb.current.scale.setScalar(1 + (mood === 'dying' ? Math.sin(t * 6) * 0.15 : 0))

    // tummy rub
    hand.current.visible = p.rub > 0.05 && !fed
    hand.current.scale.setScalar(p.rub)
    hand.current.position.set(0.18 + Math.cos(t * 5) * 0.16, CY - 0.45 + Math.sin(t * 5) * 0.06, FRONT + 0.02)

    // sweat slides down the face
    drops.current.forEach((drop, i) => {
      if (!drop) return
      const u = (t * 0.7 + i * 0.5) % 1
      drop.visible = p.sweat > 0.1
      drop.scale.setScalar(p.sweat * Math.sin(u * Math.PI) ** 0.4)
      drop.position.set(i ? 0.72 : -0.72, CY + 0.55 - u * 0.6, FRONT + 0.03)
    })
  })

  const canvas = useThree((st) => st.gl.domElement)
  const clock = useThree((st) => st.clock)

  /** Press to squish, drag to stretch, let go to boing. A quick press is a tickle. */
  const grab = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const st = s.current
    if (st.grab || mood === 'dead') return
    const held = (st.grab = { x: e.clientX, y: e.clientY, dx: 0, dy: 0 })
    st.sqv -= 2.5
    canvas.style.cursor = 'grabbing'
    sound.unlock()
    sound.squish()

    const move = (m: PointerEvent) => {
      held.dx = m.clientX - held.x
      held.dy = m.clientY - held.y
    }
    const still = (m: TouchEvent) => m.preventDefault() // the page must not scroll while he is held
    const drop = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', drop)
      removeEventListener('pointercancel', drop)
      removeEventListener('touchmove', still)
      st.grab = null
      canvas.style.cursor = ''
      if (Math.hypot(held.dx, held.dy) > 24) {
        sound.boing()
        feedBus.dispatchEvent(new Event('squish'))
      } else {
        st.giggle = clock.elapsedTime
        sound.giggle()
        feedBus.dispatchEvent(new Event('poke'))
      }
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', drop)
    addEventListener('pointercancel', drop)
    addEventListener('touchmove', still, { passive: false })
  }

  return (
    <>
      <group ref={root}>
        {/* pivot on the bottom right edge, so Bob tips over sideways */}
        <group position={[W / 2, 0, 0]}>
          <group ref={alive}>
            <group position={[-W / 2, 0, 0]} onPointerDown={grab} onPointerOver={() => { canvas.style.cursor = 'grab' }} onPointerOut={() => { canvas.style.cursor = '' }}>
              {[[-0.45, FRONT - 0.34], [0.45, FRONT - 0.34]].map(([x, z]) => (
                <Foot key={x} position={[x, FOOT / 2 + t0, z]} mats={mats} t={t0} />
              ))}
              <group ref={squash}>
                <group position={[0, CY, 0]}>
                  <mesh geometry={hull} material={mats.line} />
                  <mesh geometry={body} material={mats.faces} />
                  {ridges.map((pts, i) => <Ridge key={i} points={pts} mats={mats} />)}

                  {level >= 3 && mood !== 'dead' && <Crown />}
                  <group position={[0, H / 2, 0]}>
                    <Ridge line={antenna} points={[[0, 0, 0], ...Array.from({ length: 16 }, (_, i) => [0, (i + 1) / 26, 0] as P3)]} mats={mats} width={4} />
                  </group>
                  <group ref={bulb}>
                    <group quaternion={FACE_CAMERA}>
                      <mesh material={mats.ink}>
                        <circleGeometry args={[0.15, 24]} />
                      </mesh>
                      <mesh material={mats.health} position={[0, 0, 0.01]}>
                        <circleGeometry args={[0.15 - t0, 24]} />
                      </mesh>
                      <mesh position={[-0.04, 0.045, 0.02]}>
                        <circleGeometry args={[0.03, 12]} />
                        <meshBasicMaterial color="#fff" />
                      </mesh>
                    </group>
                  </group>
                </group>

                {/* face */}
                {[0, 1].map((i) => (
                  <group key={i} ref={(g) => { eyes.current[i] = g }}>
                    <group ref={(g) => { open.current[i] = g }}>
                      <mesh scale={[0.14, 0.2, 1]}>
                        <circleGeometry args={[1, 32]} />
                        <meshBasicMaterial color={INK} />
                      </mesh>
                      <mesh position={[-0.045, 0.07, 0.003]}>
                        <circleGeometry args={[0.05, 16]} />
                        <meshBasicMaterial color="#fff" />
                      </mesh>
                      <mesh position={[0.045, -0.085, 0.003]}>
                        <circleGeometry args={[0.022, 12]} />
                        <meshBasicMaterial color="#fff" />
                      </mesh>
                    </group>
                    <group ref={(g) => { shut.current[i] = g }} visible={false}>
                      <Line points={ellipse(0.14, 0.12, 0, Math.PI, 16)} color={INK} lineWidth={4} />
                    </group>
                    <group ref={(g) => { love.current[i] = g }} visible={false}>
                      <mesh>
                        <shapeGeometry args={[heartShape]} />
                        <meshBasicMaterial color="#8A63FF" />
                      </mesh>
                      <mesh position={[-0.38, 0.28, 0.02]}>
                        <circleGeometry args={[0.18, 12]} />
                        <meshBasicMaterial color="#fff" />
                      </mesh>
                    </group>
                    <group ref={(g) => { dead.current[i] = g }} visible={false}>
                      <Line points={[[-0.12, -0.12, 0], [0.12, 0.12, 0]]} color={INK} lineWidth={4} />
                      <Line points={[[-0.12, 0.12, 0], [0.12, -0.12, 0]]} color={INK} lineWidth={4} />
                    </group>
                  </group>
                ))}
                {[0, 1].map((i) => (
                  <group key={i}>
                    <group ref={(g) => { brows.current[i] = g }} visible={false}>
                      <Line points={[[-0.11, 0, 0], [0.11, 0, 0]]} color={INK} lineWidth={4} />
                    </group>
                    <group ref={(g) => { tears.current[i] = g }} visible={false}>
                      <Drop />
                    </group>
                  </group>
                ))}
                <group position={MOUTH}>
                  <group ref={tongue} visible={false}>
                    <mesh position={[0.04, -0.085, 0.002]} scale={[0.07, 0.085, 1]}>
                      <circleGeometry args={[1, 24]} />
                      <meshBasicMaterial color="#FF9B7A" />
                    </mesh>
                  </group>
                  <Line ref={smile} points={ellipse(0.15, 0.05, Math.PI, Math.PI * 2, 12)} color={INK} lineWidth={3.5} />
                  <group ref={gape} scale={0}>
                    <mesh scale={[0.2, 0.17, 1]}>
                      <circleGeometry args={[1, 32]} />
                      <meshBasicMaterial color={INK} />
                    </mesh>
                    <mesh position={[0, -0.08, 0.003]} scale={[0.12, 0.065, 1]}>
                      <circleGeometry args={[1, 24]} />
                      <meshBasicMaterial color="#FF8A6B" />
                    </mesh>
                  </group>
                </group>
                {mood !== 'dead' && [-0.6, 0.6].map((x) => (
                  <mesh key={x} position={[x, CY - 0.13, FRONT]} scale={[0.15, 0.09, 1]}>
                    <circleGeometry args={[1, 24]} />
                    <meshBasicMaterial color="#FFC2A1" />
                  </mesh>
                ))}

                <group ref={hand} visible={false}>
                  <Blob rx={0.2} ry={0.13} fill={mats.right} line={mats.ink} t={t0} />
                </group>
                {[0, 1].map((i) => (
                  <group key={i} ref={(g) => { drops.current[i] = g }} visible={false}>
                    <Drop />
                  </group>
                ))}
              </group>
            </group>
          </group>
        </group>
      </group>
      <group ref={grave} visible={false}>
        <Gravestone />
      </group>
    </>
  )
}

type Mats = { ink: THREE.MeshBasicMaterial; line: THREE.MeshBasicMaterial; right: THREE.MeshBasicMaterial; left: THREE.MeshBasicMaterial; faces: THREE.MeshBasicMaterial[] }

/** A thick line that takes Bob's current outline colour. */
function Ridge({ points, mats, width = LINE, line }: { points: P3[]; mats: Mats; width?: number; line?: RefObject<ComponentRef<typeof Line>> }) {
  const own = useRef<ComponentRef<typeof Line>>(null!)
  const ref = line ?? own
  useFrame(() => ref.current.material.color.copy(mats.line.color))
  return <Line ref={ref} points={points} color="#4F1FE8" lineWidth={width} />
}

/** Flat outlined oval on the front face (the little hand). */
function Blob({ rx, ry, fill, line, t }: { rx: number; ry: number; fill: THREE.Material; line: THREE.MeshBasicMaterial; t: number }) {
  return (
    <>
      <mesh material={line} scale={[rx, ry, 1]}>
        <circleGeometry args={[1, 24]} />
      </mesh>
      <mesh material={fill} scale={[rx - t, ry - t, 1]} position={[0, 0, 0.004]}>
        <circleGeometry args={[1, 24]} />
      </mesh>
    </>
  )
}

const dropShape = new THREE.Shape().moveTo(0, 0.17).quadraticCurveTo(0.14, -0.02, 0.09, -0.07).absarc(0, -0.05, 0.092, -0.22, Math.PI + 0.22, true).quadraticCurveTo(-0.14, -0.02, 0, 0.17)
function Drop() {
  return (
    <>
      <mesh>
        <shapeGeometry args={[dropShape]} />
        <meshBasicMaterial color="#D8F0FB" />
      </mesh>
      <Line points={dropShape.getPoints(10).map((v) => [v.x, v.y, 0.002] as P3)} color="#6CC5EE" lineWidth={LINE} />
    </>
  )
}

function Foot({ position, mats, t }: { position: P3; mats: Mats; t: number }) {
  const [geo, hull] = useMemo(
    () => [new RoundedBoxGeometry(0.46, FOOT, 0.56, 4, 0.1), new RoundedBoxGeometry(0.46 + t * 2, FOOT + t * 2, 0.56 + t * 2, 4, 0.1 + t)],
    [t],
  )
  return (
    <group position={position}>
      <mesh geometry={hull} material={mats.line} />
      <mesh geometry={geo} material={mats.faces} />
    </group>
  )
}

const stone = new THREE.Shape().moveTo(-0.75, 0).lineTo(0.75, 0).lineTo(0.75, 1.05).absarc(0, 1.05, 0.75, 0, Math.PI, false).lineTo(-0.75, 0)
const STONE_D = 0.4
function Gravestone() {
  const outline = (z: number) => stone.getPoints(32).map((v) => [v.x, v.y, z] as P3)
  const a = Math.PI * 0.75
  const connectors: P3[] = [[-0.75, 0, 0], [0.75, 0, 0], [Math.cos(a) * 0.75, 1.05 + Math.sin(a) * 0.75, 0]]
  const g = PALETTE.grey
  return (
    <group>
      <IsoBox size={[2, 0.16, 0.9]} position={[0, 0.08, 0]} tone={g} />
      <group position={[0, 0.16, -STONE_D / 2]}>
        <mesh>
          <extrudeGeometry args={[stone, { depth: STONE_D, bevelEnabled: false, curveSegments: 32 }]} />
          <meshBasicMaterial attach="material-0" color={g.left} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
          <meshBasicMaterial attach="material-1" color={g.top} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
        </mesh>
        <Line points={outline(STONE_D)} color={g.line} lineWidth={LINE} />
        <Line points={outline(0)} color={g.line} lineWidth={LINE} />
        {connectors.map(([x, y], i) => <Line key={i} points={[[x, y, 0], [x, y, STONE_D]]} color={g.line} lineWidth={LINE} />)}
        <Label text="R.I.P." height={0.36} position={[0, 1.22, STONE_D + 0.01]} />
        <Label text="BOB" height={0.52} position={[0, 0.72, STONE_D + 0.01]} />
      </group>
    </group>
  )
}

/** Rewrite a drei <Line>'s points in place (same point count), without allocating GPU buffers. */
export function setPoints(line: ComponentRef<typeof Line>, segments: number, at: (u: number) => P3) {
  const data = (line.geometry.getAttribute('instanceStart') as THREE.InterleavedBufferAttribute).data
  const arr = data.array as Float32Array
  let prev = at(0)
  for (let i = 0; i < segments; i++) {
    const next = at((i + 1) / segments)
    arr.set(prev, i * 6)
    arr.set(next, i * 6 + 3)
    prev = next
  }
  data.needsUpdate = true
}
