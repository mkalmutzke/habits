const STEPS = [
  { title: 'Choose one computer', text: 'Best the one that is on most often: changes only pass through while Brave runs there. Install the extension on it (see above) and sign in.' },
  { title: 'Leave Brave Sync on', text: 'On that computer and on the phone: Brave → Settings → Sync, with “Bookmarks” on, and “Reading list” if it is offered. Both must be in the same sync chain.' },
  { title: 'Make it the bridge', text: 'Click “Use this Brave as the bridge” in the extension, or switch on “Bridge” for it under “Your browsers” above.' },
  { title: 'Start the sync there', text: 'In the extension: “Compare this Brave with Habits”, look at the list, then “Start sync”.' },
  { title: 'Leave the other computers alone', text: 'Brave Sync stays on there, too, and brings them everything. The extension may be installed for saving pages, but never make a second one the bridge.' },
]

// v4.4 (owner): the bridge – how the normal ★ on the phone reaches Habits.
function BridgeGuide() {
  return (
    <section className="settings-section" aria-labelledby="bridge-guide">
      <h2 className="section-label" id="bridge-guide">
        On the phone, too: the bridge
      </h2>
      <div className="settings-card">
        <div className="widgets-guide">
          <p className="settings-hint">
            Brave on Android has no extensions. But Brave Sync can carry a bookmark from the phone to one computer, and the extension there passes it on to Habits – and back. That computer is the bridge.
          </p>
          <ol className="widgets-steps">
            {STEPS.map(({ title, text }) => (
              <li key={title}>
                <strong>{title}</strong>
                <span className="settings-hint">{text}</span>
              </li>
            ))}
          </ol>
          <p className="settings-hint">
            <strong>Test it:</strong> save a page with the ★ on the phone. With Brave open on the bridge, it shows up in Lists → Bookmarks within a few minutes.
          </p>
        </div>
      </div>
    </section>
  )
}

export default BridgeGuide
