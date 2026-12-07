import { describe, expect, it, vi } from 'vitest'
import { noteIdFromInput, safeTriliumUrl, triliumClient, TriliumError, triliumErrorText } from './trilium.js'

describe('noteIdFromInput', () => {
  it('takes the last note of a pasted Trilium link', () => {
    expect(noteIdFromInput('https://notes.example.com/#root/aB3dE5fG7hJ9/kL1mN3pQ5rS7?ntxId=xyz')).toBe('kL1mN3pQ5rS7')
  })
  it('takes a link from inside the app (#root/…)', () => {
    expect(noteIdFromInput('#root/aB3dE5fG7hJ9')).toBe('aB3dE5fG7hJ9')
  })
  it('takes a bare note ID', () => {
    expect(noteIdFromInput('  aB3dE5fG7hJ9 ')).toBe('aB3dE5fG7hJ9')
  })
  it('refuses anything else', () => {
    expect(noteIdFromInput('')).toBeNull()
    expect(noteIdFromInput('hello world')).toBeNull()
    expect(noteIdFromInput('https://notes.example.com/')).toBeNull()
    expect(noteIdFromInput('a/b"c')).toBeNull()
    expect(noteIdFromInput(null)).toBeNull()
  })
})

describe('safeTriliumUrl', () => {
  it('keeps only https and the host', () => {
    expect(safeTriliumUrl('https://notes.example.com/#root/abc')).toBe('https://notes.example.com')
    expect(safeTriliumUrl('notes.example.com')).toBe('https://notes.example.com')
  })
  it('refuses http, IP addresses, internal names and other ports', () => {
    expect(safeTriliumUrl('http://notes.example.com')).toBeNull()
    expect(safeTriliumUrl('https://10.0.0.5')).toBeNull()
    expect(safeTriliumUrl('https://localhost')).toBeNull()
    expect(safeTriliumUrl('https://trilium.internal')).toBeNull()
    expect(safeTriliumUrl('https://notes.example.com:8080')).toBeNull()
    expect(safeTriliumUrl('')).toBeNull()
  })
})

const answer = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })

describe('triliumClient', () => {
  it('reads a note with the token in the Authorization header, under /etapi', async () => {
    const fetch = vi.fn(async () => answer(200, { noteId: 'aB3dE5fG7hJ9', title: 'Todos' }))
    const client = triliumClient({ server: 'https://notes.example.com', token: 'test-token-one', fetch })
    expect(await client.getNote('aB3dE5fG7hJ9')).toMatchObject({ title: 'Todos' })
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('https://notes.example.com/etapi/notes/aB3dE5fG7hJ9')
    expect(init.headers.Authorization).toBe('test-token-one')
    expect(init.redirect).toBe('manual')
  })
  it('names the failure: token, not found, server, unreachable', async () => {
    const codeOf = async (fetch) => {
      try {
        await triliumClient({ server: 'https://notes.example.com', token: 't', fetch }).getNote('aB3dE5fG7hJ9')
      } catch (error) {
        return error instanceof TriliumError ? error.code : 'other'
      }
      return 'none'
    }
    expect(await codeOf(async () => answer(401, 'no'))).toBe('token')
    expect(await codeOf(async () => answer(404, { code: 'NOTE_NOT_FOUND' }))).toBe('not-found')
    expect(await codeOf(async () => answer(500, 'boom'))).toBe('server')
    expect(await codeOf(async () => answer(302, ''))).toBe('server')
    expect(await codeOf(async () => Promise.reject(new TypeError('dns')))).toBe('unreachable')
  })
  it('refuses an unsafe server before any request', () => {
    expect(() => triliumClient({ server: 'http://notes.example.com', token: 't', fetch: vi.fn() })).toThrow(TriliumError)
  })
})

describe('triliumErrorText', () => {
  it('says what to do in plain words, without the token', () => {
    expect(triliumErrorText(new TriliumError('token'))).toMatch(/Token rejected/)
    expect(triliumErrorText(new TriliumError('not-found'))).toMatch(/Root note not found/)
    expect(triliumErrorText(new TriliumError('unreachable'))).toMatch(/not reachable/)
    expect(triliumErrorText(new Error('anything'))).toMatch(/Trilium/)
    expect(triliumErrorText(new TriliumError('server')).length).toBeLessThanOrEqual(200)
  })
})
