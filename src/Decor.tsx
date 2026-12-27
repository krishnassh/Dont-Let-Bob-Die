// Everything around Bob: clouds, garden, food bowl and floating hearts.
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import type { Emote } from './emotes'
import { FACE_CAMERA } from './iso'
import { calm, type Mood } from './mood'

type P3 = [number, number, number]

/** A spot given in screen directions (right, up), `back` units behind Bob. */
const sky = (right: number, up: number, back = 3): P3 => [
  right * 0.707 - up * 0.408 - back * 0.577,
  0.73 + up * 0.816 - back * 0.577,
  -right * 0.707 - up * 0.408 - back * 0.577,
]

export const heartShape = new THREE.Shape()
  .moveTo(0, -0.9)
  .bezierCurveTo(-1.5, 0.1, -0.9, 1.2, 0, 0.45)
  .bezierCurveTo(0.9, 1.2, 1.5, 0.1, 0, -0.9)

function Dot({ at, r, color, ry = r }: { at: P3; r: number; color: string; ry?: number }) {
  return (
    <mesh position={at} scale={[r, ry, 1]}>
      <circleGeometry args={[1, 24]} />
      <meshBasicMaterial color={color} />
    </mesh>
  )
}

function Cloud({ right, up, size }: { right: number; up: number; size: number }) {
  const ref = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    ref.current.position.set(...sky(right + (calm ? 0 : Math.sin(clock.elapsedTime * 0.18 + right * 3) * 0.25), up))
  })
  return (
    <group ref={ref}>
      <group quaternion={FACE_CAMERA} scale={size}>
        <Dot at={[-0.32, 0, 0]} r={0.24} color="#fff" />
        <Dot at={[0, 0.12, 0.001]} r={0.34} color="#fff" />
        <Dot at={[0.34, 0, 0.002]} r={0.26} color="#fff" />
        <Dot at={[0.02, -0.08, 0.003]} r={0.52} ry={0.18} color="#fff" />
      </group>
    </group>
  )
}

const PETALS = [0, 1, 2, 3, 4].map((k) => [Math.cos(k * 1.2566 + 0.3) * 0.075, Math.sin(k * 1.2566 + 0.3) * 0.075] as const)
function Flower({ at, color, phase }: { at: P3; color: string; phase: number }) {
  const head = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => {
    if (!calm) head.current.rotation.z = Math.sin(clock.elapsedTime * 1.7 + phase) * 0.18
  })
  return (
    <group position={at}>
      <group quaternion={FACE_CAMERA}>
        <group ref={head}>
          <mesh position={[0, 0.11, -0.002]}>
            <planeGeometry args={[0.035, 0.22]} />
            <meshBasicMaterial color="#5DBB6E" />
          </mesh>
          <group position={[0, 0.25, 0]}>
            {PETALS.map(([x, y]) => <Dot key={x} at={[x, y, 0]} r={0.068} color={color} />)}
            <Dot at={[0, 0, 0.004]} r={0.05} color="#FFE27A" />
          </group>
        </group>
      </group>
    </group>
  )
}

function Tree({ at }: { at: P3 }) {
  return (
    <group position={at}>
      <mesh position={[0, 0.25, 0]}>
        <cylinderGeometry args={[0.06, 0.08, 0.5, 8]} />
        <meshBasicMaterial color="#B9825A" />
      </mesh>
      <group position={[0, 0.78, 0]} quaternion={FACE_CAMERA}>
        <Dot at={[-0.2, -0.1, 0]} r={0.27} color="#8FD69A" />
        <Dot at={[0.2, -0.08, 0.001]} r={0.27} color="#7DCB8B" />
        <Dot at={[0, 0.18, 0.002]} r={0.33} color="#A3E2AC" />
        <Dot at={[-0.13, 0.22, 0.004]} r={0.05} color="#FFD45C" />
        <Dot at={[0.17, 0.05, 0.004]} r={0.05} color="#FFD45C" />
        <Dot at={[-0.1, -0.1, 0.004]} r={0.05} color="#FFD45C" />
      </group>
    </group>
  )
}

function Mushroom({ at, size = 1 }: { at: P3; size?: number }) {
  return (
    <group position={at} scale={size}>
      <group quaternion={FACE_CAMERA}>
        <Dot at={[0, 0.1, 0]} r={0.07} ry={0.12} color="#FFF1DC" />
        <mesh position={[0, 0.17, 0.002]}>
          <circleGeometry args={[0.18, 24, 0, Math.PI]} />
          <meshBasicMaterial color="#FFA35C" />
        </mesh>
        <Dot at={[-0.07, 0.25, 0.004]} r={0.028} color="#fff" />
        <Dot at={[0.06, 0.29, 0.004]} r={0.022} color="#fff" />
        <Dot at={[0.09, 0.21, 0.004]} r={0.018} color="#fff" />
      </group>
    </group>
  )
}

function Bowl({ at }: { at: P3 }) {
  return (
    <group position={at}>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[0.27, 0.19, 0.18, 24]} />
        <meshBasicMaterial color="#8ED4F4" />
      </mesh>
      <mesh position={[0, 0.181, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.24, 24]} />
        <meshBasicMaterial color="#4FA9D6" />
      </mesh>
      <group position={[0, 0.25, 0]} quaternion={FACE_CAMERA}>
        {[[-0.1, 0], [0.09, 0.01], [0, 0.07]].map(([x, y], i) => (
          <group key={i} position={[x, y, i * 0.01]}>
            <Dot at={[0, 0, 0]} r={0.11} color="#F6D58A" />
            <Dot at={[-0.03, 0.02, 0.003]} r={0.022} color="#7A4A12" />
            <Dot at={[0.04, -0.02, 0.003]} r={0.018} color="#7A4A12" />
          </group>
        ))}
      </group>
    </group>
  )
}

const HEARTS = 7
/** Hearts that float up past him: lots when he feels loved, one now and then when happy. */
function Hearts({ mood, emote }: { mood: Mood; emote: Emote }) {
  const refs = useRef<(THREE.Group | null)[]>([])
  useFrame(({ clock }) => {
    refs.current.forEach((g, i) => {
      if (!g) return
      const u = (clock.elapsedTime * 0.28 + i / HEARTS) % 1
      const side = i % 2 ? 1 : -1
      g.visible = !calm && mood === 'happy' && (emote === 'love' || i < 2)
      g.position.set(...sky(side * (1.25 + (i % 3) * 0.22) + Math.sin(u * 7 + i) * 0.08, -0.5 + u * 2.3, -2))
      g.scale.setScalar(0.11 * Math.sin(u * Math.PI))
    })
  })
  return (
    <>
      {Array.from({ length: HEARTS }, (_, i) => (
        <group key={i} ref={(g) => { refs.current[i] = g }}>
          <mesh quaternion={FACE_CAMERA}>
            <shapeGeometry args={[heartShape]} />
            <meshBasicMaterial color={i % 3 ? '#B7A0FF' : '#8A63FF'} />
          </mesh>
        </group>
      ))}
    </>
  )
}

/** "z z z" bubbles while he dozes. */
function Snooze({ on }: { on: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([])
  useFrame(({ clock }) => {
    refs.current.forEach((g, i) => {
      if (!g) return
      const u = (clock.elapsedTime * 0.45 + i / 3) % 1
      g.visible = on && !calm
      g.position.set(...sky(0.8 + u * 0.6, 0.9 + u * 0.8, -2))
      g.scale.setScalar(0.4 + u * 0.8)
    })
  })
  return (
    <>
      {[0, 1, 2].map((i) => (
        <group key={i} ref={(g) => { refs.current[i] = g }}>
          <group quaternion={FACE_CAMERA}>
            <Dot at={[0, 0, 0]} r={0.09} color="#B9A8F5" />
            <Dot at={[-0.02, 0.025, 0.003]} r={0.03} color="#fff" />
          </group>
        </group>
      ))}
    </>
  )
}

export function Decor({ mood, emote, ground }: { mood: Mood; emote: Emote; ground: number }) {
  const dead = mood === 'dead'
  return (
    <>
      <Cloud right={-2.15} up={1.55} size={0.95} />
      <Cloud right={2.2} up={1.05} size={0.75} />
      <Cloud right={1.5} up={2.15} size={0.5} />
      {!dead && (
        <>
          <Tree at={[-1.3, ground, 0.4]} />
          <Bowl at={[1.05, ground, -0.2]} />
          <Mushroom at={[-1.15, ground, 0.95]} />
          <Mushroom at={[-0.85, ground, 1.15]} size={0.65} />
          <Flower at={[-1.2, ground, -0.65]} color="#8ED4F4" phase={0} />
          <Flower at={[-0.35, ground, 1.2]} color="#B9A8F5" phase={1.3} />
          <Flower at={[0.45, ground, 1.15]} color="#FFC85C" phase={2.6} />
          <Flower at={[1.15, ground, 0.95]} color="#8ED4F4" phase={3.9} />
          <Flower at={[0.15, ground, -1.2]} color="#8ED4F4" phase={5.2} />
          <Flower at={[1.15, ground, -1.05]} color="#B9A8F5" phase={0.7} />
        </>
      )}
      <Hearts mood={mood} emote={emote} />
      <Snooze on={emote === 'sleepy'} />
    </>
  )
}
