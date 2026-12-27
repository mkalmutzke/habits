// The brake (v4.4): a sync that would delete a lot stops and asks.
export const MAX_DELETIONS = 20

// `had`: how many both sides had after the last sync. Deleting everything is
// asked even for a short list – an empty answer is more often a fault.
// `agreed`: the deletions already agreed to (their ids).
export function needsConsent({ deletions, had, agreed = [] }) {
  const open = deletions.filter((id) => !agreed.includes(id))
  if (open.length === 0) return false
  return deletions.length > MAX_DELETIONS || (had > 1 && deletions.length >= had)
}
