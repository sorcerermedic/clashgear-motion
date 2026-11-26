// One-time setup: download the film font library (Google Fonts, latin + latin-ext so Turkish ğ ş ı İ ö ü ç render)
// into runtime/fonts/ and write fonts.css with local URLs. Films run without network, so every face lives here.
//   node fonts.mjs runtime/fonts
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = process.argv[2]
const FAMILIES = [
  'Inter:wght@400;500;600;700;800;900', 'Inter+Tight:wght@500;600;700;800;900', 'Geist:wght@400;500;600;700;800',
  'Geist+Mono:wght@400;500;700', 'Space+Grotesk:wght@400;500;700', 'Sora:wght@400;600;800', 'Manrope:wght@400;600;800',
  'Plus+Jakarta+Sans:ital,wght@0,400;0,600;0,800;1,400', 'Unbounded:wght@400;600;800;900', 'Syne:wght@500;700;800',
  'Archivo+Black', 'Anton', 'Bebas+Neue', 'Instrument+Serif:ital@0;1', 'Playfair+Display:ital,wght@0,400;0,700;0,900;1,400;1,700',
  'DM+Serif+Display:ital@0;1', 'JetBrains+Mono:wght@400;600;800', 'Fira+Mono:wght@400;500;700', 'Space+Mono:wght@400;700', 'Rajdhani:wght@500;600;700',
  'Orbitron:wght@500;700;900', 'Montserrat:ital,wght@0,400;0,600;0,800;0,900;1,800', 'Poppins:wght@400;600;800',
]
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0 Safari/537.36'
mkdirSync(OUT, { recursive: true })
const seen = new Map()
let css = '/* Motion font library (Google Fonts, OFL). latin + latin-ext subsets. */\n'
for (const fam of FAMILIES) {
  const r = await fetch(`https://fonts.googleapis.com/css2?family=${fam}&display=block`, { headers: { 'user-agent': UA } })
  if (!r.ok) { console.error('skip', fam, r.status); continue }
  const text = await r.text()
  for (const m of text.matchAll(/\/\* ([a-z-]+) \*\/\s*(@font-face \{[^}]+\})/g)) {
    const [, subset, block] = m
    if (subset !== 'latin' && subset !== 'latin-ext') continue
    const url = block.match(/url\((https:[^)]+)\)/)[1]
    if (!seen.has(url)) {
      const name = `f${seen.size}.woff2`
      writeFileSync(join(OUT, name), Buffer.from(await (await fetch(url, { headers: { 'user-agent': UA } })).arrayBuffer()))
      seen.set(url, name)
    }
    css += `/* ${subset} */\n` + block.replace(url, './' + seen.get(url)) + '\n'
  }
  console.log('ok', fam)
}
writeFileSync(join(OUT, 'fonts.css'), css)
console.log('files', seen.size)
