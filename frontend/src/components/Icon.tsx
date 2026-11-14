import type { SVGProps } from 'react'

const paths = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  home: 'm3 10 9-7 9 7M6 9v12h12V9M10 21v-7h4v7',
  north: 'm12 3 7 17-7-4-7 4Z',
  globe:
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  timeline: 'M6 4v16M6 7h13M6 12h9M6 17h11',
  plane:
    'm3 13 7-3V5a2 2 0 0 1 4 0v5l7 3v3l-7-2v4l2 2v1l-4-1-4 1v-1l2-2v-4l-7 2Z',
  ship: 'm3 15 9-4 9 4-3 5H6Zm4-2V7h10v6M10 7V4h4v3M2 22l3-1 3 1 4-1 4 1 3-1 3 1',
  satellite:
    'm8 8 8 8M8 6l4-4 3 3-4 4Zm7 7 4-4 3 3-4 4ZM4 10l4 4-4 4-3-3ZM10 18l4-4 4 4-3 3ZM4 4l2 2',
  weather:
    'M7 17a5 5 0 1 1 3-9 4 4 0 1 1 7 4 3 3 0 1 1 0 6H7ZM6 3V1M1 8h2M3 3l2 2',
  seismic: 'M2 12h4l2-5 4 11 3-15 3 9h4',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-1 5 6 6',
  bookmark: 'M6 3h12v18l-6-4-6 4Z',
  settings:
    'M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1Zm6 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  layers: 'm3 7 9-4 9 4-9 4Zm0 5 9 4 9-4M3 17l9 4 9-4',
  panel: 'M3 4h18v16H3Zm12 0v16',
  collapse: 'm14 7-5 5 5 5',
  expand: 'm9 7 5 5-5 5',
  close: 'm6 6 12 12M6 18 18 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  crosshair:
    'M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  cursor: 'm5 3 14 10-7 1-3 7Z',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  lock: 'M5 10h14v11H5Zm3 0V6a4 4 0 0 1 8 0v4',
  refresh:
    'M20 7v5h-5M4 17v-5h5M5 7a8 8 0 0 1 13-2l2 3M4 16l2 3a8 8 0 0 0 13-2',
  info: 'M12 11v6m0-10v1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  check: 'm5 12 4 4L19 6',
} as const

export type IconName = keyof typeof paths

export function Icon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  )
}
