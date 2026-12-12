// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { PictureBlock } from './HabitPicture.jsx'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal() {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function close() {
    this.open = false
  }
})

function renderBlock(props = {}) {
  const onPick = vi.fn()
  const onRemove = vi.fn()
  render(<PictureBlock name="Walk" onPick={onPick} onRemove={onRemove} {...props} />)
  return { onPick, onRemove }
}

const png = new File(['x'], 'dog.png', { type: 'image/png' })

describe('PictureBlock (v4.2)', () => {
  it('without a picture offers Take photo and Choose…', () => {
    renderBlock()
    expect(screen.getByText('No picture yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take photo' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Choose…' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull()
  })

  it('hands over the chosen file', async () => {
    const { onPick } = renderBlock()
    await userEvent.upload(screen.getByLabelText('Choose a picture'), png)
    expect(onPick).toHaveBeenCalledWith(png)
  })

  it('the photo input asks for the camera', () => {
    renderBlock()
    expect(screen.getByLabelText('Take a photo')).toHaveAttribute('capture', 'environment')
  })

  it('with a picture shows it, opens it full screen and can remove it', async () => {
    const { onRemove } = renderBlock({ hasPicture: true, url: 'https://x.supabase.co/p.webp' })
    expect(screen.getByRole('button', { name: 'Change picture…' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show the picture of Walk full screen' }))
    expect(screen.getByRole('dialog', { name: 'Walk' })).toBeInTheDocument()
    expect(screen.getAllByAltText('Picture of Walk')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(onRemove).toHaveBeenCalled()
  })

  it('says so when the picture can’t be loaded', () => {
    renderBlock({ hasPicture: true, url: null, failed: true })
    expect(screen.getByText('The picture can’t be shown right now.')).toBeInTheDocument()
  })

  it('switches the buttons off while saving or offline', () => {
    renderBlock({ busy: true })
    expect(screen.getByRole('button', { name: 'Choose…' })).toBeDisabled()
    expect(screen.getByText('Saving…')).toBeInTheDocument()
  })

  it('in Trilium takes a dropped or pasted picture, but ignores other files', () => {
    const { onPick } = renderBlock({ allowDrop: true })
    const block = screen.getByRole('group', { name: 'Picture' })
    fireEvent.drop(block, { dataTransfer: { files: [new File(['t'], 'a.txt', { type: 'text/plain' })] } })
    expect(onPick).not.toHaveBeenCalled()
    fireEvent.drop(block, { dataTransfer: { files: [png] } })
    fireEvent.paste(block, { clipboardData: { files: [png] } })
    expect(onPick).toHaveBeenCalledTimes(2)
  })

  it('in the app takes no drops', () => {
    const { onPick } = renderBlock()
    fireEvent.drop(screen.getByRole('group', { name: 'Picture' }), { dataTransfer: { files: [png] } })
    expect(onPick).not.toHaveBeenCalled()
  })
})
