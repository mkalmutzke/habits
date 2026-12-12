// Sets up a FRESH local Trilium for the widget package test (npm run test:trilium) –
// never a real one: it creates a new document and a throwaway password.
// Start Trilium first:
//   docker run -d --name trilium-test -p 8080:8080 triliumnext/trilium:latest
// The ETAPI token it gets is written to .trilium-local (ignored by Git) and
// never printed.
import { writeFileSync } from 'node:fs'

const base = process.env.TRILIUM_LOCAL_URL ?? 'http://127.0.0.1:8080'
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) {
  console.error('trilium-local: only a Trilium on this computer (127.0.0.1 / localhost) is set up.')
  process.exit(1)
}
const password = 'local-test-only'

async function waitForTrilium() {
  for (let attempt = 0; attempt < 90; attempt++) {
    try {
      const response = await fetch(base, { redirect: 'manual' })
      if (response.status < 500) return
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  throw new Error('Trilium did not start within 90 seconds')
}

async function login() {
  const response = await fetch(`${base}/etapi/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
  return response.ok ? (await response.json()).authToken : null
}

await waitForTrilium()
let token = await login()
if (!token) {
  // a new Trilium: create the document, then set the password
  const setup = await fetch(`${base}/api/setup/new-document`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  if (!setup.ok) throw new Error(`setup failed: HTTP ${setup.status}`)
  for (let attempt = 0; attempt < 30 && !token; attempt++) {
    await fetch(`${base}/set-password`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `password1=${password}&password2=${password}` })
    token = await login()
    if (!token) await new Promise((resolve) => setTimeout(resolve, 1000))
  }
}
if (!token) throw new Error('could not sign in to the local Trilium (was it set up with another password?)')
writeFileSync(new URL('../.trilium-local', import.meta.url), JSON.stringify({ url: base, token }))
console.log(`trilium-local: ready at ${base}`)
