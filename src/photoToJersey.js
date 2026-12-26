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

function luminance(r, g, b) {
  return r * 0.299 + g * 0.587 + b * 0.114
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
      dataUrl: canvas.toDataURL('image/jpeg', 0.9),
      width: canvas.width,
      height: canvas.height,
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function renderPreparedCanvas(dataUrl, { crop, rotate = 0, flipX = false } = {}) {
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
  const targetW = ANALYSIS_SIZE
  const targetH = Math.round(ANALYSIS_SIZE * (swap ? sw / sh : sh / sw))
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = Math.max(96, Math.min(280, targetH))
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
        ring.push([data[idx], data[idx + 1], data[idx + 2]])
      }
    }
  }
  const bgClusters = kMeansColors(ring, 3)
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
      if (minBgDist > threshold || (isEdgeCenter && minBgDist > 14)) {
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
        mask[y * w + x] = 1
      }
    }
    return {
      mask,
      bbox: { x: mx, y: my, w: w - mx * 2, h: h - my * 2 },
      bgClusters,
      bgConfidence: coverage < 0.12 ? 0.35 : 0.45,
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
    bgConfidence: clamp(0.55 + Math.min(0.4, (bestPixels.length / (w * h)) * 0.65), 0.35, 0.92),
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

// Compute Sobel orientation energy & projection variances inside torso to classify pattern
function analyzePatternAndGradient(imgData, mask, bbox, palette) {
  const { width: w, data } = imgData
  const x0 = Math.floor(bbox.x + bbox.w * 0.24)
  const x1 = Math.floor(bbox.x + bbox.w * 0.76)
  const y0 = Math.floor(bbox.y + bbox.h * 0.2)
  const y1 = Math.floor(bbox.y + bbox.h * 0.85)
  const rw = Math.max(8, x1 - x0)
  const rh = Math.max(8, y1 - y0)

  const colSum = new Float32Array(rw)
  const colCnt = new Float32Array(rw)
  const rowSum = new Float32Array(rh)
  const rowCnt = new Float32Array(rh)
  const rowR = new Float32Array(rh)
  const rowG = new Float32Array(rh)
  const rowB = new Float32Array(rh)

  let gxEnergy = 0
  let gyEnergy = 0
  let diagPEnergy = 0
  let diagNEnergy = 0
  let samples = 0

  const lumAt = (x, y) => {
    const idx = (y * w + x) * 4
    return luminance(data[idx], data[idx + 1], data[idx + 2])
  }

  for (let y = y0 + 1; y < y1 - 1; y++) {
    for (let x = x0 + 1; x < x1 - 1; x++) {
      if (!mask[y * w + x]) continue
      const idx = (y * w + x) * 4
      const l = lumAt(x, y)
      colSum[x - x0] += l
      colCnt[x - x0]++
      rowSum[y - y0] += l
      rowR[y - y0] += data[idx]
      rowG[y - y0] += data[idx + 1]
      rowB[y - y0] += data[idx + 2]
      rowCnt[y - y0]++

      const gx = lumAt(x + 1, y) - lumAt(x - 1, y)
      const gy = lumAt(x, y + 1) - lumAt(x, y - 1)
      const dp = lumAt(x + 1, y + 1) - lumAt(x - 1, y - 1)
      const dn = lumAt(x + 1, y - 1) - lumAt(x - 1, y + 1)
      gxEnergy += Math.abs(gx)
      gyEnergy += Math.abs(gy)
      diagPEnergy += Math.abs(dp)
      diagNEnergy += Math.abs(dn)
      samples++
    }
  }

  const variance = (sum, cnt) => {
    const vals = []
    for (let i = 0; i < sum.length; i++) if (cnt[i] > 2) vals.push(sum[i] / cnt[i])
    if (vals.length < 4) return 0
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length
    return vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length
  }

  const vVar = variance(colSum, colCnt)
  const hVar = variance(rowSum, rowCnt)
  const avgEdge = samples ? (gxEnergy + gyEnergy) / (samples * 2) : 0
  const maxContrast = palette.length >= 2 ? colorDist(palette[0].rgb, palette[1].rgb) : 0

  // Linear gradient detection (top 20% vs bottom 20% median RGB)
  const topSlice = []
  const botSlice = []
  for (let y = 0; y < Math.floor(rh * 0.22); y++) {
    if (rowCnt[y] > 2) topSlice.push([rowR[y] / rowCnt[y], rowG[y] / rowCnt[y], rowB[y] / rowCnt[y]])
  }
  for (let y = Math.floor(rh * 0.78); y < rh; y++) {
    if (rowCnt[y] > 2) botSlice.push([rowR[y] / rowCnt[y], rowG[y] / rowCnt[y], rowB[y] / rowCnt[y]])
  }
  const topCol = medianRgb(topSlice)
  const botCol = medianRgb(botSlice)
  const gradDelta = topCol && botCol ? colorDist(topCol, botCol) : 0

  // Left vs right half mean luminance check for Half split
  const leftAvg = colSum.slice(0, Math.floor(rw / 2)).reduce((a, b) => a + b, 0) / Math.max(1, colCnt.slice(0, Math.floor(rw / 2)).reduce((a, b) => a + b, 0))
  const rightAvg = colSum.slice(Math.floor(rw / 2)).reduce((a, b) => a + b, 0) / Math.max(1, colCnt.slice(Math.floor(rw / 2)).reduce((a, b) => a + b, 0))
  const splitDiff = Math.abs(leftAvg - rightAvg)

  let pattern = 'Solid'
  let confidence = 0.72
  let gradient = null
  const reasons = []

  if (maxContrast < 22 && avgEdge < 7) {
    pattern = 'Solid'
    confidence = 0.85
    reasons.push('Low torso colour variance')
  } else if (gradDelta > 44 && avgEdge < 15 && vVar < hVar * 1.4) {
    pattern = 'Gradient'
    confidence = 0.76
    gradient = { strength: clamp(gradDelta / 120, 0.35, 0.92), fade: rgbToHex(...botCol), direction: 90 }
    reasons.push(`Vertical colour shift (${Math.round(gradDelta)} Δ)`)
  } else if (splitDiff > 42 && vVar > hVar * 1.8) {
    pattern = 'Half split'
    confidence = 0.68
    reasons.push('Strong left/right luminance split')
  } else if (diagPEnergy > Math.max(gxEnergy, gyEnergy) * 0.95 || diagNEnergy > Math.max(gxEnergy, gyEnergy) * 0.95) {
    pattern = avgEdge > 16 ? 'Football sash' : 'Diagonal stripes'
    confidence = 0.66
    reasons.push('Diagonal gradient energy dominates')
  } else if (vVar > hVar * 1.65 && vVar > 220) {
    pattern = gxEnergy > gyEnergy * 1.3 && avgEdge > 18 ? 'Pinstripes' : 'Vertical stripes'
    confidence = 0.71
    reasons.push('High column-to-column luminance variance')
  } else if (hVar > vVar * 1.65 && hVar > 220) {
    pattern = hVar > 700 ? 'Colour block' : 'Horizontal stripes'
    confidence = 0.69
    reasons.push('High row-to-row luminance variance')
  } else if (avgEdge > 18) {
    pattern = 'Geometric'
    confidence = 0.48
    reasons.push('Complex texture/edge density — review suggested pattern')
  } else {
    pattern = 'Minimal'
    confidence = 0.56
    reasons.push('Subtle secondary accents detected')
  }

  return {
    pattern,
    confidence,
    gradient,
    reasons,
    metrics: {
      vVar: Math.round(vVar),
      hVar: Math.round(hVar),
      avgEdge: Math.round(avgEdge * 10) / 10,
      gradDelta: Math.round(gradDelta),
      diagRatio: Math.round((Math.max(diagPEnergy, diagNEnergy) / Math.max(1, gxEnergy + gyEnergy)) * 100) / 100,
    },
  }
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
    confidence: clamp(0.45 + best.density, 0.45, 0.72),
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
  const hemPixels = sampleRegion(imgData, seg.mask, seg.bbox, 0.25, 0.88, 0.5, 0.1)

  const allFg = torsoPixels.length ? torsoPixels : sampleRegion(imgData, seg.mask, seg.bbox, 0.15, 0.1, 0.7, 0.8)
  const palette = kMeansColors(allFg, 5)
  const primary = palette[0]?.hex || '#17365e'
  const secondary = palette[1]?.hex || palette[0]?.hex || '#ffffff'
  const accent = palette[2]?.hex || secondary

  const collarRgb = medianRgb(collarPixels)
  const leftRgb = leftSleevePixels.length >= 20 ? medianRgb(leftSleevePixels) : null
  const rightRgb = rightSleevePixels.length >= 20 ? medianRgb(rightSleevePixels) : null
  const hemRgb = hemPixels.length >= 20 ? medianRgb(hemPixels) : null

  const notBg = (rgb) => rgb && Math.min(...seg.bgClusters.map((c) => colorDist(rgb, c.rgb))) > 26
  const collarHex = notBg(collarRgb) ? rgbToHex(...collarRgb) : secondary
  // Historical UV keys reflect camera-left in front view.
  const camLeftSleeve = notBg(leftRgb) ? rgbToHex(...leftRgb) : primary
  const camRightSleeve = notBg(rightRgb) ? rgbToHex(...rightRgb) : primary
  const cuffHex = notBg(hemRgb) ? rgbToHex(...hemRgb) : collarHex

  const patternAnalysis = analyzePatternAndGradient(imgData, seg.mask, seg.bbox, palette)
  const logoCandidate = options.side === 'back' ? null : extractChestLogoCandidate(canvas, seg.mask, seg.bbox, palette[0]?.rgb || [23, 54, 94])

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
  if (patternAnalysis.confidence < 0.6) warnings.push('Pattern was complex — choose a closer preset manually if needed.')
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
    pattern: patternAnalysis.pattern,
    gradient: patternAnalysis.gradient,
    patternReasons: patternAnalysis.reasons,
    metrics: patternAnalysis.metrics,
    logoCandidate,
    confidence: Math.round(((seg.bgConfidence + patternAnalysis.confidence) / 2) * 100) / 100,
    warnings,
  }
}

export function buildConfigFromAnalysis(baseConfig, front, back, backMode = 'copy-front', includeLogo = false) {
  const zones = {
    ...(baseConfig.zones || {}),
    front: {
      base: front.primary,
      ink: front.secondary,
      accent: front.accent,
      panel: front.secondary,
      fade: front.gradient?.fade || '#151b22',
      pattern: front.pattern,
      enabled: front.pattern !== 'Solid',
      scale: 1,
      angle: 0,
      offsetX: 0,
      offsetY: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      gradient: front.gradient?.strength || 0,
      direction: front.gradient?.direction || 90,
    },
    'left sleeve': {
      base: front.leftSleeve,
      ink: front.secondary,
      accent: front.accent,
      panel: front.secondary,
      fade: '#151b22',
      pattern: 'Solid',
      enabled: false,
      scale: 1,
      angle: 0,
      offsetX: 0,
      offsetY: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      gradient: 0,
      direction: 90,
    },
    'right sleeve': {
      base: front.rightSleeve,
      ink: front.secondary,
      accent: front.accent,
      panel: front.secondary,
      fade: '#151b22',
      pattern: 'Solid',
      enabled: false,
      scale: 1,
      angle: 0,
      offsetX: 0,
      offsetY: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      gradient: 0,
      direction: 90,
    },
    collar: {
      base: front.collar,
      ink: front.accent,
      accent: front.accent,
      panel: front.secondary,
      fade: '#151b22',
      pattern: 'Solid',
      enabled: false,
      scale: 1,
      angle: 0,
      offsetX: 0,
      offsetY: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      gradient: 0,
      direction: 90,
    },
  }

  if (back) {
    zones.back = {
      ...zones.front,
      base: back.primary,
      ink: back.secondary,
      accent: back.accent,
      panel: back.secondary,
      fade: back.gradient?.fade || '#151b22',
      pattern: back.pattern,
      enabled: back.pattern !== 'Solid',
      gradient: back.gradient?.strength || 0,
      direction: back.gradient?.direction || 90,
    }
  } else if (backMode === 'copy-front') {
    zones.back = { ...zones.front }
  } else {
    zones.back = { ...zones.front, pattern: 'Solid', enabled: false, gradient: 0 }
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
    back: back ? back.pattern : backMode === 'copy-front' ? front.pattern : 'Solid',
    frontTile: '',
    backTile: '',
    gradientStrength: front.gradient?.strength || 0,
    gradientColor: front.gradient?.fade || '#151b22',
    zones,
    logos,
    meta: {
      ...(baseConfig.meta || {}),
      source: 'photo-to-jersey',
      backMode: back ? 'photo' : backMode,
      confidence: String(front.confidence),
    },
  }
}
