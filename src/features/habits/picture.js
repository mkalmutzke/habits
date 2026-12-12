// v4.2: the habit picture – plain helpers, no React. The picture is shrunk in
// the browser before the upload: at most 1600 px on its longer side, WebP,
// under 1 MB. Drawing it onto a canvas also drops everything but the pixels
// (the photo's location and camera data never leave the device).

export const PICTURE_BUCKET = 'habit-pictures'
export const MAX_SIDE = 1600
export const MAX_BYTES = 1024 * 1024
// signed links to a picture are valid for an hour and asked for again before that
export const LINK_SECONDS = 60 * 60

// The size a picture is drawn at: the longer side at most `max`, never enlarged.
export function fitSize(width, height, max = MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// Where a habit's picture is stored: the user's own folder (the storage rules
// allow nothing else), a new name each time so no old copy is ever shown.
export function picturePath(userId, habitId, stamp = Date.now()) {
  return `${userId}/${habitId}-${stamp.toString(36)}.webp`
}

// Is this something we can turn into a picture? (a photo or image file)
export const isPicture = (file) => Boolean(file) && typeof file.type === 'string' && file.type.startsWith('image/')

// The first picture in a paste or a drop (DataTransfer), or null.
export function pictureFrom(dataTransfer) {
  const files = [...(dataTransfer?.files ?? [])]
  return files.find(isPicture) ?? null
}

// File → WebP Blob, shrunk (browser only). Lowers the quality step by step
// until it is under MAX_BYTES; throws if the file can't be read as a picture.
export async function shrinkPicture(file) {
  const bitmap = await createImageBitmap(file)
  const { width, height } = fitSize(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()
  for (const quality of [0.85, 0.75, 0.6, 0.45]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
    if (!blob || blob.type !== 'image/webp') throw new Error('This browser can’t save WebP pictures.')
    if (blob.size <= MAX_BYTES) return blob
  }
  throw new Error('The picture is too large.')
}
