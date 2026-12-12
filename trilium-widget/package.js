// v4.1: the Trilium side of the widgets – data only, no code that runs in
// Trilium. buildPackage() describes a folder note ("Habits app") with one Web
// View note per widget, in Trilium's own export format (formatVersion 2, the
// format Trilium 0.108 writes when you export a note – checked by exporting a
// hand-made Web View note, Step 53). Imported with "Import into note", each
// Web View shows one page of the app: <appOrigin>/embed.html?page=<page>.
import { createHash } from 'node:crypto'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

// The address a Web View note shows (v4.2: `part` – one part of the page, for a subnote).
export function embedUrl(appOrigin, page, part = null) {
  const base = `${appOrigin}/embed.html?page=${encodeURIComponent(page)}`
  return part ? `${base}&part=${encodeURIComponent(part)}` : base
}

// A stable 12-character note id (Trilium gives imported notes new ids anyway;
// stable ids keep the package the same from build to build).
function noteId(seed) {
  const bytes = createHash('sha256').update(seed).digest()
  return Array.from(bytes.subarray(0, 12), (byte) => ALPHABET[byte % ALPHABET.length]).join('')
}

function label(name, value, position) {
  return { type: 'label', name, value, isInheritable: false, position }
}

// A file name Trilium accepts inside the zip (no slashes or odd characters).
function fileName(title) {
  return title.replace(/[^\p{L}\p{N} ._-]/gu, '_')
}

// One Web View note – v4.2: with subnotes (`children`: [{ title, part, icon }]),
// each showing one part of the same page. A note with subnotes also gets a
// directory in the zip, right after its own file (as in Trilium's exports).
function webViewNote({ note, index, parentPath, dir, appOrigin, files, page = note.page }) {
  const id = noteId(`habits-trilium-widgets/${page}${note.part ? `/${note.part}` : ''}`)
  const name = fileName(note.title)
  const dataFileName = `${name}.dat`
  files.set(`${dir}/${dataFileName}`, '')
  const entry = {
    isClone: false,
    noteId: id,
    notePath: [...parentPath, id],
    title: note.title,
    notePosition: (index + 1) * 10,
    prefix: null,
    isExpanded: false,
    type: 'webView',
    mime: '',
    attributes: [label('webViewSrc', embedUrl(appOrigin, page, note.part ?? null), 10), label('iconClass', note.icon, 20)],
    dataFileName,
    attachments: [],
  }
  if (note.children?.length) {
    const childDir = `${dir}/${name}`
    files.set(`${childDir}/`, '')
    entry.dirFileName = name
    entry.children = note.children.map((child, childIndex) =>
      webViewNote({ note: child, index: childIndex, parentPath: entry.notePath, dir: childDir, appOrigin, files, page }),
    )
  }
  return entry
}

// { appOrigin, folder: { title, icon }, notes: [{ title, page, icon, children? }], version }
// → { meta, files: Map<name, string> } – files includes "!!!meta.json".
export function buildPackage({ appOrigin, folder, notes, version }) {
  const folderId = noteId(`habits-trilium-widgets/${folder.title}`)
  const dir = fileName(folder.title)
  // Trilium reads the zip in order: the meta file must come first (as in its
  // own exports), then the folder's directory entry, then the notes' files.
  const files = new Map([['!!!meta.json', ''], [`${dir}/`, '']])
  const children = notes.map((note, index) => webViewNote({ note, index, parentPath: [folderId], dir, appOrigin, files }))
  const meta = {
    formatVersion: 2,
    appVersion: '0.108.0',
    files: [
      {
        isClone: false,
        noteId: folderId,
        notePath: [folderId],
        title: folder.title,
        notePosition: 10,
        prefix: null,
        isExpanded: true,
        type: 'text',
        mime: 'text/html',
        attributes: [label('iconClass', folder.icon, 10), label('habitsWidgetsVersion', version, 20)],
        format: 'html',
        attachments: [],
        dirFileName: dir,
        children,
      },
    ],
  }
  files.set('!!!meta.json', JSON.stringify(meta, null, '\t'))
  return { meta, files }
}
