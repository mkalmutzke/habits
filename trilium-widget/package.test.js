import { crc32, inflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import widgets from './widgets.json' with { type: 'json' }
import { buildPackage, embedUrl } from './package.js'
import { zipFiles } from './zip.js'

const options = { ...widgets, version: '4.1.0' }

describe('buildPackage', () => {
  it('makes one folder with a Web View note per widget', () => {
    const { meta } = buildPackage(options)
    const real = meta.files.filter((file) => !file.noImport)
    expect(real).toHaveLength(1)
    const [folder] = real
    expect(folder.title).toBe('Habits app')
    expect(folder.type).toBe('text')
    expect(folder.children.map((note) => note.title)).toEqual(['To-Do', 'Shopping', 'Habits'])
    for (const note of folder.children) {
      expect(note.type).toBe('webView')
      expect(note.notePath).toEqual([folder.noteId, note.noteId])
    }
  })

  it('points each note at its embed page', () => {
    const { meta } = buildPackage(options)
    const [folder] = meta.files
    const src = (note) => note.attributes.find((attribute) => attribute.name === 'webViewSrc').value
    expect(src(folder.children[0])).toBe('https://habits.mkalmutzke.com/embed.html?page=todos')
    expect(src(folder.children[1])).toBe('https://habits.mkalmutzke.com/embed.html?page=shopping')
    expect(embedUrl('https://habits.mkalmutzke.com', 'todos')).toBe('https://habits.mkalmutzke.com/embed.html?page=todos')
  })

  it('gives every note a unique 12-character id', () => {
    const { meta } = buildPackage(options)
    const ids = [meta.files[0].noteId, ...meta.files[0].children.map((note) => note.noteId)]
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9]{12}$/)
  })

  it('lists a data file for every Web View note and the meta file', () => {
    const { meta, files } = buildPackage(options)
    expect(files.has('!!!meta.json')).toBe(true)
    for (const note of meta.files[0].children) expect(files.has(`Habits app/${note.dataFileName}`)).toBe(true)
    expect(JSON.parse(files.get('!!!meta.json')).formatVersion).toBe(2)
    // Trilium reads the zip in order: meta first, then the folder
    expect([...files.keys()].slice(0, 2)).toEqual(['!!!meta.json', 'Habits app/'])
  })
})

describe('zipFiles', () => {
  // reads the central directory of a zip – enough to check what zipFiles wrote
  function readZip(buffer) {
    const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
    const count = buffer.readUInt16LE(end + 10)
    let at = buffer.readUInt32LE(end + 16)
    const entries = []
    for (let index = 0; index < count; index++) {
      const method = buffer.readUInt16LE(at + 10)
      const crc = buffer.readUInt32LE(at + 16)
      const size = buffer.readUInt32LE(at + 20)
      const nameLength = buffer.readUInt16LE(at + 28)
      const extraLength = buffer.readUInt16LE(at + 30)
      const commentLength = buffer.readUInt16LE(at + 32)
      const local = buffer.readUInt32LE(at + 42)
      const name = buffer.toString('utf8', at + 46, at + 46 + nameLength)
      const dataStart = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28)
      const raw = buffer.subarray(dataStart, dataStart + size)
      entries.push({ name, crc, data: method === 8 ? inflateRawSync(raw) : raw })
      at += 46 + nameLength + extraLength + commentLength
    }
    return entries
  }

  it('writes a zip whose entries and checksums match the input', () => {
    const input = new Map([
      ['!!!meta.json', '{"a":1}'],
      ['Habits app/To-Do.dat', ''],
      ['Ä ü.txt', 'Grüezi'],
    ])
    const buffer = zipFiles(input)
    expect(buffer.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
    const entries = readZip(buffer)
    expect(entries.map((entry) => entry.name)).toEqual([...input.keys()])
    for (const entry of entries) {
      const original = Buffer.from(input.get(entry.name))
      expect(entry.data.equals(original)).toBe(true)
      expect(entry.crc).toBe(crc32(original))
    }
  })
})
