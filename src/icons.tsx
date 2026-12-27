// Small hand-drawn icons with tiny faces, in one outline colour.
import type { ReactNode } from 'react'

const INK = '#3b2a8c'
const face = (x: number, y: number) => (
  <g fill="none" strokeWidth="1.6">
    <path d={`M${x - 4} ${y}h.01M${x + 4} ${y}h.01`} strokeWidth="2.6" />
    <path d={`M${x - 2} ${y + 2.5}q2 2 4 0`} />
  </g>
)

const ART = {
  food: <><circle cx="16" cy="16" r="12" fill="#ffd98a" /><path d="M10 10h.01M21 9h.01M23 21h.01M10 22h.01" strokeWidth="3.2" stroke="#8a5a1e" />{face(16, 15)}</>,
  water: <><path d="M16 3C16 3 6 15 6 20a10 9 0 0 0 20 0C26 15 16 3 16 3z" fill="#9bd8f7" />{face(16, 19)}</>,
  bath: <><circle cx="10" cy="9" r="3.5" fill="#fff" /><circle cx="17" cy="7" r="4.5" fill="#fff" /><circle cx="23" cy="11" r="3" fill="#fff" /><path d="M3 15h26v3a9 8 0 0 1-9 8h-8a9 8 0 0 1-9-8z" fill="#a8e8d0" /><path d="M9 26l-2 3M23 26l2 3" />{face(16, 19)}</>,
  play: <><circle cx="16" cy="16" r="12" fill="#c9b8ff" /><path d="M7 8q8 6 1 17M25 8q-8 6-1 17" fill="none" stroke="#fff" />{face(16, 15)}</>,
  letter: <><rect x="3" y="7" width="26" height="19" rx="4" fill="#fff" /><path d="M4 9l12 10L28 9" fill="none" /><path d="M16 26l-4-4c-2-3 2-5 4-2 2-3 6-1 4 2z" fill="#8a63ff" /></>,
  star: <path d="M16 3l3.8 8.2 9 1-6.7 6.1 1.9 8.9-8-4.6-8 4.6 1.9-8.9-6.7-6.1 9-1z" fill="#ffd45c" />,
} satisfies Record<string, ReactNode>

export const Icon = ({ name, size = 30 }: { name: keyof typeof ART; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 32 32" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ART[name]}
  </svg>
)
