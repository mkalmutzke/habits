// Strict separation (v4.1): after `npm run build`, checks that the app
// (dist/index.html and every script it can load, also later on demand)
// holds no code of the Trilium pages (src/embed). The embed entry carries a
// marker string; it must appear in the embed page's scripts and nowhere in
// the app's.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIST = 'dist'
const MARKER = 'habits-embed-entry-v4.1'

// Every .js file a file refers to: <script src>, modulepreload, import
// statements, dynamic imports and Vite's list of lazy chunks.
function referencedScripts(text) {
  const names = new Set()
  for (const match of text.matchAll(/["'`(\s/]((?:\.{1,2}\/|\/)?(?:assets\/)?[\w.-]+\.js)["'`)]/g)) {
    names.add(match[1].split('/').pop())
  }
  return [...names]
}

function reachable(entryHtml) {
  const seen = new Set()
  const queue = referencedScripts(readFileSync(join(DIST, entryHtml), 'utf8'))
  while (queue.length) {
    const name = queue.shift()
    const path = join(DIST, 'assets', name)
    if (seen.has(name) || !existsSync(path)) continue
    seen.add(name)
    queue.push(...referencedScripts(readFileSync(path, 'utf8')))
  }
  return [...seen]
}

const contains = (name) => readFileSync(join(DIST, 'assets', name), 'utf8').includes(MARKER)
const app = reachable('index.html')
const embed = reachable('embed.html')
const leaks = app.filter(contains)

if (app.length === 0 || embed.length === 0) {
  console.error('check-separation: no scripts found – run `npm run build` first.')
  process.exit(1)
}
if (!embed.some(contains)) {
  console.error('check-separation: the embed marker is missing from embed.html – the check would prove nothing.')
  process.exit(1)
}
if (leaks.length > 0) {
  console.error(`check-separation: the app loads embed code: ${leaks.join(', ')}`)
  process.exit(1)
}
console.log(`check-separation: OK – ${app.length} app scripts, none with embed code (${embed.length} embed scripts).`)
