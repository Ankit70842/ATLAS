import type { IconName } from '../../components/Icon'

export const layers: { name: string; icon: IconName; description: string }[] = [
  {
    name: 'Aviation',
    icon: 'plane',
    description: 'Public aircraft positions and flight information.',
  },
  {
    name: 'Maritime',
    icon: 'ship',
    description: 'Optional vessel positions and maritime context.',
  },
  {
    name: 'Satellites',
    icon: 'satellite',
    description: 'Orbital positions and satellite information.',
  },
  {
    name: 'Weather',
    icon: 'weather',
    description: 'Weather conditions and atmospheric layers.',
  },
  {
    name: 'Earthquakes',
    icon: 'seismic',
    description: 'Seismic events and earthquake information.',
  },
]
