import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Strict separation (v4.1): the app never imports the Trilium embed pages.
// The embed pages may use the app's parts – never the other way round.
const SRC = new URL('..', import.meta.url).pathname

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return path.endsWith('/embed') || path.endsWith('\\embed') ? [] : files(path)
    return /\.(js|jsx)$/.test(name) ? [path] : []
  })
}

describe('app ↔ embed separation', () => {
  it('no file outside src/embed imports from it', () => {
    const offenders = files(SRC).filter((path) => {
      const text = readFileSync(path, 'utf8')
      return /(?:from\s+|import\s*\(\s*)['"][^'"]*\bembed\//.test(text)
    })
    expect(offenders.map((path) => relative(SRC, path))).toEqual([])
  })
})
