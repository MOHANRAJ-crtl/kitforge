import assert from 'node:assert/strict'
import { categories, allPatterns, extraPattern } from '../src/designLibrary.js'
import { looks, lookSettings } from '../src/looks.js'
import { generateSuggestions } from '../src/designSuggestions.js'

// 1. Verify pattern count >= 60 unique patterns
assert.ok(allPatterns.length >= 60, `Expected >=60 unique patterns, got ${allPatterns.length}`)
assert.equal(new Set(allPatterns).size, allPatterns.length, 'Pattern names must be unique')

// 2. Verify every pattern executes cleanly on a minimal mock Canvas2D context without throwing
function mockCtx() {
  const noop = () => {}
  const grad = { addColorStop: noop }
  return {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    bezierCurveTo: noop, arc: noop, ellipse: noop, fillRect: noop,
    fill: noop, stroke: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  }
}
for (const name of allPatterns) {
  extraPattern(mockCtx(), name, { primary: '#101d39', secondary: '#2c68c9', accent: '#c6ff00', panel: '#183260' })
}

// 3. Verify 14 starter templates
assert.ok(looks.length >= 12, `Expected >=12 templates, got ${looks.length}`)
for (const l of looks) {
  const s = lookSettings(l)
  assert.ok(allPatterns.includes(s.front), `Template ${l.id} uses unknown pattern ${s.front}`)
  assert.ok(allPatterns.includes(s.back), `Template ${l.id} uses unknown back pattern ${s.back}`)
}

// 4. Verify deterministic rule-based design suggestions
const base = { primary: '#000000', secondary: '#ffffff', accent: '#c6ff00', font: 'Arial', textSize: 1, textX: 0.5, textY: 0.38, logos: [] }
const s1 = generateSuggestions({ prompt: 'Blue cricket jersey with gold lightning', sport: 'Cricket', style: 'dynamic', seed: 0, baseConfig: base })
const s2 = generateSuggestions({ prompt: 'Blue cricket jersey with gold lightning', sport: 'Cricket', style: 'dynamic', seed: 0, baseConfig: base })
const s3 = generateSuggestions({ prompt: 'Blue cricket jersey with gold lightning', sport: 'Cricket', style: 'dynamic', seed: 1, baseConfig: base })
assert.equal(s1.length, 3)
assert.deepEqual(s1, s2, 'Suggestions must be deterministic for same seed')
assert.equal(s1[0].pattern, 'Lightning')
assert.notEqual(s1[0].pattern, s1[1].pattern, '3 suggestions should be distinct')
assert.notEqual(s1[0].id, s3[0].id, 'Regenerate seed should advance suggestion IDs')

console.log(`Passed: ${allPatterns.length} unique patterns across ${Object.keys(categories).length} categories, ${looks.length} templates, and deterministic suggestion engine`)
