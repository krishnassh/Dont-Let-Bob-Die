import { Line } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import * as THREE from 'three'
import { Bob, MOUTH } from './Bob'
import { Decor } from './Decor'
import type { Emote } from './emotes'
import { FACE_CAMERA, IsoBox, LINE, Node, PALETTE } from './iso'
import { calm, feedBus, type Mood } from './mood'

type P3 = [number, number, number]
const GROUND = -0.4

// One cable brings the snacks in, from off screen into the right side of the platform.
const CABLE: P3[] = [[7, GROUND + 0.02, 0.6], [1.7, GROUND + 0.02, 0.6]]
const curve = new THREE.LineCurve3(new THREE.Vector3(...CABLE[0]), new THREE.Vector3(...CABLE[1]))

function Cable() {
  const tone = PALETTE.purple
  const dash = useRef<ComponentRef<typeof Line>>(null!)
  const pulses = useRef<(THREE.Group | null)[]>([])
  const zoom = useThree((s) => s.camera.zoom)
  useFrame(({ clock }, dt) => {
    if (calm) return
    dash.current.material.dashOffset -= dt * 0.25
    pulses.current.forEach((p, k) => {
      if (p) curve.getPointAt((clock.elapsedTime * 0.2 + k / 4) % 1, p.position).addScalar(0.06)
    })
  })
  return (
    <>
      <Line points={CABLE} color={tone.line} lineWidth={7} />
      <Line ref={dash} points={CABLE} position={[0.02, 0.02, 0.02]} color="#fff" lineWidth={1.5} dashed dashSize={0.14} gapSize={0.1} />
      {!calm && [0, 1, 2, 3].map((k) => (
        <group key={k} ref={(g) => { pulses.current[k] = g }}>
          <mesh quaternion={FACE_CAMERA} scale={5 / zoom}>
            <circleGeometry args={[1, 16]} />
            <meshBasicMaterial color={tone.line} />
          </mesh>
        </group>
      ))}
      <Node position={CABLE[1]} fill={tone.right} line={tone.line} px={6} />
    </>
  )
}

// ---- snacks: a fixed pool of 10. Heavy traffic is batched into one snack per 150ms. ----
const MAX_SNACKS = 10
const RIDE = 0.9, JUMP = 0.45
type Snack = { t: number; size: number } | null

function Snacks({ gulpAt, mouthSoon, mood }: { gulpAt: React.RefObject<number>; mouthSoon: React.RefObject<boolean>; mood: Mood }) {
  const slots = useRef<Snack[]>(Array(MAX_SNACKS).fill(null))
  const meshes = useRef<(THREE.Group | null)[]>([])
  const spin = useRef<(THREE.Group | null)[]>([])
  const waiting = useRef(0)
  const cooldown = useRef(0)
  const tmp = useMemo(() => [new THREE.Vector3(), new THREE.Vector3()], [])

  useEffect(() => {
    const onFeed = () => { waiting.current++ }
    feedBus.addEventListener('feed', onFeed)
    return () => feedBus.removeEventListener('feed', onFeed)
  }, [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    if (mood === 'dead') { slots.current.fill(null); waiting.current = 0 }
    cooldown.current -= dt
    const free = slots.current.indexOf(null)
    if (waiting.current && cooldown.current <= 0 && free >= 0) {
      slots.current[free] = { t: 0, size: 1 + Math.min(0.6, Math.log10(waiting.current) * 0.4) }
      waiting.current = 0
      cooldown.current = 0.15
    }

    let close = false
    slots.current.forEach((snack, i) => {
      const g = meshes.current[i]!
      g.visible = !!snack
      if (!snack) return
      snack.t += dt
      if (snack.t < RIDE) {
        curve.getPointAt(snack.t / RIDE, g.position).y += 0.2
      } else {
        const u = Math.min(1, (snack.t - RIDE) / JUMP)
        const from = curve.getPointAt(1, tmp[0])
        from.y += 0.2
        g.position.lerpVectors(from, tmp[1].set(...MOUTH), u).y += Math.sin(u * Math.PI) * 0.9
        g.position.z += u * 0.15
        close ||= u > 0.25
        if (u === 1) {
          slots.current[i] = null
          gulpAt.current = performance.now() / 1000
        }
      }
      g.scale.setScalar(snack.size)
      spin.current[i]!.rotation.z = snack.t * 7
    })
    mouthSoon.current = close
  })

  return (
    <>
      {Array.from({ length: MAX_SNACKS }, (_, i) => (
        <group key={i} ref={(g) => { meshes.current[i] = g }} visible={false}>
          <group quaternion={FACE_CAMERA}>
            <group ref={(g) => { spin.current[i] = g }}>
              <Cookie />
            </group>
          </group>
        </group>
      ))}
    </>
  )
}

const chips = [[-0.06, 0.05], [0.07, 0.02], [-0.01, -0.08]]
const rim = Array.from({ length: 25 }, (_, i) => [Math.cos(i / 24 * Math.PI * 2) * 0.17, Math.sin(i / 24 * Math.PI * 2) * 0.17, 0.01] as P3)
function Cookie() {
  return (
    <>
      <mesh renderOrder={2}>
        <circleGeometry args={[0.17, 24]} />
        <meshBasicMaterial color="#F6D58A" />
      </mesh>
      <Line points={rim} color="#C98A1E" lineWidth={LINE} />
      {chips.map(([x, y]) => (
        <mesh key={x} position={[x, y, 0.02]}>
          <circleGeometry args={[0.03, 10]} />
          <meshBasicMaterial color="#7A4A12" />
        </mesh>
      ))}
    </>
  )
}

const CONFETTI = 24
const colours = ['#4F1FE8', '#6CC5EE', '#6CCB78', '#E8B84A', '#B7A0FF', '#F05A28']
function Confetti({ gulpAt }: { gulpAt: React.RefObject<number> }) {
  const bits = useRef<(THREE.Mesh | null)[]>([])
  useFrame(() => {
    const t = performance.now() / 1000 - gulpAt.current - 0.35
    bits.current.forEach((m, i) => {
      if (!m) return
      m.visible = !calm && t > 0 && t < 1.1
      if (!m.visible) return
      const a = i * 2.4, speed = 1.6 + (i % 5) * 0.25
      m.position.set(Math.cos(a) * speed * t, 2 + (2.6 + (i % 3)) * t - 5 * t * t, Math.sin(a) * speed * t)
      m.rotation.set(t * 8 + i, t * 5, i)
      m.scale.setScalar(1 - (t / 1.1) ** 3)
    })
  })
  return (
    <>
      {Array.from({ length: CONFETTI }, (_, i) => (
        <mesh key={i} ref={(m) => { bits.current[i] = m }} visible={false}>
          <planeGeometry args={[0.13, 0.09]} />
          <meshBasicMaterial color={colours[i % colours.length]} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </>
  )
}

/** Orthographic camera on the (1,1,1) diagonal, zoomed so the whole scene fits any screen. */
function IsoCamera() {
  const { camera, size } = useThree()
  useLayoutEffect(() => {
    const target = new THREE.Vector3(0, 0.73, 0)
    camera.position.setScalar(20).add(target)
    camera.lookAt(target)
    camera.zoom = Math.min(size.width / 5.3, size.height / 5.2)
    camera.updateProjectionMatrix()
  }, [camera, size])
  return null
}

// flowers on the grave: one per visitor, the first 24 are drawn
const SPOTS = Array.from({ length: 24 }, (_, i) => {
  const row = Math.floor(i / 8)
  const k = i % 8
  const side = k % 2 ? 1 : -1 // fill from the middle outwards
  return [side * (0.17 + Math.floor(k / 2) * 0.33) + (row % 2) * 0.1, 0.14, 0.66 + row * 0.27] as P3
})
const petal = [0, 1, 2, 3, 4].map((k) => [Math.cos(k * 1.2566) * 0.075, Math.sin(k * 1.2566) * 0.075] as const)

function Flowers({ count }: { count: number }) {
  return (
    <>
      {SPOTS.slice(0, count).map((spot, i) => (
        <group key={i} position={spot} quaternion={FACE_CAMERA}>
          {petal.map(([x, y]) => (
            <mesh key={x} position={[x, y, 0]}>
              <circleGeometry args={[0.062, 12]} />
              <meshBasicMaterial color={colours[(i + 4) % colours.length]} />
            </mesh>
          ))}
          <mesh position={[0, 0, 0.01]}>
            <circleGeometry args={[0.05, 12]} />
            <meshBasicMaterial color="#FBEFCF" />
          </mesh>
        </group>
      ))}
    </>
  )
}

function World({ mood, emote, level, flowers }: { mood: Mood; emote: Emote; level: number; flowers: number }) {
  const gulpAt = useRef(-99)
  const mouthSoon = useRef(false)
  const zoom = useThree((s) => s.camera.zoom)
  return (
    // remount when zoom changes so pixel-sized nodes and outlines stay correct after a resize
    <group key={Math.round(zoom)}>
      <IsoBox size={[3.4, 0.16, 3.4]} position={[0, -0.32, 0]} tone={PALETTE.purple} />
      <IsoBox size={[2.8, 0.24, 2.8]} position={[0, -0.12, 0]} tone={PALETTE.green} nodes />
      <Cable />
      <Decor mood={mood} emote={emote} ground={0} />
      <Bob level={level} mood={mood} emote={emote} gulpAt={gulpAt} mouthSoon={mouthSoon} />
      <Snacks gulpAt={gulpAt} mouthSoon={mouthSoon} mood={mood} />
      <Confetti gulpAt={gulpAt} />
      {mood === 'dead' && <Flowers count={flowers} />}
    </group>
  )
}

export default function Scene({ mood, emote, level, flowers, fallback }: { mood: Mood; emote: Emote; level: number; flowers: number; fallback: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => { document.fonts.load('800 96px Inter').finally(() => setReady(true)) }, [])
  if (!ready) return null
  return (
    <Canvas orthographic flat dpr={[1, 2]} fallback={fallback} aria-label={`Bob is ${mood}`} role="img">
      <IsoCamera />
      <World mood={mood} emote={emote} level={level} flowers={flowers} />
    </Canvas>
  )
}
