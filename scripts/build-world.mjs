// Builds src/data/world.json from Natural Earth's 1:50m countries (public domain).
// Coordinates are stored as integer tenths of a degree to keep the file small.
import { readFileSync, writeFileSync } from 'node:fs'

const SOURCE =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson'

const codes = new Set(
  [...readFileSync(new URL('../src/data/countries.ts', import.meta.url), 'utf8').matchAll(/\['([a-z]{2})', '/g)].map(
    (m) => m[1],
  ),
)

const geo = await (await fetch(SOURCE)).json()
const countries = {}
const others = []

for (const f of geo.features) {
  const p = f.properties
  if (p.NAME === 'Antarctica') continue
  const code = ['ISO_A2', 'ISO_A2_EH', 'WB_A2'].map((k) => (p[k] ?? '').toLowerCase()).find((c) => codes.has(c))
  const g = f.geometry
  const polygons = (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates]).map((poly) =>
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
  if (code) (countries[code] ??= []).push(...polygons)
  else others.push(...polygons)
}

const missing = [...codes].filter((c) => !countries[c])
if (missing.length) throw new Error(`No shape for: ${missing.join(', ')}`)
writeFileSync(new URL('../src/data/world.json', import.meta.url), JSON.stringify({ countries, others }))
console.log(`${Object.keys(countries).length} countries, ${others.length} other polygons`)
