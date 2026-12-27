// KITFORGE Photo-to-Jersey — genuine local browser Canvas CV pipeline.
// No external API uploads, no hardcoded output, metadata stripped by canvas re-encode.

const ANALYSIS_SIZE = 192

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v))
}

function rgbToHex(r, g, b) {
  const to = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

function colorDist(a, b) {
  // Weighted RGB perceptual approximation
  const dr = a[0] - b[0]
  const dg = a[1] - b[1]
  const db = a[2] - b[2]
  return Math.sqrt(dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114)
}

function seededRandom(seed = 42) {
  let s = seed >>> 0
  return () => {
    s = (1664525 * s + 1013904223) >>> 0
    return s / 4294967296
  }
}

export async function sanitizeImageFile(file) {
  if (!file) throw new Error('Select an image file.')
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Only JPEG, PNG, and WebP photographs are supported.')
  }
  if (file.size > 10_000_000) {
    throw new Error('Image is too large (max 10 MB).')
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise((res, rej) => {
      img.onload = res
      img.onerror = () => rej(new Error('Could not decode image file.'))
      img.src = url
    })
    if (img.naturalWidth < 64 || img.naturalHeight < 64) {
      throw new Error('Image resolution is too small (minimum 64×64).')
    }
    const maxDim = 1280
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    // Re-encoding strips EXIF/GPS metadata automatically.
    return {
      dataUrl: canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9),
      width: canvas.width,
      height: canvas.height,
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function renderPreparedCanvas(dataUrl, { crop, rotate = 0, flipX = false, size = ANALYSIS_SIZE } = {}) {
  const img = new Image()
  await new Promise((res, rej) => {
    img.onload = res
    img.onerror = () => rej(new Error('Failed to load prepared image.'))
    img.src = dataUrl
  })
  const cx = clamp(crop?.x ?? 0.05, 0, 0.9)
  const cy = clamp(crop?.y ?? 0.05, 0, 0.9)
  const cw = clamp(crop?.w ?? 0.9, 0.1, 1 - cx)
  const ch = clamp(crop?.h ?? 0.9, 0.1, 1 - cy)
  const sx = img.naturalWidth * cx
  const sy = img.naturalHeight * cy
  const sw = img.naturalWidth * cw
  const sh = img.naturalHeight * ch

  const swap = Math.abs(rotate % 180) === 90
  const width = swap ? sh : sw
  const height = swap ? sw : sh
  const scale = size / Math.max(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.save()
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((rotate * Math.PI) / 180)
  if (flipX) ctx.scale(-1, 1)
  if (swap) {
    ctx.drawImage(img, sx, sy, sw, sh, -canvas.height / 2, -canvas.width / 2, canvas.height, canvas.width)
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, -canvas.width / 2, -canvas.height / 2, canvas.width, canvas.height)
  }
  ctx.restore()
  return canvas
}

// K-Means++ deterministic colour clustering
function kMeansColors(pixels, k = 5) {
  if (!pixels.length) return [{ rgb: [30, 41, 59], hex: '#1e293b', share: 1 }]
  const rand = seededRandom(1337)
  const sample = pixels.length > 4000 ? pixels.filter((_, i) => i % Math.ceil(pixels.length / 4000) === 0) : pixels
  const centers = [sample[Math.floor(rand() * sample.length)].slice()]

  while (centers.length < Math.min(k, sample.length)) {
    const dists = sample.map((p) => {
      let best = Infinity
      for (const c of centers) {
        const d = colorDist(p, c)
        if (d < best) best = d
      }
      return best * best
    })
    const total = dists.reduce((a, b) => a + b, 0)
    if (total === 0) break
    let r = rand() * total
    let idx = 0
    for (let i = 0; i < dists.length; i++) {
      r -= dists[i]
      if (r <= 0) {
        idx = i
        break
      }
    }
    centers.push(sample[idx].slice())
  }

  let counts = new Array(centers.length).fill(0)
  for (let iter = 0; iter < 10; iter++) {
    const sums = centers.map(() => [0, 0, 0])
    counts = new Array(centers.length).fill(0)
    for (const p of sample) {
      let best = 0
      let bestD = Infinity
      for (let i = 0; i < centers.length; i++) {
        const d = colorDist(p, centers[i])
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      counts[best]++
      sums[best][0] += p[0]
      sums[best][1] += p[1]
      sums[best][2] += p[2]
    }
    for (let i = 0; i < centers.length; i++) {
      if (counts[i] > 0) {
        centers[i] = [sums[i][0] / counts[i], sums[i][1] / counts[i], sums[i][2] / counts[i]]
      }
    }
  }

  const total = counts.reduce((a, b) => a + b, 0) || 1
  const raw = centers
    .map((rgb, i) => ({ rgb, hex: rgbToHex(rgb[0], rgb[1], rgb[2]), share: counts[i] / total }))
    .filter((c) => c.share > 0.015)
    .sort((a, b) => b.share - a.share)

  // Merge near-duplicate shades (e.g. JPEG ringing inside a solid panel)
  const merged = []
  for (const c of raw) {
    const match = merged.find((m) => colorDist(m.rgb, c.rgb) < 28)
    if (match) {
      const wsum = match.share + c.share
      match.rgb = [
        (match.rgb[0] * match.share + c.rgb[0] * c.share) / wsum,
        (match.rgb[1] * match.share + c.rgb[1] * c.share) / wsum,
        (match.rgb[2] * match.share + c.rgb[2] * c.share) / wsum,
      ]
      match.hex = rgbToHex(...match.rgb)
      match.share = wsum
    } else {
      merged.push({ ...c })
    }
  }
  return merged.sort((a, b) => b.share - a.share)
}

function medianRgb(pixels) {
  if (!pixels.length) return null
  const rs = pixels.map((p) => p[0]).sort((a, b) => a - b)
  const gs = pixels.map((p) => p[1]).sort((a, b) => a - b)
  const bs = pixels.map((p) => p[2]).sort((a, b) => a - b)
  const mid = pixels.length >> 1
  return [rs[mid], gs[mid], bs[mid]]
}

// Segment garment foreground by sampling the outer frame ring as background
function segmentGarment(imgData) {
  const { width: w, height: h, data } = imgData
  const ring = []
  const pad = Math.max(2, Math.floor(Math.min(w, h) * 0.04))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < pad || x >= w - pad || y < pad || y >= h - pad) {
        const idx = (y * w + x) * 4
        if (data[idx + 3] > 200) ring.push([data[idx], data[idx + 1], data[idx + 2]])
      }
    }
  }
  const transparentBorder = ring.length < (w * h - (w - 2 * pad) * (h - 2 * pad)) / 2
  const bgClusters = transparentBorder ? [] : kMeansColors(ring, 3)
  const mask = new Uint8Array(w * h)
  const threshold = 20
  let minX = w
  let maxX = 0
  let minY = h
  let maxY = 0
  let fgCount = 0

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4
      const rgb = [data[idx], data[idx + 1], data[idx + 2]]
      const minBgDist = Math.min(...bgClusters.map((c) => colorDist(rgb, c.rgb)))
      const isEdgeCenter = x > w * 0.12 && x < w * 0.88 && y > h * 0.08 && y < h * 0.92
      if (data[idx + 3] > 200 && (minBgDist > threshold || (isEdgeCenter && minBgDist > 14))) {
        mask[y * w + x] = 1
        fgCount++
      }
    }
  }

  // Fallback if image is tightly cropped around garment (very little background contrast)
  const coverage = fgCount / (w * h)
  if (coverage < 0.12 || coverage > 0.96) {
    mask.fill(0)
    const mx = Math.floor(w * 0.1)
    const my = Math.floor(h * 0.08)
    for (let y = my; y < h - my; y++) {
      for (let x = mx; x < w - mx; x++) {
        mask[y * w + x] = Number(data[(y * w + x) * 4 + 3] > 200)
      }
    }
    return {
      mask,
      bbox: { x: mx, y: my, w: w - mx * 2, h: h - my * 2 },
      bgClusters,
      usedFallbackCrop: true,
    }
  }

  // Keep largest connected component via iterative flood-fill (8-neighbor so tapered sleeves stay attached)
  const visited = new Uint8Array(w * h)
  let bestPixels = []
  const queue = new Int32Array(w * h)
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || visited[start]) continue
    let head = 0
    let tail = 0
    queue[tail++] = start
    visited[start] = 1
    const comp = []
    while (head < tail) {
      const cur = queue[head++]
      comp.push(cur)
      const cx = cur % w
      const cy = (cur - cx) / w
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy
        if (ny < 0 || ny >= h) continue
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const nx = cx + dx
          if (nx < 0 || nx >= w) continue
          const n = ny * w + nx
          if (mask[n] && !visited[n]) {
            visited[n] = 1
            queue[tail++] = n
          }
        }
      }
    }
    if (comp.length > bestPixels.length) bestPixels = comp
  }

  const clean = new Uint8Array(w * h)
  for (const p of bestPixels) {
    clean[p] = 1
    const x = p % w
    const y = (p - x) / w
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }

  return {
    mask: clean,
    bbox: { x: minX, y: minY, w: Math.max(1, maxX - minX + 1), h: Math.max(1, maxY - minY + 1) },
    bgClusters,
    usedFallbackCrop: false,
  }
}

function sampleRegion(imgData, mask, bbox, rx, ry, rw, rh) {
  const { width: w, data } = imgData
  const x0 = Math.max(0, Math.floor(bbox.x + bbox.w * rx))
  const x1 = Math.min(w, Math.floor(bbox.x + bbox.w * (rx + rw)))
  const y0 = Math.max(0, Math.floor(bbox.y + bbox.h * ry))
  const y1 = Math.min(imgData.height, Math.floor(bbox.y + bbox.h * (ry + rh)))
  const pixels = []
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      if (mask[y * w + x]) {
        const idx = (y * w + x) * 4
        pixels.push([data[idx], data[idx + 1], data[idx + 2]])
      }
    }
  }
  return pixels
}

// Compare RGB profiles and edge directions inside the torso, away from the silhouette.
export function classifyTorso({ width, data }, mask, bbox) {
  const x0 = Math.floor(bbox.x + bbox.w * .24)
  const x1 = Math.floor(bbox.x + bbox.w * .76)
  const y0 = Math.floor(bbox.y + bbox.h * .2)
  const y1 = Math.floor(bbox.y + bbox.h * .85)
  const bins = length => Array.from({ length }, () => [0, 0, 0, 0])
  const columns = bins(x1 - x0)
  const rows = bins(y1 - y0)
  const add = (bin, i) => {
    for (let c = 0; c < 3; c++) bin[c] += data[i + c]
    bin[3]++
  }
  let xx = 0, yy = 0, xy = 0, strong = 0, samples = 0
  for (let y = y0 + 1; y < y1 - 1; y++) {
    for (let x = x0 + 1; x < x1 - 1; x++) {
      const p = y * width + x
      if (![p, p-1, p+1, p-width, p+width].every(index => mask[index])) continue
      add(columns[x - x0], p * 4)
      add(rows[y - y0], p * 4)
      let gx2 = 0, gy2 = 0, cross = 0
      for (let c = 0; c < 3; c++) {
        const i = p * 4 + c
        const gx = data[i + 4] - data[i - 4]
        const gy = data[i + width * 4] - data[i - width * 4]
        gx2 += gx * gx
        gy2 += gy * gy
        cross += gx * gy
      }
      samples++
      if (gx2 + gy2 < 24 ** 2) continue
      strong++
      xx += gx2
      yy += gy2
      xy += cross
    }
  }
  const profile = bins => bins.filter(b => b[3] >= 3).map(([r,g,b,n]) => [r/n,g/n,b/n])
  const profiles = [profile(columns), profile(rows)]
  for (const [axis, values] of profiles.entries()) {
    if (values.length < 12) continue
    const start = medianRgb(values.slice(0, Math.ceil(values.length * .12)))
    const end = medianRgb(values.slice(-Math.ceil(values.length * .12)))
    const spread = colorDist(start, end)
    if (spread < 32) continue
    const distances = values.map(value => Math.min(colorDist(value, start), colorDist(value, end)))
    const transitions = values.reduce((count, value, i) => count + Number(i > 0 &&
      (colorDist(value, start) < colorDist(value, end)) !==
      (colorDist(values[i - 1], start) < colorDist(values[i - 1], end))), 0)
    if (transitions === 1 && distances.filter(d => d < spread * .18).length > values.length * .86) {
      const boundary = values.findIndex(value => colorDist(value, end) < colorDist(value, start))
      const [origin, span] = axis ? [.2, .65] : [.24, .52]
      return { pattern: 'Half split', primary: rgbToHex(...start), secondary: rgbToHex(...end),
        offsetX: axis ? 0 : origin + span * boundary / values.length - .5,
        offsetY: axis ? origin + span * boundary / values.length - .5 : 0, angle: axis ? 90 : 0 }
    }
    const residual = values.reduce((sum, value, i) => {
      const t = clamp((i / (values.length - 1) - .055) / .89)
      return sum + colorDist(value, start.map((n,c) => n + (end[c]-n)*t))
    }, 0) / values.length
    if (strong / samples < .025 && residual < spread * .14) {
      return { pattern: 'Gradient', primary: rgbToHex(...start), secondary: rgbToHex(...end),
        gradient: { strength: 1, fade: rgbToHex(...end), direction: axis ? 90 : 0 } }
    }
  }
  if (!samples || strong / samples < .006) return { pattern: 'Solid' }
  const coherence = Math.hypot(xx - yy, 2 * xy) / (xx + yy)
  if (coherence < .64) return { pattern: 'Geometric' }

  // The principal RGB gradient is normal to the printed stripes.
  const normal = Math.atan2(2 * xy, xx - yy) / 2
  const angle = Math.atan2(Math.sin(normal) * bbox.h, Math.cos(normal) * bbox.w) * 180 / Math.PI
  const axis = Math.abs(angle) < 17 ? 0 : Math.abs(angle) > 73 ? 1 : -1
  if (axis === -1) return { pattern: 'Diagonal stripes', angle: angle + 38 }

  const values = profiles[axis]
  const ends = values.slice(1).flatMap((value, index) =>
    colorDist(value, values[index]) > 16 ? [index / values.length] : [])
  // Two edges per stripe. Scale the existing repeated preset using the measured spacing.
  const span = axis === 0 ? .52 : .65
  const scale = ends.length >= 3
    ? clamp((ends.at(-1) - ends[0]) * span * 2 / (ends.length - 1) / (87 / 512), .35, 2.5)
    : 1
  return { pattern: axis === 0 ? 'Vertical stripes' : 'Horizontal stripes', scale }
}

// Detect a high-contrast compact crest/logo region on the upper chest
function extractChestLogoCandidate(canvas, mask, bbox, primaryRgb) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const { width: w, data } = imgData
  // Check both viewer-left and viewer-right upper chest pockets
  const pockets = [
    { name: 'Right chest', side: 'front', x: 0.25, y: 0.22, w: 0.19, h: 0.18, placeX: 0.32, placeY: 0.3 },
    { name: 'Left chest', side: 'front', x: 0.56, y: 0.22, w: 0.19, h: 0.18, placeX: 0.68, placeY: 0.3 },
  ]
  let best = null
  for (const pk of pockets) {
    const x0 = Math.floor(bbox.x + bbox.w * pk.x)
    const y0 = Math.floor(bbox.y + bbox.h * pk.y)
    const pw = Math.max(8, Math.floor(bbox.w * pk.w))
    const ph = Math.max(8, Math.floor(bbox.h * pk.h))
    let contrastCount = 0
    let total = 0
    for (let y = y0; y < Math.min(canvas.height, y0 + ph); y++) {
      for (let x = x0; x < Math.min(w, x0 + pw); x++) {
        if (!mask[y * w + x]) continue
        const idx = (y * w + x) * 4
        const d = colorDist([data[idx], data[idx + 1], data[idx + 2]], primaryRgb)
        if (d > 65) contrastCount++
        total++
      }
    }
    const density = total ? contrastCount / total : 0
    if (density >= 0.08 && density <= 0.62) {
      if (!best || density > best.density) {
        best = { ...pk, x0, y0, pw, ph, density }
      }
    }
  }
  if (!best) return null

  const out = document.createElement('canvas')
  out.width = best.pw
  out.height = best.ph
  const octx = out.getContext('2d')
  const crop = ctx.getImageData(best.x0, best.y0, best.pw, best.ph)
  for (let i = 0; i < crop.data.length; i += 4) {
    const d = colorDist([crop.data[i], crop.data[i + 1], crop.data[i + 2]], primaryRgb)
    if (d < 42) crop.data[i + 3] = 0
  }
  octx.putImageData(crop, 0, 0)
  return {
    name: best.name,
    src: out.toDataURL('image/png'),
    side: best.side,
    x: best.placeX,
    y: best.placeY,
    size: 0.16,
    rotation: 0,
  }
}

export async function analyzeJerseyPhoto(dataUrl, options = {}) {
  const canvas = await renderPreparedCanvas(dataUrl, options)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)

  const seg = segmentGarment(imgData)
  const torsoPixels = sampleRegion(imgData, seg.mask, seg.bbox, 0.24, 0.2, 0.52, 0.65)
  const collarPixels = sampleRegion(imgData, seg.mask, seg.bbox, 0.34, 0.02, 0.32, 0.12)
  const leftSleevePixels = sampleRegion(imgData, seg.mask, seg.bbox, 0.0, 0.16, 0.2, 0.28)
  const rightSleevePixels = sampleRegion(imgData, seg.mask, seg.bbox, 0.8, 0.16, 0.2, 0.28)

  const allFg = torsoPixels.length ? torsoPixels : sampleRegion(imgData, seg.mask, seg.bbox, 0.15, 0.1, 0.7, 0.8)
  const palette = kMeansColors(allFg, 5)
  let primary = palette[0]?.hex || '#17365e'
  let secondary = palette[1]?.hex || palette[0]?.hex || '#ffffff'
  const accent = palette[2]?.hex || secondary

  const detected = classifyTorso(imgData, seg.mask, seg.bbox)
  primary = detected.primary || primary
  secondary = detected.secondary || secondary
  const collarRgb = medianRgb(collarPixels)
  const leftRgb = leftSleevePixels.length >= 20 ? medianRgb(leftSleevePixels) : null
  const rightRgb = rightSleevePixels.length >= 20 ? medianRgb(rightSleevePixels) : null

  const notBg = (rgb) => rgb && Math.min(...seg.bgClusters.map((c) => colorDist(rgb, c.rgb))) > 26
  const collarHex = notBg(collarRgb) ? rgbToHex(...collarRgb) : secondary
  // Historical UV keys reflect camera-left in front view.
  const camLeftSleeve = notBg(leftRgb) ? rgbToHex(...leftRgb) : primary
  const camRightSleeve = notBg(rightRgb) ? rgbToHex(...rightRgb) : primary
  const cuffHex = collarHex

  const logoCandidate = options.side === 'back' || detected.pattern !== 'Solid' ? null
    : extractChestLogoCandidate(canvas, seg.mask, seg.bbox, palette[0]?.rgb || [23, 54, 94])

  // Overlay preview with detected bounding box
  const overlay = document.createElement('canvas')
  overlay.width = canvas.width
  overlay.height = canvas.height
  const octx = overlay.getContext('2d')
  octx.drawImage(canvas, 0, 0)
  octx.strokeStyle = '#c6ff00'
  octx.lineWidth = 2
  octx.strokeRect(seg.bbox.x, seg.bbox.y, seg.bbox.w, seg.bbox.h)

  const warnings = []
  if (seg.usedFallbackCrop) warnings.push('Background contrast was low — verify crop tightly around the garment.')
  if (detected.pattern === 'Geometric') warnings.push('Mixed graphic directions detected. Choose the closest editable preset.')
  if (logoCandidate) warnings.push(`Possible crest detected on ${logoCandidate.name.toLowerCase()} — confirm or remove before applying.`)

  return {
    overlayUrl: overlay.toDataURL('image/png'),
    palette,
    primary,
    secondary,
    accent,
    collar: collarHex,
    cuff: cuffHex,
    leftSleeve: camLeftSleeve,
    rightSleeve: camRightSleeve,
    pattern: detected.pattern,
    gradient: detected.gradient,
    scale: detected.scale,
    angle: detected.angle,
    offsetX: detected.offsetX,
    offsetY: detected.offsetY,
    logoCandidate,
    warnings,
  }
}

export function buildConfigFromAnalysis(baseConfig, front, back, backMode = 'copy-front', includeLogo = false) {
  const style = (photo, base = photo.primary, pattern = photo.pattern) => ({
    base, pattern, ink: photo.secondary, accent: photo.accent, panel: photo.secondary,
    fade: photo.gradient?.fade || photo.secondary || '#151b22',
    enabled: pattern !== 'Solid' && pattern !== 'Gradient',
    scale: photo.scale ?? 1, angle: photo.angle ?? 0, offsetX: photo.offsetX ?? 0, offsetY: photo.offsetY ?? 0,
    flipX: false, flipY: false, opacity: 1,
    gradient: pattern === 'Gradient' ? photo.gradient?.strength ?? 1 : 0,
    direction: photo.gradient?.direction ?? 90,
  })
  const rear = back || (backMode === 'copy-front' ? front : { ...front, pattern: 'Solid' })
  const zones = {
    ...(baseConfig.zones || {}),
    front: style(front),
    back: style(rear),
    'left sleeve': style(front, front.leftSleeve, 'Solid'),
    'right sleeve': style(front, front.rightSleeve, 'Solid'),
    collar: style(front, front.collar, 'Solid'),
    cuff: style(front, front.cuff, 'Solid'),
  }
  const links = { ...baseConfig.links }
  for (const key of Object.keys(zones)) {
    if (['front', 'back', 'left sleeve', 'right sleeve'].includes(key)) delete links[key]
  }

  const logos = [...(baseConfig.logos || [])]
  if (includeLogo && front.logoCandidate && logos.length < 5) {
    logos.push({
      src: front.logoCandidate.src,
      side: front.logoCandidate.side,
      x: front.logoCandidate.x,
      y: front.logoCandidate.y,
      size: front.logoCandidate.size,
      rotation: 0,
    })
  }

  return {
    ...baseConfig,
    schemaVersion: 2,
    primary: front.primary,
    secondary: front.secondary,
    accent: front.accent,
    collar: front.collar,
    cuff: front.cuff,
    sleeve: front.leftSleeve,
    panel: front.secondary,
    frontInk: front.secondary,
    backInk: back ? back.secondary : front.secondary,
    front: front.pattern,
    back: rear.pattern,
    frontTile: '',
    backTile: '',
    gradientStrength: front.gradient?.strength || 0,
    gradientColor: front.gradient?.fade || '#151b22',
    zones,
    links,
    logos,
    meta: {
      ...(baseConfig.meta || {}),
      source: 'photo-to-jersey',
      backMode: back ? 'photo' : backMode,
    },
  }
}
