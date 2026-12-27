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

// The X logo, and the usual line icons (Lucide shapes, ISC licence) for the other buttons.
const UI = {
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.500 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></>,
  sound: <><path d="M11 5L6 9H2v6h4l5 4z" /><path d="M15.5 8.500a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /></>,
  muted: <><path d="M11 5L6 9H2v6h4l5 4z" /><path d="M22 9l-6 6M16 9l6 6" /></>,
  x: <path fill="currentColor" stroke="none" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />,
  image: <><rect x="8" y="8" width="14" height="14" rx="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5M12 15V3" /></>,
  share: <><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><path d="M16 6l-4-4-4 4M12 2v13" /></>,
} satisfies Record<string, ReactNode>

export const UiIcon = ({ name, size = 20 }: { name: keyof typeof UI; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {UI[name]}
  </svg>
)
