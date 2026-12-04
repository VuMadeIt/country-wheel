export const FRAME_W = 1080
export const FRAME_H = 1920

// Three shades of kraft cardboard alternate around the wheel.
export const SLICE_TONES = ['#c99a63', '#b88651', '#d6ad78']
export const RIM_TONE = '#9c6d3c'
export const POINTER_TONE = '#e04a33'
export const EDGE = 'rgba(120, 95, 60, 0.55)'

// Sized for the full list so each slice is ~215px wide at the rim when zoomed in.
export const WHEEL_R = 6800
export const FLAG_W = 160
export const FLAG_R = WHEEL_R - 150

// Instagram covers roughly the bottom 22% and a column on the right, so the
// pointer sits a little left of centre and well above the caption area.
export const CAMERA_FAR = { scale: 470 / WHEEL_R, topX: FRAME_W / 2, topY: 860 }
export const CAMERA_NEAR = { scale: 1, topX: 500, topY: 1010 }

// Index into SLICE_TONES for each slice, never repeating next to itself (including the wrap).
export function sliceTones(n: number): number[] {
  const k = SLICE_TONES.length
  const out = Array.from({ length: n }, (_, i) => i % k)
  if (n > 1 && out[n - 1] === out[0]) {
    out[n - 1] = [...Array(k).keys()].find((c) => c !== out[0] && c !== out[n - 2])!
  }
  return out
}
export const INK = '#1d1d22'
