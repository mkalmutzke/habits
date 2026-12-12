import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { supabase } from '../../shared/data/supabaseClient.js'
import { LINK_SECONDS, PICTURE_BUCKET, picturePath, shrinkPicture } from './picture.js'

const bucket = () => supabase.storage.from(PICTURE_BUCKET)

// v4.2: a short-lived link to show a habit's picture (null while there is
// none). Links aren't kept in the device copy – they expire.
export function usePictureUrl(path) {
  const query = useQuery({
    queryKey: ['habit-picture', path],
    enabled: Boolean(path),
    meta: { persist: false },
    staleTime: (LINK_SECONDS - 10 * 60) * 1000,
    gcTime: (LINK_SECONDS - 5 * 60) * 1000,
    queryFn: async () => {
      const { data, error } = await bucket().createSignedUrl(path, LINK_SECONDS)
      if (error) throw error
      return data.signedUrl
    },
  })
  return { url: path ? (query.data ?? null) : null, loading: Boolean(path) && query.isPending, failed: query.isError }
}

// v4.2: change or remove a habit's picture. Unlike other changes these wait for
// the upload, so `busy` is true meanwhile; both throw with a short message.
// The new file is saved first, then the habit points at it, then the old file
// goes – a failed step never leaves the habit pointing at a missing file.
export function useHabitPicture(userId) {
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)

  async function point(habitId, path) {
    const { error } = await supabase.from('habits').update({ picture_path: path }).eq('id', habitId)
    if (error) throw new Error('Couldn’t save the picture – please try again.')
    queryClient.setQueryData(['habits'], (rows) => rows?.map((row) => (row.id === habitId ? { ...row, picture_path: path } : row)))
    await queryClient.invalidateQueries({ queryKey: ['habits'] })
  }

  async function run(task) {
    setBusy(true)
    try {
      return await task()
    } finally {
      setBusy(false)
    }
  }

  // habit: { id, picturePath }, file: an image File or Blob
  const setPicture = (habit, file) =>
    run(async () => {
      let blob
      try {
        blob = await shrinkPicture(file)
      } catch (error) {
        throw new Error(error?.message === 'The picture is too large.' ? error.message : 'That file can’t be read as a picture.')
      }
      const path = picturePath(userId, habit.id)
      const { error } = await bucket().upload(path, blob, { contentType: 'image/webp', upsert: false })
      if (error) throw new Error('Couldn’t upload the picture – check your connection and try again.')
      try {
        await point(habit.id, path)
      } catch (failure) {
        await bucket().remove([path])
        throw failure
      }
      if (habit.picturePath) await bucket().remove([habit.picturePath])
    })

  const removePicture = (habit) =>
    run(async () => {
      if (!habit.picturePath) return
      await point(habit.id, null)
      await bucket().remove([habit.picturePath])
    })

  return { setPicture, removePicture, busy }
}

// The picture's file goes with its habit (best effort – the habit is gone either way).
export function removePictureFile(path) {
  if (path) bucket().remove([path]).catch(() => {})
}
