import type { ReactNode } from 'react'

const Svg = ({ children, w = 2 }: { children: ReactNode; w?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
)

export const Home = () => <Svg><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></Svg>
export const Bars = () => <Svg><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>
export const Chat = () => <Svg><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></Svg>
export const User = () => <Svg><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></Svg>
export const Camera = () => <Svg w={2.2}><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.5" /></Svg>
export const Prev = () => <Svg w={2.5}><path d="M15 18l-6-6 6-6" /></Svg>
export const Next = () => <Svg w={2.5}><path d="M9 18l6-6-6-6" /></Svg>
export const Close = () => <Svg w={2.5}><path d="M6 6l12 12M18 6L6 18" /></Svg>
export const Plate = () => <Svg w={1.8}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4.5" /></Svg>
export const Leaf = () => <Svg><path d="M12 21c-4.5-2-7-5.5-7-10a7 7 0 0 1 14 0c0 4.5-2.5 8-7 10z" /><path d="M12 8v6" /></Svg>
export const Spark = () => <Svg><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></Svg>
export const Wine = () => <Svg><path d="M7 3h10l-1 7a4 4 0 0 1-8 0z" /><path d="M12 14v6M8 21h8" /></Svg>
export const Drop = () => <Svg><path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z" /></Svg>
