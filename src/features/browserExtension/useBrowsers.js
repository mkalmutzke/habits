import { remove, update } from '../../shared/data/changes.js'
import { useSave, useTable } from '../../shared/data/hooks.js'

// The browsers with the extension (table `link_browsers`, v4.4). New ones add
// themselves when someone signs in there.
export function useBrowsers() {
  const { rows } = useTable('link_browsers')
  const save = useSave()
  return {
    browsers: rows,
    editBrowser: (id, values) => save(update('link_browsers', id, values)),
    removeBrowser: (id) => save(remove('link_browsers', id)),
  }
}
