export const looks = [
  { id: 'atlas', name: 'Atlas', pattern: 'Shoulder panels', colors: ['#17365e', '#467bb0', '#ece8d9'], ground: '#427fea', hasImage: true },
  { id: 'relay', name: 'Relay', pattern: 'Racing', colors: ['#d95b32', '#432a43', '#ffcf53'], ground: '#ffb000', hasImage: true },
  { id: 'court', name: 'Court', pattern: 'Colour block', colors: ['#f2e6c8', '#174940', '#ca6036'], ground: '#087566', hasImage: true },
  { id: 'frequency', name: 'Frequency', pattern: 'Wave', colors: ['#413360', '#ae83be', '#f3c6af'], ground: '#b75bea', hasImage: true },
  { id: 'club', name: 'Club stripe', pattern: 'Vertical stripes', colors: ['#184742', '#479679', '#dfdcc2'], ground: '#16364f', hasImage: true },
  { id: 'sprint', name: 'Sprint', pattern: 'Chevron', colors: ['#7c2330', '#d76250', '#f3c67e'], ground: '#ff636b', hasImage: true },
  // Pro templates using upgraded Phase 03C procedural pattern library (live canvas thumbnails)
  { id: 'volt-apex', name: 'Volt Apex', pattern: 'Aero slash', colors: ['#141918', '#2a332f', '#c6ff00'], ground: '#141918', backPattern: 'Carbon weave', sleeve: '#141918' },
  { id: 'royal-sash', name: 'Royal Sash', pattern: 'Football sash', colors: ['#0e2554', '#00bcd4', '#ffffff'], ground: '#0e2554', backPattern: 'Minimal', sleeve: '#0e2554' },
  { id: 'cricket-gold', name: 'Thunder Crest', pattern: 'Cricket wing', colors: ['#123161', '#1e4fa3', '#ffc600'], ground: '#123161', backPattern: 'Cricket band', sleeve: '#123161' },
  { id: 'topo-night', name: 'Summit Topo', pattern: 'Topographic lines', colors: ['#171b19', '#31443a', '#c6ff00'], ground: '#171b19', backPattern: 'Topographic lines', sleeve: '#1e2722' },
  { id: 'hoop-heritage', name: 'Heritage Hoop', pattern: 'Football hoops pro', colors: ['#ffffff', '#103b2c', '#d6a43e'], ground: '#103b2c', backPattern: 'Football hoops pro', sleeve: '#103b2c' },
  { id: 'court-blaze', name: 'Blaze Court', pattern: 'Basketball flame', colors: ['#1b1224', '#ff4d00', '#ffd000'], ground: '#1b1224', backPattern: 'Halftone dots', sleeve: '#1b1224' },
  { id: 'circuit-grid', name: 'Iso Circuit', pattern: 'Isometric cubes', colors: ['#0f1d2e', '#1c4d7a', '#00e5ff'], ground: '#0f1d2e', backPattern: 'Hexagonal', sleeve: '#0f1d2e' },
  { id: 'apex-chequer', name: 'Grid Chequer', pattern: 'Racing chequer', colors: ['#18181b', '#d62624', '#ffffff'], ground: '#18181b', backPattern: 'Speed lines', sleeve: '#d62624' },
]

export function lookSettings(look) {
  const [primary, secondary, accent] = look.colors
  return {
    zones: {},
    artwork: {},
    primary,
    secondary,
    accent,
    collar: secondary,
    cuff: accent,
    panel: secondary,
    sleeve: look.sleeve || primary,
    frontInk: secondary,
    backInk: secondary,
    front: look.pattern,
    back: look.backPattern || look.pattern,
    frontTile: '',
    backTile: '',
    gradientStrength: 0,
  }
}

export const lowerBody = (f) => ['trousers', 'shorts', 'skirt'].includes(f)
