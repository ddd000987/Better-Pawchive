import { describe, expect, it } from 'vitest'
import { LruCache } from '../src/watchpage/fullImageCache'

describe('LruCache', () => {
  it('inserts and reads values', () => {
    const cache = new LruCache<string, number>(3)
    cache.set('a', 1)
    cache.set('b', 2)
    expect(cache.get('a')).toBe(1)
    expect(cache.get('b')).toBe(2)
    expect(cache.get('c')).toBeUndefined()
    expect(cache.has('a')).toBe(true)
    expect(cache.size).toBe(2)
  })

  it('refreshes recency on get', () => {
    const cache = new LruCache<string, number>(3)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)
    cache.get('a')
    expect(cache.keys()).toEqual(['b', 'c', 'a'])
    cache.set('d', 4)
    expect(cache.has('b')).toBe(false)
    expect(cache.keys()).toEqual(['c', 'a', 'd'])
  })

  it('evicts the least recently used entry at capacity', () => {
    const cache = new LruCache<string, number>(2)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('c', 3)
    expect(cache.keys()).toEqual(['b', 'c'])
    cache.set('d', 4)
    expect(cache.keys()).toEqual(['c', 'd'])
    expect(cache.size).toBe(2)
  })

  it('overwrites the same key without growing and refreshes recency', () => {
    const cache = new LruCache<string, number>(2)
    cache.set('a', 1)
    cache.set('b', 2)
    cache.set('a', 10)
    expect(cache.size).toBe(2)
    expect(cache.get('a')).toBe(10)
    expect(cache.keys()).toEqual(['b', 'a'])
    cache.set('c', 3)
    expect(cache.has('b')).toBe(false)
    expect(cache.has('a')).toBe(true)
  })

  it('deletes entries', () => {
    const cache = new LruCache<string, number>(2)
    cache.set('a', 1)
    expect(cache.delete('a')).toBe(true)
    expect(cache.delete('a')).toBe(false)
    expect(cache.size).toBe(0)
  })
})
