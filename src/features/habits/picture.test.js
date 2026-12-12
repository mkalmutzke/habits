import { describe, expect, it } from 'vitest'
import { fitSize, isPicture, pictureFrom, picturePath } from './picture.js'

describe('fitSize', () => {
  it('shrinks the longer side to 1600 px and keeps the shape', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(fitSize(3000, 4000)).toEqual({ width: 1200, height: 1600 })
  })

  it('never enlarges a small picture', () => {
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 })
  })

  it('keeps at least one pixel on each side', () => {
    expect(fitSize(10000, 2)).toEqual({ width: 1600, height: 1 })
  })
})

describe('picturePath', () => {
  it('lies in the user’s own folder with a fresh name', () => {
    expect(picturePath('u1', 'h1', 36)).toBe('u1/h1-10.webp')
    expect(picturePath('u1', 'h1', 37)).not.toBe(picturePath('u1', 'h1', 36))
  })
})

describe('pictureFrom', () => {
  const file = (type) => ({ type })

  it('takes the first image of a paste or drop', () => {
    const png = file('image/png')
    expect(pictureFrom({ files: [file('text/plain'), png] })).toBe(png)
  })

  it('is null without an image', () => {
    expect(pictureFrom({ files: [file('text/plain')] })).toBeNull()
    expect(pictureFrom(null)).toBeNull()
    expect(isPicture(undefined)).toBe(false)
  })
})
