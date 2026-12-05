/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Unit tests for editing a naming rule as tags on the settings download page */

import { describe, expect, it } from 'vitest'
import { addTag, removeTag, splitRule } from '../src/setting/namingTokens'

describe('splitRule', () => {
  it('splits tags from the text between them', () => {
    expect(splitRule('pawchive/{creator}/{post_id}_{index}.{ext}')).toEqual([
      { kind: 'text', value: 'pawchive/', start: 0 },
      { kind: 'tag', value: '{creator}', start: 9 },
      { kind: 'text', value: '/', start: 18 },
      { kind: 'tag', value: '{post_id}', start: 19 },
      { kind: 'text', value: '_', start: 28 },
      { kind: 'tag', value: '{index}', start: 29 },
      { kind: 'text', value: '.', start: 36 },
      { kind: 'tag', value: '{ext}', start: 37 },
    ])
  })

  it('handles a rule with no tags', () => {
    expect(splitRule('plain')).toEqual([
      { kind: 'text', value: 'plain', start: 0 },
    ])
    expect(splitRule('')).toEqual([])
  })
})

describe('removeTag', () => {
  const rule = 'pawchive/{creator}/{post_id}_{index}.{ext}'

  it('drops the separator in front of a tag at the end of a name', () => {
    expect(removeTag(rule, 29)).toBe('pawchive/{creator}/{post_id}.{ext}')
  })

  it('drops the separator after a tag at the start of a name', () => {
    expect(removeTag(rule, 19)).toBe('pawchive/{creator}/{index}.{ext}')
  })

  it('merges the folders around a removed folder tag', () => {
    expect(removeTag(rule, 9)).toBe('pawchive/{post_id}_{index}.{ext}')
  })

  it('removes an optional group left without tags', () => {
    expect(removeTag('a/[{date}_]{post_id}.{ext}', 3)).toBe('a/{post_id}.{ext}')
  })

  it('keeps an optional group that still has a tag', () => {
    expect(removeTag('a/[{date}_{title}]x', 3)).toBe('a/[{title}]x')
  })

  it('leaves the rule alone when no tag starts there', () => {
    expect(removeTag(rule, 2)).toBe(rule)
  })
})

describe('addTag', () => {
  it('adds before the extension, joined with "_"', () => {
    expect(addTag('a/{post_id}.{ext}', '{title}')).toBe(
      'a/{post_id}_{title}.{ext}'
    )
  })

  it('adds a folder before the extension', () => {
    expect(addTag('a/{post_id}.{ext}', '/')).toBe('a/{post_id}/.{ext}')
  })

  it('needs no "_" right after a folder', () => {
    expect(addTag('a/{post_id}/.{ext}', '{index}')).toBe(
      'a/{post_id}/{index}.{ext}'
    )
  })

  it('does not add two folders in a row', () => {
    expect(addTag('a/.{ext}', '/')).toBe('a/.{ext}')
  })

  it('appends when the rule has no extension tag', () => {
    expect(addTag('a/{post_id}', '{index}')).toBe('a/{post_id}_{index}')
    expect(addTag('', '{index}')).toBe('{index}')
  })
})
