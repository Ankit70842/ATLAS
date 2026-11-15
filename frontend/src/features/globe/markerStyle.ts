import {
  Cartesian2,
  Color,
  DistanceDisplayCondition,
  LabelStyle,
  NearFarScalar,
} from 'cesium'

// Keep far markers readable without letting them dominate a global view.
export const markerScale = () => new NearFarScalar(1500, 1.1, 20000000, 0.75)
export const selectionLabel = () => ({
  show: false,
  font: 'bold 12px sans-serif',
  fillColor: Color.WHITE,
  outlineColor: Color.BLACK,
  outlineWidth: 3,
  style: LabelStyle.FILL_AND_OUTLINE,
  showBackground: true,
  backgroundColor: Color.fromCssColorString('#081321').withAlpha(0.9),
  pixelOffset: new Cartesian2(0, -24),
  distanceDisplayCondition: new DistanceDisplayCondition(0, 30000000),
})
