// Builds the browser extension before the app (npm's prebuild / predev):
//   dist-extension/                             the unpacked extension
//   public/extension/habits-brave-extension.zip the download in Settings
// Both are generated, not committed. The connection settings are the app's
// own, so a preview's extension talks to the test project and the released
// one to production.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build, loadEnv } from 'vite'
import { zipFiles } from '../trilium-widget/zip.js'
import widgets from '../trilium-widget/widgets.json' with { type: 'json' }
import { manifest } from './manifest.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const repo = join(root, '..')
const out = join(repo, 'dist-extension')
const FOLDER = 'habits-brave-extension'

const env = loadEnv('production', repo, 'VITE_')
const { version } = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'))
const released = process.env.VERCEL_ENV === 'production'
const preview = process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL
const appUrl = released ? widgets.appOrigin : preview ? `https://${preview}` : (env.VITE_APP_URL ?? 'http://localhost:5173')

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]))
}

if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  console.log('extension: skipped – no database connection configured (see .env.example)')
} else {
  await build({
    root,
    configFile: false,
    envDir: false,
    base: './',
    publicDir: false,
    logLevel: 'warn',
    plugins: [react()],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(env.VITE_SUPABASE_URL),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(env.VITE_SUPABASE_PUBLISHABLE_KEY),
      'import.meta.env.VITE_APP_URL': JSON.stringify(appUrl),
    },
    build: {
      outDir: out,
      emptyOutDir: true,
      modulePreload: false,
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        input: { popup: join(root, 'popup.html'), setup: join(root, 'setup.html'), background: join(root, 'src/background.js') },
        output: { entryFileNames: (chunk) => (chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js') },
      },
    },
  })
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest({ version, supabaseUrl: env.VITE_SUPABASE_URL, released }), null, 2))
  for (const icon of ['icon-192.png', 'icon-512.png']) cpSync(join(repo, 'public', icon), join(out, icon))

  const zipped = new Map(files(out).map((path) => [`${FOLDER}/${relative(out, path).replaceAll('\\', '/')}`, readFileSync(path)]))
  mkdirSync(join(repo, 'public/extension'), { recursive: true })
  writeFileSync(join(repo, 'public/extension', `${FOLDER}.zip`), zipFiles(zipped))
  console.log(`extension: ${released ? 'release' : 'test version'} ${version} written (${zipped.size} files)`)
}
