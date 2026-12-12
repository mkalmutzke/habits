// Builds the Trilium widget package before `vite build` / `vite` (npm's
// prebuild / predev): public/trilium/habits-trilium-widgets.zip, which
// Settings → Trilium widgets offers for download. The zip is generated, not
// committed (.gitignore), so it always matches this version of the app.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { buildPackage } from './package.js'
import { zipFiles } from './zip.js'

const widgets = JSON.parse(readFileSync(new URL('./widgets.json', import.meta.url), 'utf8'))
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const { files } = buildPackage({ ...widgets, version })
const out = new URL('../public/trilium/', import.meta.url)
mkdirSync(out, { recursive: true })
writeFileSync(new URL('habits-trilium-widgets.zip', out), zipFiles(files))
console.log(`trilium-widget: package ${version} written (${widgets.notes.length} widgets)`)
