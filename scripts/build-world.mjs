// Builds src/data/world.json from Natural Earth's 1:50m countries (public domain).
// Natural Earth draws de facto borders; UN_MOVES redraws the ones the UN sees differently.
// Coordinates are stored as integer tenths of a degree to keep the file small.
import { readFileSync, writeFileSync } from 'node:fs'
import polygonClipping from 'polygon-clipping'

const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
const COUNTRIES = `${BASE}ne_50m_admin_0_countries.geojson`
const DISPUTED = `${BASE}ne_10m_admin_0_disputed_areas.geojson`

// Disputed area (Natural Earth NAME) -> [shown under now, UN view].
const UN_MOVES = {
  Crimea: ['ru', 'ua'],
  'Golan Heights': ['il', 'sy'],
}
// Whole Natural Earth features that the UN counts as part of a member state.
const UN_MERGES = { 'Northern Cyprus': 'cy', 'Cyprus No Mans Area': 'cy', Somaliland: 'so' }

const codes = new Set(
  [...readFileSync(new URL('../src/data/countries.ts', import.meta.url), 'utf8').matchAll(/\['([a-z]{2})', '/g)].map(
    (m) => m[1],
  ),
)

const [geo, disputed] = await Promise.all([COUNTRIES, DISPUTED].map(async (u) => (await fetch(u)).json()))
const multi = (g) => (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates])

const countries = {}
const others = []
for (const f of geo.features) {
  const p = f.properties
  if (p.NAME === 'Antarctica') continue
  const code =
    UN_MERGES[p.ADMIN] ??
    ['ISO_A2', 'ISO_A2_EH', 'WB_A2'].map((k) => (p[k] ?? '').toLowerCase()).find((c) => codes.has(c))
  if (code) (countries[code] ??= []).push(...multi(f.geometry))
  else others.push(...multi(f.geometry))
}
for (const [code, polys] of Object.entries(countries)) {
  if (Object.values(UN_MERGES).includes(code)) countries[code] = polygonClipping.union(...polys.map((p) => [p]))
}

const ringArea = (ring) => {
  let a = 0
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return Math.abs(a) / 2
}
const bbox = (points, pad) => {
  const xs = points.map((q) => q[0])
  const ys = points.map((q) => q[1])
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]
}
const overlaps = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]
for (const [name, [from, to]] of Object.entries(UN_MOVES)) {
  const f = disputed.features.find((d) => d.properties.NAME === name)
  if (!f) throw new Error(`No disputed area named ${name}`)
  const area = multi(f.geometry)
  // The 1:10m outline doesn't line up exactly with 1:50m coasts; drop the slivers left behind.
  const near = bbox(area.flat(2), 0.5)
  countries[from] = polygonClipping
    .difference(countries[from], area)
    .filter((p) => ringArea(p[0]) > 0.05 || !overlaps(bbox(p[0], 0), near))
  countries[to] = polygonClipping.union(countries[to], area)
}

const flatten = (polygons) =>
  polygons.map((poly) =>
    poly.map((ring) => {
      const flat = []
      for (const [lon, lat] of ring) {
        const x = Math.round(lon * 10)
        const y = Math.round(lat * 10)
        if (flat.length && flat[flat.length - 2] === x && flat[flat.length - 1] === y) continue
        flat.push(x, y)
      }
      return flat
    }),
  )

const missing = [...codes].filter((c) => !countries[c])
if (missing.length) throw new Error(`No shape for: ${missing.join(', ')}`)
const out = Object.fromEntries(Object.entries(countries).map(([c, p]) => [c, flatten(p)]))
writeFileSync(
  new URL('../src/data/world.json', import.meta.url),
  JSON.stringify({ countries: out, others: flatten(others) }),
)
console.log(`${Object.keys(out).length} countries, ${others.length} other polygons`)
