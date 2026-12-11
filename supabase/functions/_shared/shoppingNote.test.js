import { describe, expect, it } from 'vitest'
import { noteKey, parseShoppingNote, shoppingNoteHtml } from './shoppingNote.js'

// v4.1 (owner, Step 44): the shopping list as one Trilium note with checkboxes.
describe('shoppingNote', () => {
  it('reads Trilium checkbox lists, ticked or not', () => {
    const older =
      '<ul class="todo-list"><li><label class="todo-list__label"><input type="checkbox" disabled="disabled"><span class="todo-list__label__description">Milk</span></label></li>' +
      '<li><label class="todo-list__label"><input type="checkbox" checked="checked" disabled="disabled"><span class="todo-list__label__description">Eggs</span></label></li></ul>'
    expect(parseShoppingNote(older)).toEqual([
      { title: 'Milk', checked: false },
      { title: 'Eggs', checked: true },
    ])
    const newer =
      '<ul class="todo-list"><li><span class="todo-list__label"><span contenteditable="false"><input type="checkbox" checked="checked"></span><span class="todo-list__label__description">Eggs</span></span></li></ul>'
    expect(parseShoppingNote(newer)).toEqual([{ title: 'Eggs', checked: true }])
  })

  it('takes every other text line as an item', () => {
    expect(parseShoppingNote('<p>Bread</p><h2>Later</h2><ul><li>Soap</li></ul><p>&nbsp;</p>')).toEqual([
      { title: 'Bread', checked: false },
      { title: 'Later', checked: false },
      { title: 'Soap', checked: false },
    ])
    expect(parseShoppingNote('<p>a<br>b</p>').map((line) => line.title)).toEqual(['a', 'b'])
    expect(parseShoppingNote('')).toEqual([])
    expect(parseShoppingNote(null)).toEqual([])
  })

  it('decodes entities and leaves no tag pieces', () => {
    expect(parseShoppingNote('<p>Salt &amp; pepper</p>')).toEqual([{ title: 'Salt & pepper', checked: false }])
    for (const html of ['<p>open <script', '<<b>x', '<<script>script>alert(1)</script>', 'a > b']) {
      for (const line of parseShoppingNote(html)) expect(line.title).not.toMatch(/[<>]/)
    }
  })

  it('writes the list Trilium shows as checkboxes', () => {
    expect(parseShoppingNote(shoppingNoteHtml(['Milk', 'A & <B>']))).toEqual([
      { title: 'Milk', checked: false },
      { title: 'A & <B>', checked: false },
    ])
    expect(shoppingNoteHtml(['Milk'])).toContain('class="todo-list"')
    expect(shoppingNoteHtml([])).toBe('<p></p>')
  })

  it('compares titles without case or extra spaces', () => {
    expect(noteKey('  Oat   Milk ')).toBe('oat milk')
  })
})
