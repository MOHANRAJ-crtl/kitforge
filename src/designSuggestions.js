// Local deterministic sportswear design suggestion engine.
// Clearly labeled rule-based — no external AI API credentials or paid services used.

const COLOR_MAP = {
  black: '#141918',
  charcoal: '#24292b',
  graphite: '#4a4f52',
  white: '#f4f6f5',
  silver: '#cfd4d6',
  grey: '#7c8285',
  gray: '#7c8285',
  blue: '#1647a6',
  royal: '#0f3d9e',
  navy: '#101d39',
  sky: '#43a9f5',
  cyan: '#00bcd4',
  teal: '#00897b',
  green: '#0b6b46',
  emerald: '#008556',
  lime: '#c6ff00',
  volt: '#c6ff00',
  neon: '#c6ff00',
  gold: '#f5b800',
  yellow: '#ffdf38',
  red: '#c62424',
  crimson: '#9e1928',
  maroon: '#680d1e',
  burgundy: '#680d1e',
  orange: '#ff5d14',
  purple: '#582eb0',
  violet: '#7252e3',
  pink: '#e94596',
  sand: '#e8dfce',
  cream: '#f2e8cf',
}

const SPORT_PATTERNS = {
  cricket: ['Cricket wing', 'Cricket band', 'Lightning', 'Topographic lines', 'Aero slash', 'Chevron'],
  football: ['Football sash', 'Football hoops pro', 'Classic stripes', 'Diagonal stripes', 'Half split', 'Geometric'],
  basketball: ['Basketball arc', 'Basketball flame', 'Halftone fade', 'Angular', 'Kinetic rays', 'Side panels'],
  volleyball: ['Wave', 'Dynamic curves', 'Aero slash', 'Speed lines', 'Diamond', 'Colour block'],
  badminton: ['Lightning', 'Twin bolt', 'Shatter', 'Speed lines', 'Minimal', 'Isometric cubes'],
  kabaddi: ['Shatter', 'Kinetic rays', 'Racing', 'Diagonal split', 'Performance panels', 'Honeycomb'],
  default: ['Aero slash', 'Geometric', 'Diagonal stripes', 'Topographic lines', 'Carbon weave', 'Minimal'],
}

const MOOD_PATTERNS = {
  minimal: ['Minimal', 'Pinstripes', 'Twin band', 'Split hem', 'Corner slash', 'Micro stripes'],
  classic: ['Classic stripes', 'Vertical stripes', 'Hoops', 'Center stripe', 'Double sash', 'Retro'],
  modern: ['Half split', 'Diagonal split', 'Asymmetric wrap', 'Colour block', 'Isometric cubes', 'Pixel'],
  dynamic: ['Lightning', 'Twin bolt', 'Speed lines', 'Kinetic rays', 'Dynamic curves', 'Aero slash'],
  geometric: ['Geometric', 'Honeycomb', 'Hexagonal', 'Diamond', 'Triangle mosaic', 'Angular'],
  bold: ['Shatter', 'Basketball flame', 'Brushstroke', 'Splatter', 'Football sash', 'Racing chequer'],
}

const PATTERN_KEYWORDS = [
  ['lightning', 'Lightning'],
  ['bolt', 'Twin bolt'],
  ['stripe', 'Vertical stripes'],
  ['pinstripe', 'Pinstripes'],
  ['hoop', 'Hoops'],
  ['chevron', 'Chevron'],
  ['geometric', 'Geometric'],
  ['honeycomb', 'Honeycomb'],
  ['hex', 'Hexagonal'],
  ['diamond', 'Diamond'],
  ['camo', 'Digital camouflage'],
  ['wave', 'Wave'],
  ['gradient', 'Gradient'],
  ['fade', 'Horizon fade'],
  ['halftone', 'Halftone dots'],
  ['topo', 'Topographic lines'],
  ['carbon', 'Carbon weave'],
  ['sash', 'Football sash'],
  ['speed', 'Speed lines'],
  ['racing', 'Racing'],
  ['chequer', 'Racing chequer'],
  ['flame', 'Basketball flame'],
  ['brush', 'Brushstroke'],
  ['splatter', 'Splatter'],
  ['pixel', 'Pixel'],
  ['split', 'Half split'],
  ['minimal', 'Minimal'],
  ['retro', 'Retro'],
  ['wing', 'Cricket wing'],
  ['arc', 'Basketball arc'],
  ['mesh', 'Mesh vent'],
]

function parseColors(text) {
  const found = []
  const words = text.toLowerCase().split(/[^a-z]+/)
  for (const w of words) {
    if (COLOR_MAP[w] && !found.includes(COLOR_MAP[w])) {
      found.push(COLOR_MAP[w])
    }
  }
  return found
}

function luminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255
}

function contrastingInk(hex) {
  return luminance(hex) > 0.58 ? '#141918' : '#ffffff'
}

export function generateSuggestions({ prompt = '', sport = '', style = 'modern', primary = '', secondary = '', accent = '', team = '', seed = 0, baseConfig }) {
  const lower = `${prompt} ${sport} ${style}`.toLowerCase()
  const detectedColors = parseColors(prompt)
  const p = primary || detectedColors[0] || '#101d39'
  const s = secondary || detectedColors[1] || (luminance(p) > 0.5 ? '#171b19' : '#1f57b8')
  const a = accent || detectedColors[2] || (p === '#141918' ? '#c6ff00' : '#ffc600')

  const sportKey = Object.keys(SPORT_PATTERNS).find(k => lower.includes(k)) || 'default'
  const moodKey = Object.keys(MOOD_PATTERNS).find(k => lower.includes(k)) || 'modern'
  const matchedPatterns = PATTERN_KEYWORDS.filter(([kw]) => lower.includes(kw)).map(([, name]) => name)

  const pool = [...new Set([...matchedPatterns, ...MOOD_PATTERNS[moodKey], ...SPORT_PATTERNS[sportKey]])]
  const pick = (offset) => pool[(offset + seed * 3) % pool.length]

  const variants = [
    {
      id: `sug-${seed}-a`,
      title: `${style[0].toUpperCase() + style.slice(1)} Pro`,
      rationale: matchedPatterns.length ? `Uses requested ${pick(0)} motif with high-contrast accent trim.` : `Balanced ${sportKey !== 'default' ? sportKey : 'match'} composition paired with ${pick(0)}.`,
      primary: p,
      secondary: s,
      accent: a,
      sleeve: p,
      collar: a,
      cuff: a,
      pattern: pick(0),
      backPattern: 'Minimal',
      collarStyle: 'Classic',
      sleeveStyle: 'Contrast cuff',
      gradientStrength: lower.includes('gradient') || lower.includes('fade') ? 0.55 : 0,
    },
    {
      id: `sug-${seed}-b`,
      title: 'Inverted Contrast',
      rationale: `Swaps base and secondary tones for bold away-kit identity using ${pick(1)}.`,
      primary: s,
      secondary: p,
      accent: a,
      sleeve: p,
      collar: p,
      cuff: a,
      pattern: pick(1),
      backPattern: pick(1),
      collarStyle: 'Contrast',
      sleeveStyle: 'Standard',
      gradientStrength: 0.25,
    },
    {
      id: `sug-${seed}-c`,
      title: 'Signature Accent',
      rationale: `Dark-anchored contrast with ${a.toUpperCase()} highlight detailing and ${pick(2)}.`,
      primary: luminance(p) < 0.35 ? p : '#141918',
      secondary: p === '#141918' ? s : p,
      accent: a,
      sleeve: luminance(p) < 0.35 ? s : '#1e2624',
      collar: a,
      cuff: a,
      pattern: pick(2),
      backPattern: 'Carbon weave',
      collarStyle: 'Minimal',
      sleeveStyle: 'Contrast cuff',
      gradientStrength: 0.35,
    },
  ]

  return variants.map((v) => ({
    ...v,
    config: {
      ...baseConfig,
      schemaVersion: 2,
      primary: v.primary,
      secondary: v.secondary,
      accent: v.accent,
      collar: v.collar,
      cuff: v.cuff,
      sleeve: v.sleeve,
      panel: v.secondary,
      frontInk: v.secondary,
      backInk: v.secondary,
      ink: contrastingInk(v.primary),
      front: v.pattern,
      back: v.backPattern,
      frontTile: '',
      backTile: '',
      collarStyle: v.collarStyle,
      sleeveStyle: v.sleeveStyle,
      gradientStrength: v.gradientStrength,
      gradientColor: '#101418',
      team: team || baseConfig?.team || '',
      zones: {},
      links: {},
      meta: {
        ...(baseConfig?.meta || {}),
        source: 'rule-based-suggestion',
        suggestion: v.title,
      },
    },
  }))
}
