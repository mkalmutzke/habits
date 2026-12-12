import { useRef, useState } from 'react'
import Modal from '../../shared/ui/Modal.jsx'
import { useToast } from '../../shared/ui/toast.js'
import { pictureFrom } from './picture.js'
import { usePictureUrl } from './useHabitPicture.js'

// v4.2 (owner): the habit's picture – at the top of the habit window in the
// app and in the habit details in Trilium. Take photo / Choose… / Remove;
// tap the picture to see it full screen. With `allowDrop` (Trilium) a picture
// can also be dropped onto it or pasted. `pictures` comes from useHabits.
function HabitPicture({ habit, pictures, online = true, allowDrop = false }) {
  const toast = useToast()
  const { url, loading, failed } = usePictureUrl(habit.picturePath)

  async function handle(task, done) {
    try {
      await task()
      toast.show(done)
    } catch (error) {
      toast.show(error?.message ?? 'Something went wrong – please try again.', { tone: 'error' })
    }
  }

  return (
    <PictureBlock
      name={habit.name}
      hasPicture={Boolean(habit.picturePath)}
      url={url}
      loading={loading}
      failed={failed}
      busy={pictures.busy}
      disabled={!online}
      allowDrop={allowDrop}
      onPick={(file) => handle(() => pictures.setPicture(habit, file), 'Picture saved.')}
      onRemove={() => handle(() => pictures.removePicture(habit), 'Picture removed.')}
    />
  )
}

// The picture and its buttons, without any loading or saving (so it can be
// tested on its own).
export function PictureBlock({ name, hasPicture, url, loading, failed, busy, disabled, allowDrop, onPick, onRemove }) {
  const cameraRef = useRef(null)
  const fileRef = useRef(null)
  const [full, setFull] = useState(false)
  const [over, setOver] = useState(false)
  const off = disabled || busy

  function pick(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onPick(file)
  }

  function take(dataTransfer, event) {
    const file = pictureFrom(dataTransfer)
    if (!file || off) return
    event.preventDefault()
    onPick(file)
  }

  const dropProps = allowDrop
    ? {
        tabIndex: 0,
        onDragOver: (event) => {
          event.preventDefault()
          setOver(true)
        },
        onDragLeave: () => setOver(false),
        onDrop: (event) => {
          setOver(false)
          take(event.dataTransfer, event)
        },
        onPaste: (event) => take(event.clipboardData, event),
      }
    : {}

  return (
    <div className={`habit-picture${over ? ' drop-over' : ''}`} aria-busy={busy} aria-label="Picture" role="group" {...dropProps}>
      {hasPicture && url && !failed ? (
        <button type="button" className="habit-picture-show" onClick={() => setFull(true)} aria-label={`Show the picture of ${name} full screen`}>
          <img src={url} alt={`Picture of ${name}`} />
        </button>
      ) : hasPicture ? (
        <p className="habit-picture-empty">{loading ? 'Loading the picture…' : 'The picture can’t be shown right now.'}</p>
      ) : (
        <p className="habit-picture-empty">{allowDrop ? 'No picture yet – choose one, or drop or paste it here.' : 'No picture yet.'}</p>
      )}
      <div className="habit-picture-actions">
        <button type="button" className="button-outline" onClick={() => cameraRef.current.click()} disabled={off}>
          Take photo
        </button>
        <button type="button" className="button-outline" onClick={() => fileRef.current.click()} disabled={off}>
          {hasPicture ? 'Change picture…' : 'Choose…'}
        </button>
        {hasPicture && (
          <button type="button" className="button-ghost" onClick={onRemove} disabled={off}>
            Remove
          </button>
        )}
        {busy && <span className="habit-picture-busy">Saving…</span>}
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={pick} aria-label="Take a photo" />
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} aria-label="Choose a picture" />
      {full && url && (
        <Modal open wide className="picture-viewer" title={name} onClose={() => setFull(false)}>
          <img src={url} alt={`Picture of ${name}`} />
        </Modal>
      )}
    </div>
  )
}

export default HabitPicture
