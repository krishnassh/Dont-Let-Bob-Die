import { Edges, Line } from '@react-three/drei'
import { useThree, type ThreeElements } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { PALETTE, type Tone } from './palette'

export const LINE = 2

export { PALETTE, type Tone }

/** Sharp box, three flat tones, thick edges, optional round nodes on corners. */
export function IsoBox({ size, tone, nodes = false, ...props }: { size: [number, number, number]; tone: Tone; nodes?: boolean } & ThreeElements['group']) {
  const [w, h, d] = size
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  const faces = [tone.right, tone.right, tone.top, tone.left, tone.left, tone.left]
  return (
    <group {...props}>
      <mesh>
        <boxGeometry args={size} />
        {faces.map((c, i) => (
          <meshBasicMaterial key={i} attach={`material-${i}`} color={c} polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
        ))}
        <Edges lineWidth={LINE} color={tone.line} />
      </mesh>
      {nodes &&
        // the seven corners you can see from the camera
        [[-1, 1, 1], [-1, -1, 1], [1, -1, 1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [1, 1, 1]].map(([x, y, z]) => (
          <Node key={`${x}${y}${z}`} position={[(x * w) / 2, (y * h) / 2, (z * d) / 2]} fill={tone.right} line={tone.line} />
        ))}
    </group>
  )
}

const CAMERA_DIR = new THREE.Vector3(1, 1, 1).normalize()
export const FACE_CAMERA = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().lookAt(CAMERA_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)),
)
const ring = Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * Math.PI * 2), Math.sin((i / 24) * Math.PI * 2), 0] as [number, number, number])

/** Round node that always faces the camera. Radius is in pixels. */
export function Node({ position, fill, line, px = 4 }: { position: [number, number, number]; fill: string; line: string; px?: number }) {
  const zoom = useThree((s) => s.camera.zoom)
  // pulled toward the camera so it is never half buried; with an ortho camera this does not move it on screen
  const lifted = useMemo(() => CAMERA_DIR.clone().multiplyScalar(0.3).add(new THREE.Vector3(...position)), [position])
  return (
    <group position={lifted} quaternion={FACE_CAMERA} scale={px / zoom}>
      <mesh>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color={fill} />
      </mesh>
      <Line points={ring} color={line} lineWidth={LINE} />
    </group>
  )
}

/** Text drawn to a canvas, so it can lie flat on a box face and pick up the isometric angle. */
export function Label({ text, height, ...props }: { text: string; height: number } & ThreeElements['mesh']) {
  const [texture, aspect] = useMemo(() => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    const font = '800 96px Inter, system-ui, sans-serif'
    ctx.font = font
    canvas.width = Math.ceil(ctx.measureText(text).width) + 16
    canvas.height = 128
    ctx.font = font
    ctx.fillStyle = '#1E1E1E'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.fillText(text, canvas.width / 2, 68)
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return [t, canvas.width / canvas.height] as const
  }, [text])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh {...props}>
      <planeGeometry args={[height * aspect, height]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}
