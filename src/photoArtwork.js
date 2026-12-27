import { renderPreparedCanvas } from './photoToJersey.js'

export const artworkPanels = ['front', 'back', 'left sleeve', 'right sleeve']
export const artworkDefaults = { scale: 1, angle: 0, offsetX: 0, offsetY: 0, flipX: false, flipY: false }
const MAX_IMAGE_LENGTH = 160000
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value))

// Grow background only from the photo edges. Printed areas matching the backdrop
// remain intact when surrounded by fabric.
export function findPhotoFabric({ data, width, height }) {
  const mask = new Uint8Array(width * height).fill(1)
  const rgb = index => data.subarray(index * 4, index * 4 + 3)
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const corners = [0, width - 1, width * (height - 1), width * height - 1]
  const backgrounds = corners.map(rgb)
  const transparent = corners.filter(i => data[i * 4 + 3] < 128).length >= 2
  const consistent = backgrounds.every(color => distance(color, backgrounds[0]) < 52)
  const queue = new Int32Array(mask.length)
  let head = 0, tail = 0
  function visit(index) {
    if (!mask[index]) return
    if (data[index * 4 + 3] > 128 && (transparent ||
      !consistent || !backgrounds.some(bg => distance(bg, rgb(index)) < 39))) return
    mask[index] = 0
    queue[tail++] = index
  }
  for (let x = 0; x < width; x++) {
    visit(x)
    visit((height - 1) * width + x)
  }
  for (let y = 1; y < height - 1; y++) {
    visit(y * width)
    visit((y + 1) * width - 1)
  }
  while (head < tail) {
    const index = queue[head++]
    if (index % width > 0) visit(index - 1)
    if (index % width < width - 1) visit(index + 1)
    if (index >= width) visit(index - width)
    if (index < mask.length - width) visit(index + width)
  }
  let left = width, right = 0, top = height, bottom = 0
  for (let i = 0; i < mask.length; i++) {
    if (data[i * 4 + 3] < 128) mask[i] = 0
    if (!mask[i]) continue
    const x = i % width, y = Math.floor(i / width)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  const reliable = tail > mask.length * .07 && tail < mask.length * .93 && bottom - top > height * .15
  const bounds = reliable
    ? { left: left / width, right: right / width, top: top / height, bottom: bottom / height }
    : { left: .12, right: .88, top: .10, bottom: .90 }
  const middle = (bounds.left + bounds.right) / 2
  const span = bounds.right - bounds.left
  const length = bounds.bottom - bounds.top
  // The lower body width is a better torso estimate than the full sleeve span.
  const widths = [.58, .67, .81, .90].map(fraction => {
    const row = Math.floor((bounds.top + length * fraction) * height)
    let x0 = Math.round(middle * width), x1 = x0
    while (x0 > 0 && mask[row * width + x0 - 1]) x0--
    while (x1 < width - 1 && mask[row * width + x1 + 1]) x1++
    return { left: x0 / width, right: x1 / width, fraction }
  })
  const measured = reliable && widths.every(row => row.right - row.left > span * .27)
  const [high1, high2, low1, low2] = widths
  function edge(key, fallback, fraction) {
    if (!measured) return fallback
    const upper = (high1[key]+high2[key])/2
    const lower = (low1[key]+low2[key])/2
    const slope = clamp((lower-upper)/.23, -.20*span, .20*span)
    return clamp(lower + slope*(fraction-.855), bounds.left, bounds.right)
  }
  const lt = edge('left', middle-.29*span, .035), rt = edge('right', middle+.29*span, .035)
  const lb = edge('left', middle-.29*span, .995), rb = edge('right', middle+.29*span, .995)
  const t = bounds.top + .035 * length
  const b = bounds.bottom - .005 * length
  const body = [[lt, t], [rt, t], [rb, b], [lb, b]]
  const upper = bounds.top + .13 * length
  const lower = bounds.top + .40 * length
  return { mask, reliable, body, sleeves: {
    'left sleeve': [[bounds.left, upper], [lt, t], [edge('left', lt, .40), lower], [bounds.left + span * .07, lower]],
    'right sleeve': [[rt, t], [bounds.right, upper], [bounds.right - span * .07, lower], [edge('right', rt, .40), lower]],
  } }
}

export async function prepareArtworkPhoto(dataUrl, options) {
  const canvas = await renderPreparedCanvas(dataUrl, { crop: { x: 0, y: 0, w: 1, h: 1 }, ...options, size: 768 })
  const source = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height)
  return { source, url: canvas.toDataURL(), ...findPhotoFabric(source) }
}

export function isArtworkQuad(points) {
  if (!points || points.length !== 4) return false
  return points.every(([x,y], i) => {
    const [nx,ny] = points[(i+1) % 4]
    const [tx,ty] = points[(i+2) % 4]
    return (nx-x)*(ty-ny)-(ny-y)*(tx-nx) > .001
  })
}

// Map a unit square onto four corners with a projective transform. This straightens
// planar graphics photographed at an angle and keeps straight lines straight.
export function photoProjection(points) {
  if (!isArtworkQuad(points)) throw new Error('Place the four corners in order around the fabric.')
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = points
  const dx1 = x1-x2, dx2 = x3-x2, dx3 = x0-x1+x2-x3
  const dy1 = y1-y2, dy2 = y3-y2, dy3 = y0-y1+y2-y3
  const determinant = dx1*dy2-dx2*dy1
  const g = (dx3*dy2-dx2*dy3)/determinant
  const h = (dx1*dy3-dx3*dy1)/determinant
  return (u,v) => {
    const w = g*u+h*v+1
    return [((x1-x0+g*x1)*u+(x3-x0+h*x3)*v+x0)/w,
      ((y1-y0+g*y1)*u+(y3-y0+h*y3)*v+y0)/w]
  }
}

function fabricColour(photo, points, x0 = .08, y0 = .08, x1 = .92, y1 = .92) {
  if (!photo.reliable || !isArtworkQuad(points)) return null
  const project = photoProjection(points)
  const { width, height, data } = photo.source
  const bins = new Map()
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 32; col++) {
      const [u,v] = project(x0+(x1-x0)*(col+.5)/32, y0+(y1-y0)*(row+.5)/32)
      const index = Math.round(clamp(v)*(height-1))*width + Math.round(clamp(u)*(width-1))
      if (!photo.mask[index]) continue
      const [r,g,b] = data.subarray(index*4,index*4+3)
      const key = (r>>5)*64+(g>>5)*8+(b>>5)
      const bin = bins.get(key) || [0,0,0,0]
      bin[0] += r
      bin[1] += g
      bin[2] += b
      bin[3]++
      bins.set(key, bin)
    }
  }
  const strongest = [...bins.values()].sort((a,b) => b[3]-a[3])[0]
  if (!strongest || strongest[3] < 30) return null
  return '#' + strongest.slice(0,3).map(value => Math.round(value / strongest[3]).toString(16).padStart(2,'0')).join('')
}

export function photoBaseColours(photo, fallback) {
  const primary = fabricColour(photo, photo.body) || fallback.primary
  const collar = fabricColour(photo, photo.body, .36, .035, .64, .13) || primary
  return {
    primary, collar, cuff: collar,
    leftSleeve: fabricColour(photo, photo.sleeves['left sleeve']) || primary,
    rightSleeve: fabricColour(photo, photo.sleeves['right sleeve']) || primary,
  }
}

export function encodeArtwork(canvas) {
  let source = canvas
  for (let pass = 0; pass < 5; pass++) {
    for (const quality of [.91, .82, .70]) {
      const url = source.toDataURL('image/webp', quality)
      if (url.length <= MAX_IMAGE_LENGTH) return url
      if (url.startsWith('data:image/png')) break
    }
    const reduced = document.createElement('canvas')
    reduced.width = Math.round(source.width * .75)
    reduced.height = Math.round(source.height * .75)
    reduced.getContext('2d').drawImage(source, 0, 0, reduced.width, reduced.height)
    source = reduced
  }
  throw new Error('Artwork could not fit in a saved design. Try a tighter crop.')
}

export function extractPhotoPanel(photo, points, panel, { manual = false, liftShadows = false } = {}) {
  if (!photo.reliable && !manual) throw new Error('Confirm an outline inside the fabric before transferring this panel.')
  const project = photoProjection(points)
  const sleeve = panel.endsWith('sleeve')
  const canvas = document.createElement('canvas')
  canvas.width = sleeve ? 384 : 480
  canvas.height = sleeve ? 320 : 640
  const ctx = canvas.getContext('2d')
  const pixels = ctx.createImageData(canvas.width, canvas.height)
  const { width, height, data } = photo.source
  let visiblePixels = 0
  for (let y = 0; y < canvas.height; y++) {
    const v = (y+.5)/canvas.height
    for (let x = 0; x < canvas.width; x++) {
      const u = (x+.5)/canvas.width
      // Sleeve UVs wrap around the arm. Place the front photo on the visible
      // half only, with a small fade where the photographed surface ends.
      const left = panel === 'left sleeve'
      const wrap = left ? 2*u-1 : 1-2*u
      if (sleeve && wrap < 0) continue
      const [sx, sy] = sleeve ? project(left ? 1-v : v, wrap) : project(u,v)
      const index = Math.round(clamp(sy) * (height-1)) * width + Math.round(clamp(sx) * (width-1))
      if ((!manual && !photo.mask[index]) || data[index*4+3] < 128) continue
      const dest = (y * canvas.width + x)*4
      const sample = index*4
      const shade = liftShadows ? 1 + .17 * (1 - Math.max(data[sample],data[sample+1],data[sample+2])/255) : 1
      for (let channel = 0; channel < 3; channel++) pixels.data[dest+channel] = data[sample+channel]*shade
      pixels.data[dest+3] = sleeve ? 255 * clamp(Math.min(wrap,1-wrap)*24) : data[sample+3]
      visiblePixels++
    }
  }
  if (visiblePixels < canvas.width * canvas.height * .12) throw new Error('The selected panel contains too little visible fabric. Adjust the outline.')
  ctx.putImageData(pixels, 0, 0)
  return { src: encodeArtwork(canvas), ...artworkDefaults }
}
