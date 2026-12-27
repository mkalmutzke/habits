// The extension's manifest (v4.4). It asks for as little as possible: it can't
// read the pages you visit – only the current one, when you click the button.
export function manifest({ version, supabaseUrl, released }) {
  return {
    manifest_version: 3,
    name: released ? 'Habits' : 'Habits (test)',
    description: 'Bookmarks and reading list, the same in every Brave and in Habits.',
    version,
    minimum_chrome_version: '120',
    icons: { 192: 'icon-192.png', 512: 'icon-512.png' },
    action: { default_popup: 'popup.html', default_title: 'Save to Habits' },
    background: { service_worker: 'background.js', type: 'module' },
    permissions: ['bookmarks', 'readingList', 'storage', 'unlimitedStorage', 'alarms', 'contextMenus', 'activeTab'],
    host_permissions: [`${new URL(supabaseUrl).origin}/*`],
    commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+S' } } },
  }
}
