// Text and addresses in the form both sides can store (v4.4).
export const MAX_TITLE = 2000
export const MAX_URL = 100_000
export const MAX_READING_URL = 20_000

// The database refuses a few characters browsers allow (NUL, half emojis).
export const cleanTitle = (title) => (title ?? '').replaceAll('\0', '').slice(0, MAX_TITLE).toWellFormed()

export function sameAddress(url) {
  try {
    return new URL(url).href
  } catch {
    return url
  }
}
