// KITFORGE sportswear pattern library — 64+ distinct procedural vector patterns.
// All coordinates use the 512×512 logical garment panel space and deterministic PRNG.

const N = 512

export const categories = {
  Minimal: [
    'Solid',
    'Minimal',
    'Pinstripes',
    'Micro stripes',
    'Twin band',
    'Split hem',
    'Dot matrix',
    'Corner slash',
  ],
  Classic: [
    'Classic stripes',
    'Vertical stripes',
    'Horizontal stripes',
    'Hoops',
    'Center stripe',
    'Double sash',
    'Triple bar',
    'Retro',
  ],
  Modern: [
    'Half split',
    'Quarter block',
    'Colour block',
    'Diagonal split',
    'Asymmetric wrap',
    'Pixel',
    'Digital camouflage',
    'Camouflage',
  ],
  Geometric: [
    'Geometric',
    'Honeycomb',
    'Hexagonal',
    'Diamond',
    'Angular',
    'Isometric cubes',
    'Argyle',
    'Triangle mosaic',
    'Crosshatch',
  ],
  Dynamic: [
    'Diagonal stripes',
    'Chevron',
    'Lightning',
    'Twin bolt',
    'Wave',
    'Abstract',
    'Brushstroke',
    'Splatter',
    'Dynamic curves',
    'Speed lines',
    'Kinetic rays',
    'Soundwave',
    'Shatter',
  ],
  Gradient: [
    'Gradient',
    'Horizon fade',
    'Radial pulse',
    'Halftone dots',
    'Halftone fade',
    'Line halftone',
    'Dusk bands',
  ],
  Performance: [
    'Performance panels',
    'Racing',
    'Side panels',
    'Shoulder panels',
    'Topographic lines',
    'Carbon weave',
    'Mesh vent',
    'Aero slash',
  ],
  'Sport Pro': [
    'Breakaway',
    'Cricket wing',
    'Cricket band',
    'Football sash',
    'Football hoops pro',
    'Basketball arc',
    'Basketball flame',
    'Racing chequer',
  ],
}

export const allPatterns = [...new Set(Object.values(categories).flat())]

function seeded(seedInit) {
  let seed = seedInit >>> 0
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function hashName(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function poly(ctx, color, pts) {
  ctx.fillStyle = color
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
  ctx.fill()
}

function strokePoly(ctx, color, width, pts, close = false) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  if (close) ctx.closePath()
  ctx.stroke()
}

export function extraPattern(ctx, name, d) {
  const s = d.secondary
  const a = d.accent || d.secondary
  const p = d.panel || d.secondary
  const rect = (x, y, w, h) => ctx.fillRect(x, y, w, h)
  const rand = seeded(hashName(name || 'kf') ^ 116)

  ctx.save()
  ctx.fillStyle = s
  ctx.strokeStyle = a

  // Minimal
  if (name === 'Pinstripes') {
    for (let x = 16; x < N; x += 36) {
      ctx.fillStyle = x % 72 === 16 ? s : a
      rect(x, 0, 3.5, N)
    }
  } else if (name === 'Micro stripes') {
    for (let x = 0; x < N; x += 14) {
      ctx.fillStyle = (x / 14) % 2 ? s : a
      ctx.globalAlpha = (x / 14) % 2 ? 0.45 : 0.25
      rect(x, 0, 2.5, N)
    }
  } else if (name === 'Twin band') {
    ctx.fillStyle = s
    rect(0, 210, N, 26)
    ctx.fillStyle = a
    rect(0, 246, N, 10)
    ctx.fillStyle = s
    rect(0, 266, N, 26)
  } else if (name === 'Split hem') {
    poly(ctx, s, [
      [0, 410],
      [N, 360],
      [N, N],
      [0, N],
    ])
    poly(ctx, a, [
      [0, 396],
      [N, 346],
      [N, 358],
      [0, 408],
    ])
  } else if (name === 'Dot matrix') {
    for (let y = 16; y < N; y += 28) {
      for (let x = 16; x < N; x += 28) {
        const dist = Math.hypot(x - N / 2, y - N / 2) / (N * 0.72)
        const r = Math.max(1.2, 5.2 * (1 - dist * 0.7))
        ctx.fillStyle = (x + y) % 56 === 0 ? a : s
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (name === 'Corner slash') {
    poly(ctx, p, [
      [0, 0],
      [210, 0],
      [0, 240],
    ])
    poly(ctx, s, [
      [N, N],
      [300, N],
      [N, 260],
    ])
    poly(ctx, a, [
      [205, 0],
      [226, 0],
      [0, 262],
      [0, 242],
    ])
  }

  // Classic
  else if (name === 'Classic stripes') {
    for (let x = 0; x < N; x += 52) {
      ctx.fillStyle = (x / 52) % 2 ? s : p
      rect(x, 0, 25, N)
      ctx.fillStyle = a
      rect(x + 25, 0, 3, N)
    }
  } else if (name === 'Hoops') {
    for (let y = 24; y < N; y += 84) {
      ctx.fillStyle = s
      rect(0, y, N, 34)
      ctx.fillStyle = a
      rect(0, y + 36, N, 5)
    }
  } else if (name === 'Center stripe') {
    ctx.fillStyle = p
    rect(196, 0, 120, N)
    ctx.fillStyle = s
    rect(214, 0, 84, N)
    ctx.fillStyle = a
    rect(188, 0, 8, N)
    rect(316, 0, 8, N)
  } else if (name === 'Double sash') {
    poly(ctx, s, [
      [110, 0],
      [182, 0],
      [N, 360],
      [N, 438],
    ])
    poly(ctx, a, [
      [196, 0],
      [230, 0],
      [N, 294],
      [N, 336],
    ])
  } else if (name === 'Triple bar') {
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 1 ? a : s
      rect(0, 150 + i * 38, N, i === 1 ? 18 : 22)
    }
    ctx.fillStyle = p
    rect(0, 272, N, 8)
  } else if (name === 'Retro') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? a : s
      rect(0, 160 + i * 26, N, 17)
    }
    poly(ctx, p, [
      [0, 0],
      [N, 0],
      [N, 52],
      [256, 98],
      [0, 52],
    ])
  }

  // Modern
  else if (name === 'Half split') {
    ctx.fillStyle = s
    rect(256, 0, 256, N)
    ctx.fillStyle = a
    rect(251, 0, 10, N)
  } else if (name === 'Quarter block') {
    ctx.fillStyle = s
    rect(0, 0, 256, 256)
    rect(256, 256, 256, 256)
    ctx.fillStyle = a
    rect(252, 0, 8, N)
    rect(0, 252, N, 8)
  } else if (name === 'Colour block') {
    ctx.fillStyle = s
    rect(0, 160, N, 204)
    ctx.fillStyle = a
    rect(0, 364, N, 32)
    ctx.fillStyle = p
    rect(0, 144, N, 14)
  } else if (name === 'Diagonal split') {
    poly(ctx, s, [
      [0, 0],
      [N, 0],
      [0, N],
    ])
    poly(ctx, a, [
      [N - 18, 0],
      [N, 0],
      [18, N],
      [0, N],
    ])
  } else if (name === 'Asymmetric wrap') {
    poly(ctx, p, [
      [0, 90],
      [340, 200],
      [N, 120],
      [N, 260],
      [330, 320],
      [0, 220],
    ])
    poly(ctx, s, [
      [0, 220],
      [330, 320],
      [N, 260],
      [N, 290],
      [326, 352],
      [0, 248],
    ])
    poly(ctx, a, [
      [0, 82],
      [342, 192],
      [N, 110],
      [N, 122],
      [340, 204],
      [0, 94],
    ])
  } else if (name === 'Pixel') {
    const size = 16
    for (let y = 0; y < N; y += size) {
      const prob = 0.08 + (y / N) * 0.55
      for (let x = 0; x < N; x += size) {
        const r = rand()
        if (r < prob) {
          ctx.fillStyle = r < prob * 0.25 ? a : r < prob * 0.5 ? p : s
          rect(x, y, size - 1, size - 1)
        }
      }
    }
  } else if (name === 'Digital camouflage') {
    const size = 22
    for (let i = 0; i < 190; i++) {
      const x = Math.floor((rand() * N) / size) * size
      const y = Math.floor((rand() * N) / size) * size
      const w = size * (1 + Math.floor(rand() * 3))
      const h = size * (1 + Math.floor(rand() * 2))
      ctx.fillStyle = i % 5 === 0 ? a : i % 3 === 0 ? p : s
      rect(x, y, w, h)
    }
  }

  // Geometric
  else if (name === 'Diamond' || name === 'Angular') {
    const sides = name === 'Diamond' ? 4 : 3
    const radius = name === 'Diamond' ? 26 : 32
    ctx.lineWidth = 2.2
    for (let j = -1; j < N / radius + 1; j++) {
      for (let i = -1; i < N / radius + 1; i++) {
        const x = i * radius * 1.72 + (j % 2) * radius * 0.86
        const y = j * radius * 1.48
        ctx.strokeStyle = (i + j) % 2 === 0 ? s : a
        ctx.beginPath()
        for (let k = 0; k < sides; k++) {
          const theta = (k / sides) * Math.PI * 2 - Math.PI / 2
          const px = x + radius * Math.cos(theta)
          const py = y + radius * Math.sin(theta)
          if (k) ctx.lineTo(px, py)
          else ctx.moveTo(px, py)
        }
        ctx.closePath()
        ctx.stroke()
      }
    }
  } else if (name === 'Isometric cubes') {
    const r = 34
    const dx = r * Math.sqrt(3)
    const dy = r * 1.5
    for (let row = -1; row < N / dy + 2; row++) {
      for (let col = -1; col < N / dx + 2; col++) {
        const cx = col * dx + (row % 2 ? dx / 2 : 0)
        const cy = row * dy
        const top = [
          [cx, cy - r],
          [cx + dx / 2, cy - r / 2],
          [cx, cy],
          [cx - dx / 2, cy - r / 2],
        ]
        const left = [
          [cx - dx / 2, cy - r / 2],
          [cx, cy],
          [cx, cy + r],
          [cx - dx / 2, cy + r / 2],
        ]
        const right = [
          [cx + dx / 2, cy - r / 2],
          [cx, cy],
          [cx, cy + r],
          [cx + dx / 2, cy + r / 2],
        ]
        ctx.globalAlpha = 0.25
        poly(ctx, a, top)
        ctx.globalAlpha = 0.55
        poly(ctx, s, left)
        ctx.globalAlpha = 0.32
        poly(ctx, p, right)
        ctx.globalAlpha = 0.5
        strokePoly(ctx, a, 1, top, true)
      }
    }
  } else if (name === 'Argyle') {
    const w = 64
    const h = 96
    for (let row = -1; row < N / h + 2; row++) {
      for (let col = -1; col < N / w + 2; col++) {
        const cx = col * w + (row % 2 ? w / 2 : 0)
        const cy = row * h
        ctx.globalAlpha = 0.45
        poly(ctx, (row + col) % 2 ? s : p, [
          [cx, cy - h / 2],
          [cx + w / 2, cy],
          [cx, cy + h / 2],
          [cx - w / 2, cy],
        ])
      }
    }
    ctx.globalAlpha = 0.85
    ctx.strokeStyle = a
    ctx.lineWidth = 2
    for (let x = -N; x < N * 2; x += w) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + N * 0.66, N)
      ctx.moveTo(x + N * 0.66, 0)
      ctx.lineTo(x, N)
      ctx.stroke()
    }
  } else if (name === 'Triangle mosaic') {
    const step = 64
    for (let y = 0; y < N; y += step) {
      for (let x = 0; x < N; x += step) {
        const flip = (x / step + y / step) % 2 === 0
        const r1 = rand()
        const r2 = rand()
        ctx.fillStyle = r1 < 0.33 ? s : r1 < 0.66 ? a : p
        ctx.globalAlpha = 0.25 + r1 * 0.6
        if (flip) {
          poly(ctx, ctx.fillStyle, [
            [x, y],
            [x + step, y],
            [x, y + step],
          ])
          ctx.fillStyle = r2 < 0.5 ? s : a
          ctx.globalAlpha = 0.18 + r2 * 0.5
          poly(ctx, ctx.fillStyle, [
            [x + step, y],
            [x + step, y + step],
            [x, y + step],
          ])
        } else {
          poly(ctx, ctx.fillStyle, [
            [x, y],
            [x + step, y],
            [x + step, y + step],
          ])
          ctx.fillStyle = r2 < 0.5 ? p : s
          ctx.globalAlpha = 0.18 + r2 * 0.5
          poly(ctx, ctx.fillStyle, [
            [x, y],
            [x + step, y + step],
            [x, y + step],
          ])
        }
      }
    }
  } else if (name === 'Crosshatch') {
    ctx.lineWidth = 2
    for (let i = -N; i < N * 2; i += 24) {
      ctx.strokeStyle = s
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i + N, N)
      ctx.stroke()
      ctx.strokeStyle = a
      ctx.globalAlpha = 0.55
      ctx.beginPath()
      ctx.moveTo(i + N, 0)
      ctx.lineTo(i, N)
      ctx.stroke()
    }
  }

  // Dynamic
  else if (name === 'Twin bolt') {
    poly(ctx, s, [
      [120, 0],
      [215, 0],
      [145, 220],
      [210, 220],
      [55, N],
      [115, 270],
      [60, 270],
    ])
    poly(ctx, a, [
      [300, 0],
      [405, 0],
      [320, 230],
      [395, 230],
      [245, N],
      [305, 285],
      [230, 285],
    ])
  } else if (name === 'Splatter') {
    for (let i = 0; i < 160; i++) {
      const x = rand() * N
      const y = rand() * N
      const r = rand() * 14 + 2
      ctx.fillStyle = i % 4 === 0 ? a : i % 3 === 0 ? p : s
      ctx.beginPath()
      ctx.arc(x, y, r * 0.6, 0, Math.PI * 2)
      ctx.fill()
      if (r > 10) {
        const ang = rand() * Math.PI * 2
        ctx.beginPath()
        ctx.ellipse(x + Math.cos(ang) * r * 1.4, y + Math.sin(ang) * r * 1.4, r * 0.7, r * 0.25, ang, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (name === 'Brushstroke') {
    for (let i = 0; i < 65; i++) {
      const x = rand() * N
      const y = rand() * N
      const w = rand() * 110 + 40
      const h = rand() * 11 + 2.5
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(-0.38 + (rand() - 0.5) * 0.24)
      ctx.globalAlpha = 0.45 + rand() * 0.45
      ctx.fillStyle = i % 3 === 0 ? a : i % 2 ? s : p
      rect(-w / 2, -h / 2, w, h)
      ctx.restore()
    }
  } else if (name === 'Dynamic curves') {
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.moveTo(350 + i * 20, 0)
      ctx.bezierCurveTo(-40 + i * 20, 180, 560 - i * 16, 260, 120 + i * 26, N)
      ctx.strokeStyle = i % 2 ? a : s
      ctx.lineWidth = 7 + i * 2.5
      ctx.stroke()
    }
  } else if (name === 'Speed lines') {
    for (let i = 0; i < 42; i++) {
      const y = rand() * N
      const x = rand() * N - 120
      const len = 90 + rand() * 260
      const h = 2 + rand() * 7
      ctx.fillStyle = i % 3 === 0 ? a : i % 2 ? s : p
      ctx.globalAlpha = 0.35 + rand() * 0.6
      poly(ctx, ctx.fillStyle, [
        [x, y],
        [x + len, y - len * 0.26],
        [x + len + 18, y - len * 0.26 + h],
        [x + 12, y + h],
      ])
    }
  } else if (name === 'Kinetic rays') {
    const ox = N * 0.18
    const oy = N * 0.85
    for (let i = 0; i < 16; i++) {
      const a1 = (-Math.PI * 0.65) + i * 0.11
      const a2 = a1 + 0.045
      ctx.globalAlpha = i % 2 ? 0.38 : 0.72
      poly(ctx, i % 3 === 0 ? a : s, [
        [ox, oy],
        [ox + Math.cos(a1) * 760, oy + Math.sin(a1) * 760],
        [ox + Math.cos(a2) * 760, oy + Math.sin(a2) * 760],
      ])
    }
  } else if (name === 'Soundwave') {
    for (let x = 8; x < N; x += 14) {
      const amp = 28 + Math.abs(Math.sin(x * 0.025)) * 120 + Math.abs(Math.cos(x * 0.065)) * 45
      ctx.fillStyle = (x / 14) % 3 === 0 ? a : s
      ctx.globalAlpha = 0.65
      rect(x, N / 2 - amp / 2, 7, amp)
    }
  } else if (name === 'Shatter') {
    const pts = []
    for (let i = 0; i < 18; i++) pts.push([rand() * N, rand() * N])
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i]
      const [x2, y2] = pts[(i + 1) % pts.length]
      const [x3, y3] = pts[(i + 5) % pts.length]
      ctx.globalAlpha = 0.18 + (i % 4) * 0.16
      poly(ctx, i % 3 === 0 ? a : i % 2 ? s : p, [
        [x1, y1],
        [x2, y2],
        [x3, y3],
      ])
      ctx.globalAlpha = 0.65
      strokePoly(ctx, a, 1.3, [
        [x1, y1],
        [x2, y2],
        [x3, y3],
      ], true)
    }
  }

  // Gradient
  else if (name === 'Horizon fade') {
    const g = ctx.createLinearGradient(0, 0, 0, N)
    g.addColorStop(0, d.primary)
    g.addColorStop(0.55, s)
    g.addColorStop(0.72, a)
    g.addColorStop(1, p)
    ctx.fillStyle = g
    rect(0, 0, N, N)
  } else if (name === 'Radial pulse') {
    const g = ctx.createRadialGradient(N / 2, N * 0.44, 18, N / 2, N * 0.44, 340)
    g.addColorStop(0, a)
    g.addColorStop(0.35, s)
    g.addColorStop(1, d.primary)
    ctx.fillStyle = g
    rect(0, 0, N, N)
    ctx.strokeStyle = a
    ctx.globalAlpha = 0.25
    ctx.lineWidth = 4
    for (let r = 64; r < 320; r += 52) {
      ctx.beginPath()
      ctx.arc(N / 2, N * 0.44, r, 0, Math.PI * 2)
      ctx.stroke()
    }
  } else if (name === 'Halftone dots') {
    const step = 18
    for (let y = 9; y < N; y += step) {
      const t = y / N
      const r = 1.2 + t * 7.2
      for (let x = 9 + ((y / step) % 2 ? step / 2 : 0); x < N; x += step) {
        ctx.fillStyle = y > N * 0.65 ? a : s
        ctx.beginPath()
        ctx.arc(x, y, r, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (name === 'Halftone fade') {
    const step = 20
    for (let y = 10; y < N; y += step) {
      const wave = Math.sin((y / N) * Math.PI)
      const r = Math.max(0.8, wave * 8.5)
      for (let x = 10; x < N; x += step) {
        const horiz = 0.35 + 0.65 * Math.abs(Math.sin((x / N) * Math.PI))
        ctx.fillStyle = x % 40 === 10 ? a : s
        ctx.beginPath()
        ctx.arc(x, y, r * horiz, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  } else if (name === 'Line halftone') {
    for (let y = 8; y < N; y += 16) {
      const h = 1.2 + (y / N) * 11.5
      ctx.fillStyle = y > N * 0.62 ? a : s
      rect(0, y, N, h)
    }
  } else if (name === 'Dusk bands') {
    const bands = 9
    for (let i = 0; i < bands; i++) {
      const y = i * (N / bands)
      ctx.fillStyle = i % 3 === 0 ? a : i % 2 ? s : p
      ctx.globalAlpha = 0.16 + (i / bands) * 0.72
      rect(0, y, N, N / bands + 2)
    }
  }

  // Performance
  else if (name === 'Shoulder panels') {
    ctx.fillStyle = s
    rect(0, 0, N, 108)
    ctx.fillStyle = a
    rect(0, 108, N, 10)
    ctx.fillStyle = p
    rect(0, 118, N, 4)
  } else if (name === 'Side panels') {
    ctx.fillStyle = p
    rect(0, 0, 70, N)
    rect(442, 0, 70, N)
    ctx.fillStyle = a
    rect(70, 0, 8, N)
    rect(434, 0, 8, N)
  } else if (name === 'Racing') {
    ctx.fillStyle = s
    rect(330, 0, 48, N)
    ctx.fillStyle = a
    rect(386, 0, 14, N)
    ctx.fillStyle = p
    rect(316, 0, 8, N)
  } else if (name === 'Topographic lines') {
    ctx.lineWidth = 2.1
    for (let c = 0; c < 11; c++) {
      ctx.strokeStyle = c % 3 === 0 ? a : s
      ctx.globalAlpha = 0.65
      const rBase = 24 + c * 32
      ctx.beginPath()
      for (let t = 0; t <= 64; t++) {
        const ang = (t / 64) * Math.PI * 2
        const wob =
          Math.sin(ang * 3 + c * 0.35) * 18 +
          Math.cos(ang * 2 - c * 0.2) * 14
        const px = N * 0.52 + Math.cos(ang) * (rBase + wob)
        const py = N * 0.46 + Math.sin(ang) * (rBase * 0.85 + wob)
        if (t) ctx.lineTo(px, py)
        else ctx.moveTo(px, py)
      }
      ctx.closePath()
      ctx.stroke()
    }
  } else if (name === 'Carbon weave') {
    const step = 16
    for (let y = 0; y < N; y += step) {
      for (let x = 0; x < N; x += step) {
        const alt = (x / step + y / step) % 2 === 0
        ctx.fillStyle = alt ? s : p
        ctx.globalAlpha = alt ? 0.38 : 0.2
        rect(x, y, step - 1, step / 2 - 1)
        ctx.fillStyle = a
        ctx.globalAlpha = alt ? 0.12 : 0.28
        rect(x, y + step / 2, step - 1, step / 2 - 1)
      }
    }
  } else if (name === 'Mesh vent') {
    for (let y = 0; y < N; y += 18) {
      for (let x = 0; x < N; x += 18) {
        ctx.fillStyle = (x > 96 && x < 416) ? p : s
        ctx.globalAlpha = (x > 96 && x < 416) ? 0.22 : 0.55
        ctx.beginPath()
        ctx.ellipse(x + ((y / 18) % 2 ? 9 : 0), y, 4.2, 6, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.globalAlpha = 0.8
    ctx.fillStyle = a
    rect(82, 0, 6, N)
    rect(424, 0, 6, N)
  } else if (name === 'Aero slash') {
    poly(ctx, p, [
      [0, 320],
      [N, 120],
      [N, 210],
      [0, 410],
    ])
    poly(ctx, s, [
      [0, 416],
      [N, 216],
      [N, 260],
      [0, 460],
    ])
    poly(ctx, a, [
      [0, 304],
      [N, 104],
      [N, 118],
      [0, 318],
    ])
  }

  // Sport Pro
  else if (name === 'Cricket wing') {
    poly(ctx, p, [
      [0, 0],
      [155, 0],
      [105, 290],
      [0, 410],
    ])
    poly(ctx, p, [
      [N, 0],
      [357, 0],
      [407, 290],
      [N, 410],
    ])
    poly(ctx, s, [
      [0, 410],
      [105, 290],
      [130, 312],
      [0, 456],
    ])
    poly(ctx, s, [
      [N, 410],
      [407, 290],
      [382, 312],
      [N, 456],
    ])
    poly(ctx, a, [
      [155, 0],
      [172, 0],
      [120, 300],
      [104, 290],
    ])
    poly(ctx, a, [
      [357, 0],
      [340, 0],
      [392, 300],
      [408, 290],
    ])
  } else if (name === 'Cricket band') {
    ctx.fillStyle = s
    rect(0, 178, N, 96)
    ctx.fillStyle = a
    rect(0, 168, N, 8)
    rect(0, 276, N, 8)
    for (let x = 0; x < N; x += 48) {
      poly(ctx, p, [
        [x, 178],
        [x + 28, 178],
        [x + 8, 274],
        [x - 20, 274],
      ])
    }
  } else if (name === 'Football sash') {
    poly(ctx, s, [
      [360, 0],
      [N, 0],
      [148, N],
      [10, N],
    ])
    poly(ctx, a, [
      [342, 0],
      [358, 0],
      [10, N - 2],
      [0, N - 2],
      [0, N - 22],
    ])
    poly(ctx, a, [
      [N, 18],
      [N, 36],
      [166, N],
      [148, N],
    ])
  } else if (name === 'Football hoops pro') {
    for (let y = 0; y < N; y += 92) {
      ctx.fillStyle = s
      rect(0, y, N, 44)
      ctx.fillStyle = p
      for (let x = 0; x < N; x += 18) {
        ctx.globalAlpha = 0.25
        rect(x, y, 8, 44)
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = a
      rect(0, y + 44, N, 4)
    }
  } else if (name === 'Basketball arc') {
    ctx.strokeStyle = s
    ctx.lineWidth = 18
    ctx.beginPath()
    ctx.arc(-115, N * 0.52, 230, -0.95, 0.95)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(N + 115, N * 0.52, 230, Math.PI - 0.95, Math.PI + 0.95)
    ctx.stroke()
    ctx.strokeStyle = a
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(-115, N * 0.52, 246, -0.95, 0.95)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(N + 115, N * 0.52, 246, Math.PI - 0.95, Math.PI + 0.95)
    ctx.stroke()
  } else if (name === 'Basketball flame') {
    for (let i = 0; i < 6; i++) {
      const bx = 36 + i * 82
      poly(ctx, i % 2 ? a : s, [
        [bx, N],
        [bx + 24, N - 140 - (i % 3) * 58],
        [bx + 44, N - 80],
        [bx + 62, N - 180 - (i % 2) * 45],
        [bx + 76, N],
      ])
    }
  } else if (name === 'Racing chequer') {
    const size = 28
    for (let y = 260; y < N; y += size) {
      const rowFade = (y - 260) / (N - 260)
      for (let x = 0; x < N; x += size) {
        if (((x / size) + (y / size)) % 2 === 0) {
          ctx.fillStyle = rowFade > 0.72 ? a : s
          ctx.globalAlpha = 0.28 + rowFade * 0.68
          rect(x, y, size, size)
        }
      }
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = a
    rect(0, 246, N, 8)
  }

  ctx.restore()
}
