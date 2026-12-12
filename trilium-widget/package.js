// v4.1: the Trilium side of the widgets – data only, no code that runs in
// Trilium. buildPackage() describes a folder note ("Habits app") with one Web
// View note per widget, in Trilium's own export format (formatVersion 2, the
// format Trilium 0.108 writes when you export a note – checked by exporting a
// hand-made Web View note, Step 53). Imported with "Import into note", each
// Web View shows one page of the app: <appOrigin>/embed.html?page=<page>.
import { createHash } from 'node:crypto'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

// The address a Web View note shows.
export function embedUrl(appOrigin, page) {
  return `${appOrigin}/embed.html?page=${encodeURIComponent(page)}`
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

// { appOrigin, folder: { title, icon }, notes: [{ title, page, icon }], version }
// → { meta, files: Map<name, string> } – files includes "!!!meta.json".
export function buildPackage({ appOrigin, folder, notes, version }) {
  const folderId = noteId(`habits-trilium-widgets/${folder.title}`)
  const dir = fileName(folder.title)
  // Trilium reads the zip in order: the meta file must come first (as in its
  // own exports), then the folder's directory entry, then the notes' files.
  const files = new Map([['!!!meta.json', ''], [`${dir}/`, '']])
  const children = notes.map((note, index) => {
    const id = noteId(`habits-trilium-widgets/${note.page}`)
    const dataFileName = `${fileName(note.title)}.dat`
    files.set(`${dir}/${dataFileName}`, '')
    return {
      isClone: false,
      noteId: id,
      notePath: [folderId, id],
      title: note.title,
      notePosition: (index + 1) * 10,
      prefix: null,
      isExpanded: false,
      type: 'webView',
      mime: '',
      attributes: [label('webViewSrc', embedUrl(appOrigin, note.page), 10), label('iconClass', note.icon, 20)],
      dataFileName,
      attachments: [],
    }
  })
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
