// npm run test:trilium – imports the widget package into a REAL, throwaway
// Trilium in Docker (scripts/trilium-local.mjs) and checks what arrives.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import widgets from './widgets.json' with { type: 'json' }
import { buildPackage, embedUrl } from './package.js'
import { zipFiles } from './zip.js'

const { url, token } = JSON.parse(readFileSync(new URL('../.trilium-local', import.meta.url), 'utf8'))
const headers = { Authorization: token }

async function etapi(path, options = {}) {
  const response = await fetch(`${url}/etapi${path}`, { ...options, headers: { ...headers, ...options.headers } })
  const body = await response.json()
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status} ${JSON.stringify(body)}`)
  return body
}

describe('widget package in a real Trilium', () => {
  it('imports as a folder of Web View notes pointing at the embed pages', async () => {
    const version = `test-${Date.now()}`
    const zip = zipFiles(buildPackage({ ...widgets, version }).files)
    const parent = await etapi('/create-note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parentNoteId: 'root', title: `import target ${version}`, type: 'text', content: '' }),
    })
    const imported = await etapi(`/notes/${parent.note.noteId}/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: zip,
    })
    const folder = await etapi(`/notes/${imported.note.noteId}`)
    expect(folder.title).toBe(widgets.folder.title)
    expect(folder.attributes.find((attribute) => attribute.name === 'habitsWidgetsVersion')?.value).toBe(version)

    const children = await Promise.all(folder.childNoteIds.map((id) => etapi(`/notes/${id}`)))
    const byTitle = Object.fromEntries(children.map((note) => [note.title, note]))
    for (const widget of widgets.notes) {
      const note = byTitle[widget.title]
      expect(note, widget.title).toBeDefined()
      expect(note.type).toBe('webView')
      const src = note.attributes.find((attribute) => attribute.name === 'webViewSrc')
      expect(src?.value).toBe(embedUrl(widgets.appOrigin, widget.page))
      // v4.2: subnotes, each showing one part of the page
      const subnotes = await Promise.all(note.childNoteIds.map((id) => etapi(`/notes/${id}`)))
      expect(subnotes.map((subnote) => subnote.title)).toEqual((widget.children ?? []).map((child) => child.title))
      for (const [index, child] of (widget.children ?? []).entries()) {
        expect(subnotes[index].type).toBe('webView')
        expect(subnotes[index].attributes.find((attribute) => attribute.name === 'webViewSrc')?.value).toBe(embedUrl(widgets.appOrigin, widget.page, child.part))
      }
    }
  })
})
